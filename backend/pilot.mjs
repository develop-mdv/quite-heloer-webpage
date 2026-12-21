import {createHash,createHmac,randomBytes} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const hmac=(key,s)=>createHmac('sha256',key).update(s).digest('base64url');
const safeInteger=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
export class PilotError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(s,m)=>{throw new PilotError(s,m);};
const aliases={chat:'quiet-helper-chat',speech:'quiet-helper-stt',embedding:'quiet-helper-embedding'};
const rates={chat:{input:400,output:2000},speech:{input:400,output:2000},embedding:{input:100,output:0}};
const price=(kind,input,output)=>Math.max(1,Math.ceil((input*rates[kind].input+output*rates[kind].output)/10000));
const bytes=s=>Buffer.byteLength(s,'utf8');
const maxOutput=768;
const issueRanges=Object.freeze({labelMax:60,durationMin:1,durationMax:1440,requestsMin:1,requestsMax:100,audioMin:0,audioMax:600,budgetMinKop:100});
// Older desktop clients require a future expiresAt to accept active grants.
// Stored indefinite grants have NULL expiry; this is only a wire compatibility value.
const legacyUnlimitedExpiry='9999-12-31T23:59:59.000Z';
const cleanLabel=s=>typeof s==='string'&&s.trim().length>0&&s.trim().length<=60&&/^[\p{L}\p{N} _.-]+$/u.test(s.trim())?s.trim():null;
function validateChat(body){
 if(body?.model!==aliases.chat||!Array.isArray(body.messages)||!body.messages.length||body.messages.length>48)fail(400,'Слишком большой или недопустимый контекст');
 let count=0,images=0;
 const messages=body.messages.map(m=>{
  if(!['system','user','assistant'].includes(m?.role))fail(400,'Недопустимая роль');
  if(typeof m.content==='string'){count+=bytes(m.content);return {role:m.role,content:m.content};}
  if(!Array.isArray(m.content)||!m.content.length||m.content.length>8)fail(400,'Недопустимое сообщение');
  return {role:m.role,content:m.content.map(c=>{
   if(c?.type==='text'&&typeof c.text==='string'){count+=bytes(c.text);return {type:'text',text:c.text};}
   const url=c?.image_url?.url;
   if(c?.type==='image_url'&&m.role==='user'&&typeof url==='string'&&/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(url)&&url.length<3_000_000&&++images<=1)return {type:'image_url',image_url:{url,detail:'low'}};
   fail(400,'Допускается одно изображение до 2 МБ в base64');
  })};
 });
 if(count>24000)fail(413,'Текстовый контекст больше 24 КБ. Сократите историю или базу знаний.');
 const output=safeInteger(body.max_tokens,1,maxOutput)?body.max_tokens:maxOutput;
 return {body:{model:aliases.chat,messages,stream:body.stream===true,max_tokens:output},inputBound:count+256+images*8192,outputBound:output};
}
function validateEmbeddings(body){
 const input=typeof body?.input==='string'?[body.input]:body?.input;
 if(body?.model!==aliases.embedding||!Array.isArray(input)||!input.length||input.length>96||!input.every(x=>typeof x==='string'&&x.length>0&&x.length<=8000&&bytes(x)<=24000))fail(400,'Неверный формат эмбеддингов');
 const total=input.reduce((n,x)=>n+bytes(x),0);if(total>48000)fail(413,'Слишком большой пакет эмбеддингов');
 return {body:{model:aliases.embedding,input},inputBound:total+128,outputBound:0};
}
function normalizeUsage(kind,usage,reserveOne){
 if(!usage)return {kop:reserveOne,basis:'reserve',input:null,output:null};
 const input=Number.isSafeInteger(usage.promptTokens)&&usage.promptTokens>=0?usage.promptTokens:null;
 const output=Number.isSafeInteger(usage.completionTokens)&&usage.completionTokens>=0?usage.completionTokens:null;
 if(typeof usage.costRub==='number'&&Number.isFinite(usage.costRub)&&usage.costRub>=0&&usage.costRub<=1e5)
  return {kop:Math.ceil(usage.costRub*100),basis:'reported',input,output};
 if(input!==null&&(kind==='embedding'||output!==null))return {kop:price(kind,input,output??0),basis:'estimated_tokens',input,output};
 return {kop:reserveOne,basis:'reserve',input,output};
}
export function createPilotController({db,config,now,tx,gateway}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS pilot_grants(
 id TEXT PRIMARY KEY,label TEXT NOT NULL,nonce TEXT NOT NULL,code_hash TEXT NOT NULL UNIQUE,
 token_hash TEXT UNIQUE,created_at INTEGER NOT NULL,duration_ms INTEGER NOT NULL,
 activated_at INTEGER,expires_at INTEGER,revoked_at INTEGER,
 requests_remaining INTEGER NOT NULL,audio_seconds_remaining INTEGER NOT NULL,
 budget_kop INTEGER NOT NULL,budget_remaining_kop INTEGER NOT NULL,
 unlimited INTEGER NOT NULL DEFAULT 0 CHECK(unlimited IN (0,1)));
 CREATE TABLE IF NOT EXISTS pilot_usage(
 id TEXT PRIMARY KEY,grant_id TEXT NOT NULL REFERENCES pilot_grants(id),
 kind TEXT NOT NULL,started_at INTEGER NOT NULL,finished_at INTEGER,
 state TEXT NOT NULL,provider TEXT,model TEXT,attempts TEXT,
 reserved_kop INTEGER NOT NULL,charged_kop INTEGER NOT NULL,basis TEXT NOT NULL,
 prompt_tokens INTEGER,completion_tokens INTEGER,reported_rub REAL,audio_seconds INTEGER NOT NULL);
 CREATE INDEX IF NOT EXISTS pilot_usage_time ON pilot_usage(started_at);
 CREATE TABLE IF NOT EXISTS pilot_admin_audit(
 id INTEGER PRIMARY KEY AUTOINCREMENT,grant_id TEXT NOT NULL,action TEXT NOT NULL,
 at INTEGER NOT NULL,details TEXT NOT NULL);
 `);
 // In-place additive migration preserves existing grants, tokens and usage.
 if(!db.prepare('PRAGMA table_info(pilot_grants)').all().some(c=>c.name==='unlimited'))
  db.exec('ALTER TABLE pilot_grants ADD COLUMN unlimited INTEGER NOT NULL DEFAULT 0 CHECK(unlimited IN (0,1))');
 const enabled=()=>!!gateway&&config.pilotEnabled===true;
 const maxGrant=()=>config.pilotMaxGrantKop??1000;
 const dailyCap=()=>config.pilotDailyBudgetKop??2000;
 const row=id=>db.prepare('SELECT * FROM pilot_grants WHERE id=?').get(id);
 const code=g=>'QHP-'+hmac(config.accessSecret,'pilot-code:'+g.id+':'+g.nonce);
 const token=g=>'qhp_'+hmac(config.accessSecret,'pilot-token:'+g.id+':'+g.nonce);
 const active=g=>!!g&&g.activated_at!==null&&(g.unlimited===1||g.expires_at>now())&&g.revoked_at===null;
 const dailyUsed=()=>db.prepare('SELECT COALESCE(SUM(charged_kop),0) AS n FROM pilot_usage WHERE started_at>=?').get(now()-86400000).n;
 const details=g=>({active:!!(enabled()&&active(g)),expiresAt:g?.unlimited===1&&g.activated_at!==null?legacyUnlimitedExpiry:g?.expires_at==null?null:new Date(g.expires_at).toISOString(),
 unlimited:g?.unlimited===1,limits:g?.unlimited===1?{}:{requestsRemaining:g?.requests_remaining??0,audioSecondsRemaining:g?.audio_seconds_remaining??0},embeddingIndexVersion:gateway?.embeddingIndexVersion??'pilot-disabled'});
 const audit=(id,action,info)=>db.prepare('INSERT INTO pilot_admin_audit(grant_id,action,at,details) VALUES(?,?,?,?)').run(id,action,now(),JSON.stringify(info));
 function create(body){
  if(!enabled())fail(409,'Реальный пилот выключен. Сначала настройте провайдеров.');
  const label=cleanLabel(body?.label);
  if(!label)fail(400,'Метка: от 1 до 60 символов (буквы, цифры, пробел, точка, дефис или подчёркивание).');
  if(body?.unlimited!==undefined&&typeof body.unlimited!=='boolean')fail(400,'Некорректный режим доступа.');
  const unlimited=body?.unlimited===true;
  let duration=0,requests=0,audio=0,budget=0;
  if(unlimited){
   if(['durationMinutes','requests','audioSeconds','budgetKop'].some(k=>body[k]!==undefined))fail(400,'Безлимитный код не должен содержать индивидуальных лимитов.');
  }else{
   ({durationMinutes:duration,requests,audioSeconds:audio,budgetKop:budget}=body??{});
   if(!safeInteger(duration,issueRanges.durationMin,issueRanges.durationMax))fail(400,'Срок: от 1 до 1440 минут.');
   if(!safeInteger(requests,issueRanges.requestsMin,issueRanges.requestsMax))fail(400,'LLM-запросы: от 1 до 100.');
   if(!safeInteger(audio,issueRanges.audioMin,issueRanges.audioMax))fail(400,'Аудио: от 0 до 600 секунд.');
   if(!safeInteger(budget,issueRanges.budgetMinKop,maxGrant()))fail(400,'Бюджет: от 1 до '+(maxGrant()/100).toFixed(2)+' ₽.');
  }
  return tx(()=>{const id=randomBytes(12).toString('hex'),nonce=randomBytes(16).toString('hex'),g={id,nonce};
   db.prepare('INSERT INTO pilot_grants(id,label,nonce,code_hash,created_at,duration_ms,requests_remaining,audio_seconds_remaining,budget_kop,budget_remaining_kop,unlimited) VALUES(?,?,?,?,?,?,?,?,?,?,?)').run(id,label,nonce,hash(code(g)),now(),duration*60000,requests,audio,budget,budget,unlimited?1:0);
   audit(id,'issue',{unlimited,...(!unlimited?{duration,requests,audio,budget}:{})});
   return {id,accessCode:code(g),budgetKop:unlimited?null:budget,unlimited,testOnly:true};
  });
 }
 function activate(value){
  if(!enabled())fail(503,'Реальный пилот выключен');
  if(typeof value!=='string'||!/^QHP-[A-Za-z0-9_-]{43}$/.test(value.trim()))fail(400,'Некорректный код пилота');
  return tx(()=>{const g=db.prepare('SELECT * FROM pilot_grants WHERE code_hash=?').get(hash(value.trim()));if(!g||g.revoked_at!==null)fail(401,'Код отозван или не найден');
   const t=token(g);if(g.activated_at===null){const at=now();db.prepare('UPDATE pilot_grants SET activated_at=?,expires_at=?,token_hash=? WHERE id=? AND activated_at IS NULL').run(at,g.unlimited===1?null:at+g.duration_ms,hash(t),g.id);}
   const cur=row(g.id);if(!active(cur))fail(402,'Срок доступа истёк');return {token:t,...details(cur)};
  });
 }
 function authorized(t){const g=typeof t==='string'&&t.startsWith('qhp_')?db.prepare('SELECT * FROM pilot_grants WHERE token_hash=?').get(hash(t)):null;
  if(!g||g.revoked_at!==null)fail(401,'Доступ пилота недействителен');return g;}
 function status(t){return details(authorized(t));}
 function reserve(t,kind,quote,audio){
  if(!enabled())fail(503,'Реальные провайдеры выключены');
  return tx(()=>{const g=authorized(t);if(!active(g))fail(402,'Срок доступа истёк');
   const one=price(kind,quote.inputBound,quote.outputBound),total=one*(kind==='embedding'?1:2);
   if(dailyUsed()+total>dailyCap())fail(402,'Дневной бюджет пилота исчерпан; обратитесь к администратору.');
   const requestCost=kind==='chat'?1:0;
   if(g.unlimited!==1){const n=db.prepare('UPDATE pilot_grants SET requests_remaining=requests_remaining-?,audio_seconds_remaining=audio_seconds_remaining-?,budget_remaining_kop=budget_remaining_kop-? WHERE id=? AND revoked_at IS NULL AND expires_at>? AND requests_remaining>=? AND audio_seconds_remaining>=? AND budget_remaining_kop>=?').run(requestCost,audio,total,g.id,now(),requestCost,audio,total);
   if(n.changes!==1)fail(402,'Лимит запросов, аудио или внутренний бюджет исчерпан.');}
   const id=randomBytes(12).toString('hex');
   db.prepare("INSERT INTO pilot_usage(id,grant_id,kind,started_at,state,reserved_kop,charged_kop,basis,audio_seconds) VALUES(?,?,?,?,'pending',?,?,'reserve',?)").run(id,g.id,kind,now(),total,total,audio);
   return {id,grantId:g.id,total,one,kind,audio,requestCost,unlimited:g.unlimited===1};
  });
 }
 function settle(r,out,{accepted=false,success=false,usage=null}={}){
  const attempts=Array.isArray(out?.attempts)?out.attempts.slice(0,2).map(a=>({provider:['polza','alltokens'].includes(a.provider)?a.provider:'unknown',status:Number.isInteger(a.status)?a.status:null,category:typeof a.category==='string'&&/^[a-zA-Z0-9_-]{1,60}$/.test(a.category)?a.category:null,latencyMs:Number.isFinite(a.latencyMs)?Math.round(a.latencyMs):null})): [];
  return tx(()=>{
   const entry=db.prepare('SELECT state FROM pilot_usage WHERE id=?').get(r.id);if(entry?.state!=='pending')return;
   const cost=success||accepted?normalizeUsage(r.kind,usage,r.one):{kop:r.total,basis:'uncertain_failure',input:null,output:null};
   // The fallback can have incurred a provider-side charge. Keep one reservation
   // for an uncertain previous attempt until operator reconciliation.
   if((success||accepted)&&attempts.length>1&&attempts[0].category!=='connect_failure'&&attempts[0].status!==429){cost.kop+=r.one;cost.basis+=' + fallback_reserve';}
   if(!success&&!accepted&&attempts.every(a=>a.category==='connect_failure'||a.status===429||a.status===401||a.status===403||a.status===400||a.status===404)){cost.kop=0;cost.basis='rejected_before_processing';}
   const charge=Math.max(0,cost.kop);
   db.prepare('UPDATE pilot_usage SET finished_at=?,state=?,provider=?,model=?,attempts=?,charged_kop=?,basis=?,prompt_tokens=?,completion_tokens=?,reported_rub=? WHERE id=?').run(now(),success?'succeeded':accepted?'interrupted':'failed',typeof out?.provider==='string'?out.provider:null,typeof out?.model==='string'?out.model:null,JSON.stringify(attempts),charge,cost.basis,cost.input,cost.output,typeof usage?.costRub==='number'&&Number.isFinite(usage.costRub)&&usage.costRub>=0?usage.costRub:null,r.id);
   // Unsuccessful calls with no accepted upstream response restore user quota,
   // but not uncertain provider spend. No double quota charge for fallback.
   const refundQuota=(!success&&!accepted)?1:0;
   if(!r.unlimited)db.prepare('UPDATE pilot_grants SET requests_remaining=requests_remaining+?,audio_seconds_remaining=audio_seconds_remaining+?,budget_remaining_kop=MAX(0,budget_remaining_kop+?) WHERE id=?').run(refundQuota*r.requestCost,refundQuota*r.audio,r.total-charge,r.grantId);
  });
 }
 async function chat(t,raw,signal,send){
  const quote=validateChat(raw),r=reserve(t,'chat',quote,0);let result,accepted=false,success=false,usage=null;
  try {result=await gateway.chat(quote.body,{signal});accepted=true;await send(result.response);success=true;usage=await result.usage;}
  catch(e){if(!result)result=e;throw e;}finally{settle(r,result,{accepted,success,usage});}
 }
 async function speech(t,buffer,language,seconds,signal){
  if(language&&!['ru','en','auto'].includes(language))fail(400,'Недопустимый язык');
  const r=reserve(t,'speech',{inputBound:seconds*150+512,outputBound:512},seconds);let result;
  try{result=await gateway.transcribe(buffer,language,{signal});settle(r,result,{accepted:true,success:true,usage:result.usage});return result.data;}
  catch(e){settle(r,e);throw e;}
 }
 async function embeddings(t,raw,signal){
  const quote=validateEmbeddings(raw),r=reserve(t,'embedding',quote,0);let result;
  try{result=await gateway.embeddings(quote.body,{signal});settle(r,result,{accepted:true,success:true,usage:result.usage});return result.data;}
  catch(e){settle(r,e);throw e;}
 }
 function pilots(){
  return db.prepare('SELECT id,label,created_at,duration_ms,activated_at,expires_at,revoked_at,requests_remaining,audio_seconds_remaining,budget_kop,budget_remaining_kop,unlimited FROM pilot_grants ORDER BY created_at DESC LIMIT 200').all();
 }
 function revoke(id){return tx(()=>{if(!row(id))fail(404,'Доступ не найден');db.prepare('UPDATE pilot_grants SET revoked_at=COALESCE(revoked_at,?) WHERE id=?').run(now(),id);audit(id,'revoke',{});return {revoked:true};});}
 function reveal(id){const g=row(id);if(!g||g.revoked_at!==null)fail(404,'Доступ не найден или отозван');audit(id,'reveal_code',{});return {accessCode:code(g)};}
 function summary(){
  const orders=db.prepare('SELECT o.id,o.plan,o.amount_kop,o.paid_at,o.created_at,g.activated_at,g.expires_at,g.revoked_at,g.requests_remaining,g.audio_seconds_remaining FROM orders o LEFT JOIN grants g ON o.id=g.order_id ORDER BY o.created_at DESC LIMIT 200').all();
  const usage=db.prepare('SELECT id,grant_id,kind,started_at,finished_at,state,provider,model,attempts,reserved_kop,charged_kop,basis,prompt_tokens,completion_tokens,reported_rub,audio_seconds FROM pilot_usage ORDER BY started_at DESC LIMIT 200').all().map(r=>({...r,attempts:r.attempts?JSON.parse(r.attempts):[]}));
  const totals=db.prepare('SELECT COUNT(*) AS calls,COALESCE(SUM(charged_kop),0) AS chargedKop,COALESCE(SUM(reported_rub),0) AS reportedRub FROM pilot_usage').get();
  return {mode:'test',pilotEnabled:enabled(),primaryProvider:config.primaryProvider??null,speechPrimaryProvider:config.speechPrimaryProvider??config.primaryProvider??null,embeddingProvider:config.embeddingProvider??null,embeddingIndexVersion:gateway?.embeddingIndexVersion??null,maxGrantKop:maxGrant(),issueRanges:{...issueRanges,budgetMaxKop:maxGrant()},dailyCapKop:dailyCap(),dailyUsedKop:dailyUsed(),totals,orders,pilots:pilots(),usage};
 }
 function adjust(id,body){
  const reason=cleanLabel(body?.reason),requests=body?.requests,audio=body?.audioSeconds,budget=body?.budgetRemainingKop;
  if(!reason||!safeInteger(requests,0,100)||!safeInteger(audio,0,600)||!safeInteger(budget,0,maxGrant()))fail(400,'Проверьте остатки и причину изменения');
  return tx(()=>{const g=row(id);if(!g||g.revoked_at!==null)fail(404,'Доступ не найден или отозван');
   if(g.unlimited===1)fail(409,'Безлимитный код не имеет индивидуальных лимитов. При необходимости отзовите его.');
   if(db.prepare("SELECT 1 FROM pilot_usage WHERE grant_id=? AND state='pending' LIMIT 1").get(id))fail(409,'Дождитесь окончания запросов');
   const newTotal=g.budget_kop-g.budget_remaining_kop+budget;
   if(newTotal>maxGrant())fail(400,'Новый суммарный бюджет превышает максимум пилота');
   db.prepare('UPDATE pilot_grants SET requests_remaining=?,audio_seconds_remaining=?,budget_remaining_kop=?,budget_kop=? WHERE id=?').run(requests,audio,budget,newTotal,id);
   audit(id,'adjust',{reason,from:{requests:g.requests_remaining,audio:g.audio_seconds_remaining,budget:g.budget_remaining_kop},to:{requests,audio,budget}});
   return {updated:true};
  });
 }
 return {enabled,activate,status,chat,speech,embeddings,create,revoke,reveal,adjust,summary};
}
