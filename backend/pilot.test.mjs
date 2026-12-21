import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createApp} from './server.mjs';
const config={mode:'test',aiMode:'mock',merchantLogin:'fixture',testPassword1:'one',testPassword2:'two',hashAlgorithm:'sha256',accessSecret:'a'.repeat(43),adminToken:'b'.repeat(43),port:8787,dbPath:':memory:',pilotEnabled:true,pilotMaxGrantKop:1000,pilotDailyBudgetKop:2000,primaryProvider:'polza',embeddingProvider:'alltokens'};
const auth={Authorization:'Bearer '+config.adminToken};
test('manual pilot only: admin isolation, usage settles once, real gateway does not receive test tokens',async t=>{
 let calls=0;
 const attempt={provider:'polza',status:200,category:'accepted',latencyMs:12};
 const gateway={embeddingIndexVersion:'pinned-alltokens-v1',
  chat:async body=>{calls++;assert.equal(body.model,'quiet-helper-chat');return {provider:'polza',model:'google/gemini-helium',attempts:[attempt],response:new Response(JSON.stringify({choices:[{message:{content:'synthetic provider answer'}}]}),{headers:{'Content-Type':'application/json'}}),usage:Promise.resolve({promptTokens:100,completionTokens:20,costRub:.12})};},
  transcribe:async()=>({provider:'polza',model:'google/gemini-helium',attempts:[attempt],data:{text:'synthetic'},usage:{promptTokens:100,completionTokens:10,costRub:.04}}),
  embeddings:async()=>({provider:'alltokens',model:'google/gemini-embedding-2',attempts:[{...attempt,provider:'alltokens'}],data:{object:'list',data:[{index:0,embedding:[1,2]}]},usage:{promptTokens:10,costRub:.001}})
 };
 const app=createApp(config,{gateway});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port+'/api/v1';
 const req=(path,opts={})=>fetch(base+path,opts);
 const post=(path,data,headers={})=>req(path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)});
 const admin=async()=>await (await req('/admin/summary',{headers:auth})).json();
 assert.equal((await req('/admin')).status,200);
 assert.equal((await req('/admin',{headers:{'X-Real-IP':'203.0.113.1'}})).status,404);
 assert.equal((await req('/admin/summary')).status,401);
 assert.equal((await req('/admin/summary',{headers:{...auth,'X-Real-IP':'203.0.113.1'}})).status,404);
 assert.equal((await post('/admin/pilots',{label:'QA',durationMinutes:60,requests:10,audioSeconds:60,budgetKop:1100},auth)).status,400);
 const g=await (await post('/admin/pilots',{label:'QA',durationMinutes:60,requests:3,audioSeconds:60,budgetKop:1000},auth)).json();
 assert.match(g.accessCode,/^QHP-/);
 const a=await (await post('/activate',{code:g.accessCode})).json();assert.equal(a.active,true);assert.equal(a.embeddingIndexVersion,'pinned-alltokens-v1');
 const headers={Authorization:'Bearer '+a.token};const chat={model:'quiet-helper-chat',messages:[{role:'user',content:'synthetic test'}],max_tokens:64,stream:false};
 assert.equal((await post('/chat/completions',chat,{Authorization:'Bearer qht_invalid_fake_token_1234567890'})).status,401);assert.equal(calls,0);
 const answer=await (await post('/chat/completions',chat,headers)).json();assert.equal(answer.choices[0].message.content,'synthetic provider answer');
 let d=await admin();assert.equal(d.pilots[0].requests_remaining,2);assert.equal(d.pilots[0].budget_remaining_kop,988);assert.equal(d.usage[0].charged_kop,12);assert.equal(d.usage[0].basis,'reported');assert.equal(d.totals.reportedRub,.12);
 assert.ok(!JSON.stringify(d).includes(g.accessCode));assert.ok(!JSON.stringify(d).includes(a.token));
 const emb=await post('/embeddings',{model:'quiet-helper-embedding',input:['test']},headers);assert.equal(emb.status,200);assert.equal((await emb.json()).data.length,1);
 d=await admin();assert.equal(d.pilots[0].requests_remaining,2);assert.equal(d.pilots[0].budget_remaining_kop,987);
 const b=Buffer.alloc(32044);b.write('RIFF',0);b.writeUInt32LE(32036,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(32000,40);
 const makeForm=wav=>{const f=new FormData();f.append('file',new Blob([wav],{type:'audio/wav'}),'sample.wav');f.append('model','quiet-helper-stt');return f;};
 // All-zero WAV must not reserve cost/quota or call the provider.
 const silent=await req('/audio/transcriptions',{method:'POST',headers,body:makeForm(b)});
 assert.equal(silent.status,200);assert.equal((await silent.json()).text,'');
 let afterSilence=await admin();assert.equal(afterSilence.pilots[0].audio_seconds_remaining,60);assert.equal(afterSilence.pilots[0].budget_remaining_kop,987);
 b.writeInt16LE(1200,44);
 const stt=await req('/audio/transcriptions',{method:'POST',headers,body:makeForm(b)});assert.equal(stt.status,200);assert.equal((await stt.json()).text,'synthetic');
 d=await admin();assert.equal(d.pilots[0].requests_remaining,2);assert.equal(d.pilots[0].audio_seconds_remaining,59);assert.equal(d.pilots[0].budget_remaining_kop,983);
 assert.equal((await post('/admin/pilots/'+g.id+'/adjust',{requests:4,audioSeconds:30,budgetRemainingKop:900,reason:'support'},auth)).status,200);
 d=await admin();assert.equal(d.pilots[0].requests_remaining,4);assert.equal(d.pilots[0].budget_remaining_kop,900);
 assert.equal((await post('/admin/pilots/'+g.id+'/revoke',{},auth)).status,200);
 assert.equal((await req('/access',{headers})).status,401);
});
test('pilot disabled cannot issue or activate, test health remains compatible',async t=>{
 const app=createApp({...config,pilotEnabled:false});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port+'/api/v1';
 const r=await fetch(base+'/admin/pilots',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({label:'QA'})});assert.equal(r.status,409);
 assert.deepEqual(await (await fetch(base+'/health')).json(),{status:'ok',mode:'test',aiMode:'mock'});
});
test('atomic reserve: global budget denies the second concurrent dispatch and failure refunds request count',async t=>{
 let dispatched=0,resolve;
 const gateway={embeddingIndexVersion:'test',chat:async()=>{dispatched++;await new Promise(r=>resolve=r);const e=new Error('upstream fixture private');e.attempts=[{provider:'polza',status:429,category:'retryable_http',latencyMs:1},{provider:'alltokens',status:429,category:'retryable_http',latencyMs:1}];throw e;}};
 const app=createApp({...config,pilotMaxGrantKop:200,pilotDailyBudgetKop:200},{gateway});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port+'/api/v1';
 const p=(path,b,h=auth)=>fetch(base+path,{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify(b)});
 const grant=await (await p('/admin/pilots',{label:'QA',durationMinutes:30,requests:2,audioSeconds:0,budgetKop:200})).json();
 const act=await (await p('/activate',{code:grant.accessCode},{})).json(),h={Authorization:'Bearer '+act.token};
 const payload={model:'quiet-helper-chat',messages:[{role:'user',content:'x'.repeat(1700)}],max_tokens:64};
 const first=p('/chat/completions',payload,h);
 for(let i=0;i<50&&!dispatched;i++)await new Promise(r=>setTimeout(r,5));
 assert.equal(dispatched,1);
 const second=await p('/chat/completions',payload,h);assert.equal(second.status,402);assert.equal(dispatched,1);
 resolve();const failed=await first;assert.equal(failed.status,502);assert.ok(!(await failed.text()).includes('upstream fixture private'));
 const d=await (await fetch(base+'/admin/summary',{headers:auth})).json();
 assert.equal(d.pilots[0].requests_remaining,2);assert.equal(d.pilots[0].budget_remaining_kop,200);assert.equal(d.usage[0].charged_kop,0);
});
test('real adapter integration: fallback SSE, reported cost and one quota debit',async t=>{
 const {createProviderGateway}=await import('./providers.mjs');
 let called=[],release;
 const gateway=createProviderGateway({alltokensKey:'fixtureA',polzaKey:'fixtureB',primaryProvider:'polza',embeddingProvider:'alltokens'}, {fetchImpl:async url=>{
  called.push(url);
  if(url.includes('polza.ai'))return new Response('private upstream error',{status:503});
  const encoder=new TextEncoder();
  const frame=x=>encoder.encode('data: '+JSON.stringify(x)+'\n\n');
  const stream=new ReadableStream({start(controller){
   controller.enqueue(frame({choices:[{index:0,delta:{content:'synthetic first'},finish_reason:null}]}));
   release=()=>{controller.enqueue(frame({choices:[{index:0,delta:{content:'second'},finish_reason:null}]}));
    controller.enqueue(frame({choices:[{index:0,delta:{},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:10,total_tokens:110,cost:.1}}));
    controller.enqueue(encoder.encode('data: [DONE]\n\n'));controller.close();release=null;};
  }});
  return new Response(stream,{headers:{'Content-Type':'text/event-stream'}});
 }});
 const app=createApp(config,{gateway});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const base='http://127.0.0.1:'+app.server.address().port+'/api/v1';
 const p=(path,b,h=auth)=>fetch(base+path,{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify(b)});
 const grant=await (await p('/admin/pilots',{label:'QA',durationMinutes:30,requests:3,audioSeconds:0,budgetKop:1000})).json();
 const act=await (await p('/activate',{code:grant.accessCode},{})).json(),h={Authorization:'Bearer '+act.token};
 const result=await fetch(base+'/chat/completions',{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify({model:'quiet-helper-chat',messages:[{role:'user',content:'synthetic'}],stream:true,max_tokens:64}),signal:AbortSignal.timeout(5000)});
 assert.equal(result.status,200);assert.equal(result.headers.get('x-accel-buffering'),'no');
 assert.match(result.headers.get('cache-control'),/no-transform/);
 const reader=result.body.getReader(),decoder=new TextDecoder();
 try{
  // The upstream cannot finish until the client sees the first text.
  let partial='';while(!partial.includes('\n\n')){const first=await reader.read();assert.equal(first.done,false);partial+=decoder.decode(first.value,{stream:true});}
  assert.match(partial,/synthetic first/);assert.doesNotMatch(partial,/second|\[DONE\]/);
  assert.equal(typeof release,'function');release();
  let remainder='';for(;;){const {value,done}=await reader.read();if(done)break;remainder+=decoder.decode(value,{stream:true});}
  assert.match(remainder,/second/);assert.match(remainder,/\[DONE\]/);
 }finally{if(release)release();await reader.cancel().catch(()=>{});reader.releaseLock();}
 assert.equal(called.length,2);
 let data;for(let i=0;i<20;i++){data=await (await fetch(base+'/admin/summary',{headers:auth})).json();if(data.usage[0]?.state==='succeeded')break;await new Promise(r=>setTimeout(r,5));}
 assert.equal(data.pilots[0].requests_remaining,2);assert.equal(data.usage[0].provider,'alltokens');assert.equal(data.usage[0].reported_rub,.1);assert.equal(data.usage[0].attempts.length,2);
 assert.match(data.usage[0].basis,/fallback_reserve/);
});
test('unlimited operator grant has no individual expiry or quota but retains global budget, audit and revocation',async t=>{
 let time=Date.now(),calls=0;
 const attempt={provider:'alltokens',status:200,category:'accepted',latencyMs:1};
 const gateway={embeddingIndexVersion:'pinned',
 chat:async()=>{calls++;return {provider:'alltokens',model:'fixture',attempts:[attempt],response:Response.json({choices:[{message:{content:'ok'}}]}),usage:Promise.resolve({costRub:.1})}},
 transcribe:async()=>{calls++;return {provider:'alltokens',model:'fixture',attempts:[attempt],data:{text:'sample'},usage:{costRub:.1}}},
 embeddings:async()=>{calls++;return {provider:'alltokens',model:'fixture',attempts:[attempt],data:{data:[{embedding:[1]}]},usage:{costRub:.1}}}};
 const app=createApp(config,{gateway,now:()=>time});await new Promise(r=>app.server.listen(0,'127.0.0.1',r));t.after(()=>app.close());
 const root='http://127.0.0.1:'+app.server.address().port+'/api/v1';
 const post=(path,b,h=auth)=>fetch(root+path,{method:'POST',headers:{...h,'Content-Type':'application/json'},body:JSON.stringify(b)});
 const summary=async()=>await (await fetch(root+'/admin/summary',{headers:auth})).json();
 assert.equal((await post('/admin/pilots',{label:'admin',unlimited:true},{})).status,401);
 const bad=await post('/admin/pilots',{label:'QA',durationMinutes:600,requests:100,audioSeconds:600,budgetKop:10000});
 assert.equal(bad.status,400);assert.match((await bad.json()).error.message,/10\.00 ₽/);
 assert.equal((await post('/admin/pilots',{label:'admin',unlimited:true,budgetKop:100})).status,400);
 const d=await (await post('/admin/pilots',{label:'Personal admin',unlimited:true})).json();
 assert.equal(d.unlimited,true);assert.equal(d.budgetKop,null);
 const a=await (await post('/activate',{code:d.accessCode},{})).json(),headers={Authorization:'Bearer '+a.token};
 assert.equal(a.active,true);assert.equal(a.unlimited,true);assert.deepEqual(a.limits,{});assert.match(a.expiresAt,/9999/);
 time+=90*86400000;
 assert.equal((await (await fetch(root+'/access',{headers})).json()).active,true);
 const chat={model:'quiet-helper-chat',messages:[{role:'user',content:'synthetic'}],max_tokens:32};
 assert.equal((await post('/chat/completions',chat,headers)).status,200);
 assert.equal((await post('/embeddings',{model:'quiet-helper-embedding',input:['sample']},headers)).status,200);
 const b=Buffer.alloc(32044);b.write('RIFF',0);b.writeUInt32LE(32036,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(32000,40);b.writeInt16LE(1200,44);
 const f=new FormData();f.append('file',new Blob([b],{type:'audio/wav'}),'sample.wav');f.append('model','quiet-helper-stt');
 assert.equal((await fetch(root+'/audio/transcriptions',{method:'POST',headers,body:f})).status,200);
 let data=await summary();const g=data.pilots[0];
 assert.equal(g.unlimited,1);assert.equal(g.expires_at,null);assert.equal(g.budget_remaining_kop,0);assert.equal(g.requests_remaining,0);assert.equal(g.audio_seconds_remaining,0);
 assert.equal(calls,3);assert.ok(Math.abs(data.totals.reportedRub-.3)<1e-8);assert.equal(data.dailyUsedKop,30);
 assert.equal((await post('/admin/pilots/'+d.id+'/adjust',{requests:1,audioSeconds:0,budgetRemainingKop:100,reason:'support'})).status,409);
 app.db.prepare('UPDATE pilot_usage SET charged_kop=? WHERE grant_id=?').run(config.pilotDailyBudgetKop,d.id);
 assert.equal((await post('/chat/completions',chat,headers)).status,402);assert.equal(calls,3);
 assert.equal((await post('/admin/pilots/'+d.id+'/revoke',{})).status,200);
 assert.equal((await fetch(root+'/access',{headers})).status,401);
});
test('existing SQLite schema migrates without removing an existing limited grant',async t=>{
 const {DatabaseSync}=await import('node:sqlite');const {mkdtempSync,rmSync}=await import('node:fs');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=mkdtempSync(join(tmpdir(),'qh-migration-'));const path=join(dir,'test.sqlite');const old=new DatabaseSync(path);
 old.exec(`CREATE TABLE pilot_grants(id TEXT PRIMARY KEY,label TEXT NOT NULL,nonce TEXT NOT NULL,code_hash TEXT NOT NULL UNIQUE,token_hash TEXT UNIQUE,created_at INTEGER NOT NULL,duration_ms INTEGER NOT NULL,activated_at INTEGER,expires_at INTEGER,revoked_at INTEGER,requests_remaining INTEGER NOT NULL,audio_seconds_remaining INTEGER NOT NULL,budget_kop INTEGER NOT NULL,budget_remaining_kop INTEGER NOT NULL)`);
 old.prepare('INSERT INTO pilot_grants(id,label,nonce,code_hash,created_at,duration_ms,requests_remaining,audio_seconds_remaining,budget_kop,budget_remaining_kop) VALUES(?,?,?,?,?,?,?,?,?,?)').run('old','Existing','nonce','hash',1,60000,3,20,500,450);old.close();
 const app=createApp({...config,dbPath:path},{gateway:{embeddingIndexVersion:'test'}});t.after(async()=>{await app.close();rmSync(dir,{recursive:true,force:true});});
 const row=app.db.prepare('SELECT * FROM pilot_grants WHERE id=?').get('old');
 assert.equal(row.unlimited,0);assert.equal(row.requests_remaining,3);assert.equal(row.budget_remaining_kop,450);
});
