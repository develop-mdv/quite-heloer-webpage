import test from 'node:test';
import assert from 'node:assert/strict';
import { createProviderGateway, normalizeUsage, ProviderGatewayError } from './providers.mjs';

const cfg = { alltokensKey: 'fixture-alltokens', polzaKey: 'fixture-polza', primaryProvider: 'alltokens', embeddingProvider: 'alltokens' };
const textBody = { model: 'quiet-helper-chat', messages: [{ role: 'user', content: 'synthetic question' }], stream: false };
const embBody = { model: 'quiet-helper-embedding', input: ['synthetic'] };
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
const completion = (content = 'mock', usage = { prompt_tokens: 100, completion_tokens: 20, cost: 0.036 }) =>
  json({ id: 'secret-upstream-id', provider: 'untrusted', model: 'upstream-model', choices: [{ message: { content }, finish_reason: 'stop' }], usage });
const vector = () => json({ data: [{ index: 0, embedding: [1, 0, 0] }], usage: { prompt_tokens: 10, cost_rub: 0.01 } });
const sse = frames => new Response(frames.join('\n\n') + '\n\n', { headers: { 'content-type': 'text/event-stream' } });
function mock(...actions) {
  const calls = [];
  return { calls, fetchImpl: async (url, opts) => {
    calls.push({ url, opts, body: JSON.parse(opts.body) });
    const action = actions.shift();
    assert(action, 'Unexpected automatic retry');
    if (action instanceof Error) throw action;
    return action;
  }};
}
function wav(ms = 100) {
  const data = Math.round(ms * 16) * 2, b = Buffer.alloc(44 + data);
  b.write('RIFF', 0); b.writeUInt32LE(36 + data, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(data, 40);
  return b;
}

test('explicit 503 falls back once; models, URLs, credential routing and public body fixed', async () => {
  const m = mock(json({ secret: 'upstream-private' }, 503), completion());
  const gateway = createProviderGateway(cfg, m);
  const result = await gateway.chat({
    ...textBody, provider: 'untrusted', baseURL: 'https://evil.invalid', max_tokens: 90000,
    reasoning: {effort:'high'}, user: 'arbitrary', tools: [{ type: 'function' }], metadata: { objective: 'cheapest' }
  });
  assert.equal(result.provider, 'polza');
  assert.equal(result.model, 'google/gemini-helium');
  assert.equal(m.calls.length, 2);
  assert.deepEqual(m.calls.map(x => x.url), ['https://api.alltokens.ru/api/v1/chat/completions','https://polza.ai/api/v1/chat/completions']);
  assert.deepEqual(m.calls.map(x => x.opts.headers.Authorization), ['Bearer fixture-alltokens','Bearer fixture-polza']);
  assert(m.calls.every(x => x.opts.redirect === 'error'));
  assert.deepEqual(m.calls[0].body, { messages: textBody.messages, max_tokens: 1600, stream: false, model: 'google/gemini-helium', reasoning: {effort:'minimal'} });
  assert.deepEqual(m.calls[1].body.reasoning, {effort:'minimal'});
  assert.deepEqual(result.attempts.map(x => [x.provider, x.status, x.category]), [['alltokens',503,'retryable_http'],['polza',200,'accepted']]);
  const publicJson = await result.response.json();
  assert.equal(publicJson.model, 'quiet-helper-chat');
  assert.equal(publicJson.choices[0].message.content, 'mock');
  assert.equal(publicJson.usage.prompt_tokens, 100);
  assert(!('cost' in publicJson.usage) && !('provider' in publicJson));
  assert.equal((await result.usage).costRub, .036);
});
test('allowlisted connection-establishment failures fall back; ambiguous transport and caller abort never replay', async () => {
  for (const code of ['ENOTFOUND','EAI_AGAIN','ECONNREFUSED','UND_ERR_CONNECT_TIMEOUT']) {
    const m = mock(new TypeError('fetch failed', { cause: Object.assign(new Error('secret private'), { code }) }), completion());
    const result = await createProviderGateway(cfg,m).chat(textBody);
    assert.equal(result.provider, 'polza');
    assert.equal(result.attempts[0].category, 'connect_failure');
  }
  for (const code of ['ECONNRESET','UND_ERR_SOCKET','ETIMEDOUT']) {
    const m = mock(new TypeError('fetch failed', { cause: Object.assign(new Error('secret private'), { code }) }));
    await assert.rejects(createProviderGateway(cfg,m).chat(textBody), e => e.status===503 &&
      e.attempts[0].category==='ambiguous_transport' && !e.message.includes('secret'));
    assert.equal(m.calls.length, 1);
  }
  const m = mock();
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(createProviderGateway(cfg,m).chat(textBody,{signal:controller.signal}), e=>e.status===499);
  assert.equal(m.calls.length,0);
});
test('auth/invalid request statuses fail without fallback; retryable exhaustion at most two attempts', async () => {
  for (const status of [400,401,403,404]) {
    const m=mock(json({error:{message:'do not expose API key'}},status));
    await assert.rejects(createProviderGateway(cfg,m).chat(textBody),e=>e instanceof ProviderGatewayError &&
      e.status===503 && !e.message.includes('API key') && e.attempts.length===1 && e.attempts[0].status===status);
    assert.equal(m.calls.length,1);
  }
  const m=mock(json({},402),json({},429));
  await assert.rejects(createProviderGateway(cfg,m).chat(textBody),e=>e.attempts.length===2);
  assert.equal(m.calls.length,2);
});
test('HTTP 200 malformed or error body never retries', async () => {
  const m=mock(json({error:{message:'sensitive upstream message'}}));
  await assert.rejects(createProviderGateway(cfg,m).chat(textBody),e=>e.status===502 && e.attempts[0].category==='invalid_response' && !e.message.includes('sensitive'));
  assert.equal(m.calls.length,1);
});
test('SSE streaming is sanitized, emits actual finish, has usage after consumption, and never retries after acceptance', async () => {
  const m=mock(sse([
    'data: {"choices":[{"delta":{"content":"hello"},"finish_reason":null}],"provider":"internal-route"}',
    'data: {"choices":[{"delta":{},"finish_reason":"stop"}]}',
    'data: {"choices":[],"usage":{"prompt_tokens":81,"completion_tokens":12,"cost":0.04}}',
    'data: [DONE]'
  ]));
  const result=await createProviderGateway(cfg,m).chat({...textBody,stream:true});
  const body=await result.response.text();
  assert(body.includes('hello') && body.includes('"finish_reason":"stop"') && body.includes('[DONE]'));
  assert(!body.includes('internal-route') && !body.includes('"cost"') && !body.includes('upstream-model'));
  assert.equal((await result.usage).costRub,.04);
  const errorMock=mock(sse(['data: {"choices":[{"delta":{"content":"partial"},"finish_reason":null}]}',
    'data: {"error":{"message":"provider-secret"}}']));
  const bad=await createProviderGateway(cfg,errorMock).chat({...textBody,stream:true});
  await assert.rejects(bad.response.text(),e=>e instanceof ProviderGatewayError && !e.message.includes('provider-secret'));
  assert.equal(errorMock.calls.length,1);
  assert.equal(await bad.usage,null);
});
test('SSE without final finish is rejected rather than fabricated; cancellation resolves usage', async()=>{
  const m=mock(sse(['data: {"choices":[{"delta":{"content":"partial"}}]}','data: [DONE]']));
  const result=await createProviderGateway(cfg,m).chat({...textBody,stream:true});
  await assert.rejects(result.response.text(),e=>e.status===502);
  assert.equal(m.calls.length,1);
  const c=mock(sse(['data: {"choices":[{"delta":{"content":"hello"}}]}','data: {"choices":[{"finish_reason":"stop"}]}','data: [DONE]']));
  const canceled=await createProviderGateway(cfg,c).chat({...textBody,stream:true});
  await canceled.response.body.cancel();
  assert.equal(await canceled.usage,null);
});
test('vision accepts inline image but rejects remote URL and arbitrary types', async()=>{
  const m=mock(completion());
  const gateway=createProviderGateway(cfg,m);
  const inline={type:'image_url',image_url:{url:'data:image/png;base64,AAAA',detail:'low',hidden:'secret'}};
  await gateway.chat({...textBody,messages:[{role:'user',content:[inline]}]});
  assert.deepEqual(m.calls[0].body.messages[0].content[0],{type:'image_url',image_url:{url:inline.image_url.url,detail:'auto'}});
  await assert.rejects(gateway.chat({...textBody,messages:[{role:'user',content:[{type:'image_url',image_url:{url:'http://127.0.0.1/admin'}}]}]}),e=>e.status===400);
  await assert.rejects(gateway.chat({...textBody,messages:[{role:'user',content:[{type:'input_audio',input_audio:{data:'AAAA',format:'wav'}}]}]}),e=>e.status===400);
  assert.equal(m.calls.length,1);
});
test('audio converted to fixed nonstreaming Gemini input_audio; bounded WAV and language', async()=>{
  const m=mock(json({},429),completion('Тестовая речь'));
  const gateway=createProviderGateway(cfg,m);
  const b=wav();
  const result=await gateway.transcribe(b,'ru');
  assert.deepEqual(result.data,{text:'Тестовая речь'});
  assert.equal(result.provider,'polza');
  assert.equal(m.calls[0].body.model,'google/gemini-helium');
  assert.equal(m.calls[0].body.stream,false);
  assert.deepEqual(m.calls[0].body.reasoning,{effort:'minimal'});
  assert.deepEqual(m.calls[0].body.messages[0].content[1],{type:'input_audio',input_audio:{data:b.toString('base64'),format:'wav'}});
  assert.equal(result.usage.costRub,.036);
  assert.equal(result.usage.estimatedCostRub,null);
  await assert.rejects(gateway.transcribe(Buffer.from('not WAV'),'ru'),e=>e.status===400);
  await assert.rejects(gateway.transcribe(wav(31_000),'ru'),e=>e.status===400);
  await assert.rejects(gateway.transcribe(b,'inject arbitrary instruction'),e=>e.status===400);
  assert.equal(m.calls.length,2);
});
test('embedding space pinned, stable namespace, never falls back to another provider/model', async()=>{
  const m=mock(vector());
  const gateway=createProviderGateway(cfg,m);
  const result=await gateway.embeddings({...embBody,dimensions:3,encoding_format:'base64'});
  assert.equal(result.provider,'alltokens');
  assert.equal(result.model,'google/gemini-embedding-2');
  assert.deepEqual(m.calls[0].body,{model:'google/gemini-embedding-2',input:['synthetic']});
  assert.equal(result.data.model,'quiet-helper-embedding');
  assert.deepEqual(result.data.data[0].embedding,[1,0,0]);
  const other=mock(vector());
  const polza=createProviderGateway({...cfg,embeddingProvider:'polza'},other);
  assert.notEqual(polza.embeddingIndexVersion,gateway.embeddingIndexVersion);
  assert.notEqual(createProviderGateway({...cfg,embeddingIndexVersion:'updated'},mock()).embeddingIndexVersion,gateway.embeddingIndexVersion);
  await polza.embeddings(embBody);
  assert.deepEqual(other.calls[0].body,{model:'google/gemini-embedding-2-preview',input:['synthetic']});
  const fail=mock(json({},503));
  await assert.rejects(createProviderGateway(cfg,fail).embeddings(embBody),e=>e.attempts.length===1);
  assert.equal(fail.calls.length,1);
  const bad=mock(json({data:[{index:0,embedding:[1,0]},{index:1,embedding:[1]}]}));
  await assert.rejects(createProviderGateway(cfg,bad).embeddings({...embBody,input:['a','b']}),e=>e.status===502);
});
test('usage preserves absent fields and separates reported RUB from text estimates',()=>{
  assert.equal(normalizeUsage('alltokens','chat',{}),null);
  const r=normalizeUsage('polza','chat',{prompt_tokens:1000,completion_tokens:100,total_tokens:1100,cost_rub:0.01,cost:999});
  assert.equal(r.costRub,.01);
  assert(Math.abs(r.estimatedCostRub-.272985)<1e-8);
  assert.equal(normalizeUsage('polza','stt',{prompt_tokens:10,completion_tokens:5}).estimatedCostRub,null);
  assert.equal(normalizeUsage('alltokens','embeddings',{prompt_tokens:1000}).estimatedCostRub,.025);
});

test('reasoning-only or empty chat never succeeds or replays; silence transcript may be empty', async()=>{
  const m=mock(completion(''));
  await assert.rejects(createProviderGateway(cfg,m).chat(textBody),e=>e.status===502);
  assert.equal(m.calls.length,1);
  const a=mock(completion(''));
  assert.deepEqual((await createProviderGateway(cfg,a).transcribe(wav(),'ru')).data,{text:''});
  const b=mock(sse(['data: {"choices":[{"delta":{"reasoning":"private"},"finish_reason":null}]}',
    'data: {"choices":[{"delta":{},"finish_reason":"length"}],"usage":{"completion_tokens":32,"cost":0.04}}','data: [DONE]']));
  const result=await createProviderGateway(cfg,b).chat({...textBody,stream:true});
  await assert.rejects(result.response.text(),e=>e.status===502);
  assert.equal((await result.usage).costRub,.04);
  assert.equal(b.calls.length,1);
});

test('chat and STT have independent primary and fallback routes, with embeddings pinned',async()=>{
 const m=mock(completion('answer'),json({},503),completion('speech'));
 const gateway=createProviderGateway({...cfg,speechPrimaryProvider:'polza'},m);
 assert.equal((await gateway.chat(textBody)).provider,'alltokens');
 const speech=await gateway.transcribe(wav(),'ru');
 assert.equal(speech.provider,'alltokens');
 assert.deepEqual(speech.attempts.map(x=>x.provider),['polza','alltokens']);
 assert.deepEqual(m.calls.map(x=>x.url),['https://api.alltokens.ru/api/v1/chat/completions','https://polza.ai/api/v1/chat/completions','https://api.alltokens.ru/api/v1/chat/completions']);
 assert.match(gateway.embeddingIndexVersion,/^alltokens:/);
 assert.throws(()=>createProviderGateway({...cfg,speechPrimaryProvider:'unknown'},mock()));
 assert.throws(()=>createProviderGateway({...cfg,polzaKey:undefined,speechPrimaryProvider:'polza'},mock()));
});
