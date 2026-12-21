// Explicitly opt-in, one provider at a time, fixed synthetic inputs only.
// Use a dedicated test key with a provider-side hard spending cap before running.
import { readFileSync, openSync, fstatSync, closeSync, constants } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createProviderGateway, pricingSnapshot } from './providers.mjs';

const args = new Map(process.argv.slice(2).map(arg => {
  const pos = arg.indexOf('=');
  return pos < 0 ? [arg, true] : [arg.slice(0, pos), arg.slice(pos + 1)];
}));
const modes = ['chat', 'stream', 'vision', 'stt', 'embeddings'];
function usage() {
  console.log('No request sent. Explicit opt-in required:');
  console.log('node backend/probe-providers.mjs --run --provider=alltokens --kind=chat --budget-rub=2');
  console.log('provider: alltokens | polza; kind: ' + modes.join(' | ') + ' | all');
  console.log('Supply QH_ALLTOKENS_KEY / QH_POLZA_KEY via protected environment, QH_PROVIDER_CONFIG, or --config=/absolute/protected.json.');
  console.log('Use a provider-side spending cap. The local budget is a stop-after-observed-cost, NOT a guaranteed pre-charge limit.');
}
function protectedConfig(file) {
  if (typeof file !== 'string' || !file.startsWith('/')) throw Error('Use an absolute config path');
  const fd = openSync(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const st = fstatSync(fd);
    if (!st.isFile() || (st.mode & 0o037) !== 0 ||
        (typeof process.getuid === 'function' && st.uid !== 0 && st.uid !== process.getuid()))
      throw Error('Config must be a protected regular file (0600 or 0640)');
    return JSON.parse(readFileSync(fd, 'utf8'));
  } finally { closeSync(fd); }
}
function makeWav(samples) {
  const b = Buffer.alloc(44 + samples.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(b.length - 8, 4); b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(16000, 24); b.writeUInt32LE(32000, 28); b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(samples.length * 2, 40);
  for (let i=0;i<samples.length;i++) b.writeInt16LE(samples[i],44+2*i);
  return b;
}
function fixedSpeech() {
  // Optional offline eSpeak: fixed fixture phrase, no user audio is read.
  for (const command of ['espeak-ng','espeak']) {
    try {
      const raw=execFileSync(command,['--stdout','-v','ru','-s','150','SQL и PostgreSQL: тестовый вопрос.'],{timeout:5000,maxBuffer:2e6,stdio:['ignore','pipe','ignore']});
      let rate=0, pcm;
      for(let off=12;off+8<=raw.length;) {
        const name=raw.toString('ascii',off,off+4), size=Math.min(raw.readUInt32LE(off+4),raw.length-off-8);
        if(name==='fmt '&&size>=16&&raw.readUInt16LE(off+10)===1&&raw.readUInt16LE(off+22)===16)rate=raw.readUInt32LE(off+12);
        if(name==='data'){pcm=raw.subarray(off+8,off+8+size);break;}
        off+=8+size+(size%2);
      }
      if(rate&&pcm&&pcm.length>=2){
        const n=Math.min(8*16000,Math.floor((pcm.length/2)*16000/rate));
        const values=Int16Array.from({length:n},(_,i)=>pcm.readInt16LE(Math.min(Math.floor(i*rate/16000)*2,pcm.length-2)));
        return {wav:makeWav(values),fixture:'fixed offline synthesized phrase'};
      }
    } catch { /* optional offline synthesizer not installed */ }
  }
  return {wav:makeWav(new Int16Array(16000)),fixture:'one second silence; format test only, not STT accuracy'};
}
async function run() {
  const provider=args.get('--provider'), mode=args.get('--kind'), budget=Number(args.get('--budget-rub'));
  if (!['alltokens','polza'].includes(provider)||(!modes.includes(mode)&&mode!=='all')||
      !Number.isFinite(budget)||budget<=0||budget>5) {usage();process.exitCode=2;return;}
  const configPath = args.get('--config') ?? process.env.QH_PROVIDER_CONFIG;
  const conf = configPath ? protectedConfig(configPath) : {};
  const key = provider === 'alltokens'
    ? process.env.QH_ALLTOKENS_KEY ?? process.env.ALLTOKENS_API_KEY ?? conf.alltokensKey
    : process.env.QH_POLZA_KEY ?? process.env.POLZA_API_KEY ?? conf.polzaKey;
  // No second credential is passed: there is no fallback/second paid call.
  const gateway=createProviderGateway({[provider+'Key']:key,primaryProvider:provider,embeddingProvider:provider,
    timeoutMs:40_000});
  let spent=0, unknownCosts=0;
  console.log(JSON.stringify({provider,mode,budgetRub:budget,warning:'Synthetic-only; local budget uses observed cost, enforce hard cap with test key.',pricingSnapshot}));
  for(const kind of mode==='all'?modes:[mode]){
    const started=performance.now();
    let result, fixture, firstTextMs;
    if(kind==='chat'||kind==='stream'||kind==='vision'){
      const content=kind==='vision'?[{type:'text',text:'Назови цвет пикселя одним словом.'},
        {type:'image_url',image_url:{url:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a0yQAAAAASUVORK5CYII='}}]:kind==='stream'?'В 2–3 предложениях объясни разницу между LEFT JOIN и INNER JOIN.':'Ответь одним словом: SQL.';
      result=await gateway.chat({model:'quiet-helper-chat',messages:[{role:'user',content}],stream:kind==='stream',max_tokens:256});
      // Consume actual stream/JSON to settle usage; never print response contents.
      if(kind==='stream'){
        const reader=result.response.body.getReader(), decoder=new TextDecoder();
        let pending='';
        try {
          for(;;){
            const {done,value}=await reader.read();if(done)break;
            pending+=decoder.decode(value,{stream:true});
            for(let pos;(pos=pending.indexOf('\n'))>=0;){
              const line=pending.slice(0,pos);pending=pending.slice(pos+1);
              if(firstTextMs===undefined&&line.startsWith('data: ')&&line!=='data: [DONE]'){
                const chunk=JSON.parse(line.slice(6));
                if(typeof chunk.choices?.[0]?.delta?.content==='string'&&chunk.choices[0].delta.content.trim())
                  firstTextMs=Math.round(performance.now()-started);
              }
            }
          }
        }finally{reader.releaseLock();}
      } else await result.response.text();
      result={...result,usage:await result.usage};
    }else if(kind==='stt'){
      const audio=fixedSpeech();fixture=audio.fixture;
      result=await gateway.transcribe(audio.wav,'ru');
    }else result=await gateway.embeddings({model:'quiet-helper-embedding',input:['Синтетическая проверка SQL']});
    const {usage,provider:actualProvider,model,attempts}=result;
    console.log(JSON.stringify({kind,provider:actualProvider,model,fixture,latencyMs:Math.round(performance.now()-started),
      firstTextMs,usage,attempts,...(kind==='embeddings'?{dimensions:result.data.data[0]?.embedding.length,embeddingIndexVersion:gateway.embeddingIndexVersion}:{})}));
    // Do not continue a batch if actual charge is unknown (estimate is not a debit).
    if(usage?.costRub==null){unknownCosts++;console.log('Stopped: API did not report actual cost. Verify provider account debit before additional calls.');break;}
    spent+=usage.costRub;
    if(spent>=budget){console.log('Stopped: observed cost reached budget.');break;}
  }
  console.log(JSON.stringify({observedReportedCostRub:spent,unknownCosts,warning:'Verify provider balance before/after; a missing charge is unknown, not zero.'}));
}
if(args.get('--run')!==true)usage();
else run().catch(error=>{
  // Never print exception causes, raw upstream response or credentials.
  console.error(JSON.stringify({status:error?.status??null,attempts:error?.attempts??[],
    message:'Probe stopped. Check local configuration and provider billing/status; no automatic replay.'}));
  process.exitCode=1;
});
