import {createServer} from 'node:http';
import {DatabaseSync} from 'node:sqlite';
import {createHash,createHmac,randomBytes,randomInt,timingSafeEqual} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createPilotController,PilotError} from './pilot.mjs';
import {checkoutPage} from './checkout-page.mjs';
import {adminPage} from './admin-page.mjs';
import {readSiteAnalytics,SNAPSHOT} from './site-analytics.mjs';

// Payment sandbox: no live sales. Only separately issued manual pilot grants
// can use real providers after the owner explicitly enables them.
const PREFIX='/api/v1';
const HOUR=3600000;
const plans={
  session:{rubles:100,durationMs:2*HOUR,requests:20,audioSeconds:120},
  week:{rubles:500,durationMs:7*24*HOUR,requests:40,audioSeconds:240},
  month:{rubles:1200,durationMs:30*24*HOUR,requests:60,audioSeconds:360}
};
const aliases={chat:'quiet-helper-chat',speech:'quiet-helper-stt',embedding:'quiet-helper-embedding'};
const hash=s=>createHash('sha256').update(s).digest('hex');
const hmac=(key,s)=>createHmac('sha256',key).update(s).digest('base64url');
function equal(a,b) {const l=Buffer.from(a),r=Buffer.from(b);return l.length===r.length&&timingSafeEqual(l,r);}
class HttpError extends Error{constructor(status,message){super(message);this.status=status;}}
const fail=(status,message)=>{throw new HttpError(status,message)};
function validConfig(config){
 if(config.mode!=='test'||config.aiMode!=='mock')throw Error('Only mode=test and aiMode=mock are supported by this sandbox');
 for(const k of ['merchantLogin','testPassword1','testPassword2','accessSecret','adminToken','dbPath'])if(typeof config[k]!=='string'||!config[k])throw Error('Missing config key: '+k);
 if(config.testPassword1===config.testPassword2)throw Error('Use different test passwords');
 if(config.accessSecret.length<43||config.adminToken.length<43)throw Error('Generate independent random secrets (at least 32 bytes)');
 if(!['md5','sha1','sha256','sha384','sha512','ripemd160'].includes(config.hashAlgorithm))throw Error('Unsupported signature algorithm');
 if(!Number.isInteger(config.port)||config.port<1024||config.port>65535)throw Error('Invalid port');
 if(config.pilotEnabled===true){
  if(!Number.isInteger(config.pilotMaxGrantKop)||config.pilotMaxGrantKop<100||config.pilotMaxGrantKop>10000||!Number.isInteger(config.pilotDailyBudgetKop)||config.pilotDailyBudgetKop<config.pilotMaxGrantKop||config.pilotDailyBudgetKop>20000)throw Error('Invalid pilot budget caps');
 }
}
function amountKopecks(s){
 if(typeof s!=='string'||!/^\d{1,8}(?:\.\d{1,6})?$/.test(s))return null;
 const [rub,frac='']=s.split('.');
 if(/[^0]/.test(frac.slice(2)))return null;
 return Number(rub)*100+Number((frac+'00').slice(0,2));
}
function signed(config,fields){return createHash(config.hashAlgorithm).update(fields.join(':'),'utf8').digest('hex');}
const bearer=req=>{const m=/^Bearer ([A-Za-z0-9_-]{20,128})$/.exec(req.headers.authorization??'');return m?.[1]??'';};
async function readBody(req,maximum){
 const chunks=[];let size=0;
 for await(const chunk of req){size+=chunk.length;if(size>maximum)fail(413,'Тело запроса слишком большое');chunks.push(chunk);}
 return Buffer.concat(chunks);
}
async function jsonBody(req,maximum=1024*1024){
 if(!(req.headers['content-type']??'').startsWith('application/json'))fail(415,'Требуется JSON');
 try{return JSON.parse((await readBody(req,maximum)).toString('utf8'));}
 catch(e){if(e instanceof HttpError)throw e;fail(400,'Некорректный JSON');}
}
function json(res,status,body){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body));}
function plain(res,status,text){res.writeHead(status,{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(text);}
function wavInfo(buf){
 if(buf.length<44||buf.toString('ascii',0,4)!=='RIFF'||buf.toString('ascii',8,12)!=='WAVE')fail(400,'Нужен WAV PCM 16 кГц моно');
 if(buf.readUInt32LE(4)!==buf.length-8)fail(400,'Неверный размер WAV');
 let format=null,bytes=0,maxAbs=0,off=12;
 for(;off+8<=buf.length;){
  const name=buf.toString('ascii',off,off+4),size=buf.readUInt32LE(off+4),end=off+8+size;
  if(end>buf.length)fail(400,'Некорректный WAV');
  if(name==='fmt '&&size>=16){if(format)fail(400,'Некорректный WAV');format={type:buf.readUInt16LE(off+8),channels:buf.readUInt16LE(off+10),rate:buf.readUInt32LE(off+12),byteRate:buf.readUInt32LE(off+16),blockAlign:buf.readUInt16LE(off+20),bits:buf.readUInt16LE(off+22)};}
  if(name==='data'){if(size%2)fail(400,'Некорректный WAV');bytes+=size;for(let i=off+8;i<end;i+=2)maxAbs=Math.max(maxAbs,Math.abs(buf.readInt16LE(i)));}
  off=end+(size%2);
 }
 if(off!==buf.length||!format||format.type!==1||format.channels!==1||format.rate!==16000||format.byteRate!==32000||format.blockAlign!==2||format.bits!==16||!bytes||bytes%2)fail(400,'Нужен WAV PCM 16 кГц моно');
 const seconds=Math.ceil(bytes/32000);if(seconds>30)fail(400,'Тестовый WAV не должен превышать 30 секунд');return {seconds,silent:maxAbs<=4};
}
function wavSeconds(buf){return wavInfo(buf).seconds;}
function vector(text){
 const bytes=createHash('sha256').update(text).digest();
 return Array.from(bytes.subarray(0,16),n=>(n-127.5)/127.5);
}

export function createApp(config,{now=()=>Date.now(),gateway=null,analyticsSnapshotPath=SNAPSHOT}={}){
 validConfig(config);
 if(config.pilotEnabled===true&&!gateway)throw Error('Pilot enabled without provider gateway');
 const db=new DatabaseSync(config.dbPath);
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
 CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY,value TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS orders (
 id INTEGER PRIMARY KEY,plan TEXT NOT NULL,amount_kop INTEGER NOT NULL,
 mode TEXT NOT NULL CHECK(mode='test'),nonce TEXT NOT NULL,created_at INTEGER NOT NULL,paid_at INTEGER,
 duration_ms INTEGER NOT NULL,request_cap INTEGER NOT NULL,audio_cap INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS buyer_checkout (
 order_id INTEGER PRIMARY KEY REFERENCES orders(id),
 secret_hash TEXT NOT NULL, expires_at INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS grants (
 order_id INTEGER PRIMARY KEY REFERENCES orders(id),code_hash TEXT NOT NULL UNIQUE,
 token_hash TEXT UNIQUE,activated_at INTEGER,expires_at INTEGER,revoked_at INTEGER,
 requests_remaining INTEGER NOT NULL,audio_seconds_remaining INTEGER NOT NULL);
 `);
 const fingerprint=hash(config.accessSecret);
 const metadata=db.prepare("SELECT value FROM metadata WHERE key='test-secret-id'").get();
 if(metadata&&metadata.value!==fingerprint){db.close();throw Error('Access secret does not match existing sandbox database');}
 db.prepare("INSERT OR IGNORE INTO metadata(key,value) VALUES ('test-secret-id',?)").run(fingerprint);
 const tx=fn=>{db.exec('BEGIN IMMEDIATE');try{const result=fn();db.exec('COMMIT');return result;}catch(e){db.exec('ROLLBACK');throw e;}};
 const pilot=createPilotController({db,config,now,tx,gateway});
 const getOrder=id=>db.prepare('SELECT * FROM orders WHERE id=?').get(id);
 const getGrant=id=>db.prepare('SELECT * FROM grants WHERE order_id=?').get(id);
 const accessCode=o=>'QHT-'+hmac(config.accessSecret,'code:'+o.id+':'+o.nonce);
 const accessToken=o=>'qht_'+hmac(config.accessSecret,'token:'+o.id+':'+o.nonce);
 const active=g=>g&&g.activated_at!==null&&g.expires_at>now()&&g.revoked_at===null;
 const details=g=>({active:!!active(g),expiresAt:g?.expires_at==null?null:new Date(g.expires_at).toISOString(),
  limits:{requestsRemaining:g?.requests_remaining??0,audioSecondsRemaining:g?.audio_seconds_remaining??0},embeddingIndexVersion:'mock-v1'});
 function localOnly(req){
  if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)||req.headers['x-real-ip']||req.headers['x-forwarded-for']||req.headers['x-forwarded-proto'])fail(404,'Не найдено');
 }
 function admin(req){localOnly(req);if(!equal(bearer(req),config.adminToken))fail(401,'Нет доступа к операторским функциям');}
 function authorized(req){
  const token=bearer(req);if(!token.startsWith('qht_'))fail(401,'Нет тестового токена');
  const g=db.prepare('SELECT * FROM grants WHERE token_hash=?').get(hash(token));
  if(!g||g.revoked_at!==null)fail(401,'Тестовый доступ недействителен');
  return g;
 }
 function consume(req,audio=0){
  return tx(()=>{const g=authorized(req);if(!active(g))fail(402,'Срок тестового доступа истёк');
   const n=db.prepare('UPDATE grants SET requests_remaining=requests_remaining-1,audio_seconds_remaining=audio_seconds_remaining-? WHERE order_id=? AND requests_remaining>0 AND audio_seconds_remaining>=? AND revoked_at IS NULL AND expires_at>?').run(audio,g.order_id,audio,now());
   if(n.changes!==1)fail(402,'Лимит тестового доступа исчерпан');return getGrant(g.order_id);
  });
 }
 function buyerOnly(req){
  if(config.buyerCheckoutEnabled!==true)fail(404,'Не найдено');
  localOnly(req);
  const host=req.headers.host??'';
  if(!/^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/.test(host)||
     (req.headers.origin&&req.headers.origin!=='http://'+host))fail(404,'Не найдено');
 }
 function paymentLink(id,amount){
   const url=new URL('https://auth.robokassa.ru/Merchant/Index.aspx');
   url.search=new URLSearchParams({MerchantLogin:config.merchantLogin,OutSum:amount,InvId:String(id),Description:'Quiet Helper Cloud: тест доступа',IsTest:'1',
    SignatureValue:signed(config,[config.merchantLogin,amount,String(id),config.testPassword1])}).toString();
   return url.toString();
 }
 function createOrder(plan,buyer=false){
  if(typeof plan!=='string'||!Object.hasOwn(plans,plan))fail(400,'Неизвестный тариф');
  const p=plans[plan];
  return tx(()=>{let id;do{id=randomInt(1000000000,2000000000)}while(getOrder(id));
   db.prepare("INSERT INTO orders(id,plan,amount_kop,mode,nonce,created_at,duration_ms,request_cap,audio_cap) VALUES (?,?,?,'test',?,?,?,?,?)").run(id,plan,p.rubles*100,randomBytes(16).toString('hex'),now(),p.durationMs,p.requests,p.audioSeconds);
   const amount=p.rubles.toFixed(2);
   const result={id,plan,amount,mode:'test',paymentUrl:paymentLink(id,amount)};
   if(!buyer)return result;
   const secret=randomBytes(32).toString('base64url');
   const expiresAt=now()+24*HOUR;
   db.prepare('INSERT INTO buyer_checkout(order_id,secret_hash,expires_at) VALUES (?,?,?)').run(id,hash(secret),expiresAt);
   return {...result,secret,expiresAt};
  });
 }
 function confirm(params){
  for(const name of ['OutSum','InvId','SignatureValue'])if(params.getAll(name).length!==1)fail(400,'Отсутствует или повторяется параметр '+name);
  if([...params.keys()].some(k=>k.toLowerCase().startsWith('shp_')))fail(400,'Пользовательские параметры не используются в тесте');
  const sum=params.get('OutSum'),inv=params.get('InvId'),signature=params.get('SignatureValue');
  if(!/^\d{10}$/.test(inv)||amountKopecks(sum)===null||!/^[a-f0-9]+$/i.test(signature))fail(400,'Некорректные параметры');
  if(!equal(signature.toLowerCase(),signed(config,[sum,inv,config.testPassword2])))fail(403,'Неверная подпись');
  const id=Number(inv);
  tx(()=>{
   const o=getOrder(id);if(!o||o.mode!=='test')fail(404,'Тестовый заказ не найден');
   if(amountKopecks(sum)!==o.amount_kop)fail(400,'Сумма отличается от заказа');
   if(o.paid_at!==null)return; // retry after lost HTTP response: never issue a second grant
   db.prepare('UPDATE orders SET paid_at=? WHERE id=? AND paid_at IS NULL').run(now(),id);
   db.prepare('INSERT INTO grants(order_id,code_hash,requests_remaining,audio_seconds_remaining) VALUES (?,?,?,?)').run(id,hash(accessCode(o)),o.request_cap,o.audio_cap);
  });
  return 'OK'+inv;
 }
 function activate(code){
  if(typeof code!=='string'||!/^QHT-[A-Za-z0-9_-]{43}$/.test(code.trim()))fail(400,'Некорректный тестовый код');
  return tx(()=>{
   const g=db.prepare('SELECT * FROM grants WHERE code_hash=?').get(hash(code.trim()));
   if(!g||g.revoked_at!==null)fail(401,'Код не найден или отозван');
   const o=getOrder(g.order_id),token=accessToken(o);
   if(g.activated_at===null){
    const t=now();db.prepare('UPDATE grants SET activated_at=?,expires_at=?,token_hash=? WHERE order_id=? AND activated_at IS NULL').run(t,t+o.duration_ms,hash(token),o.id);
   }
   const current=getGrant(o.id);if(!active(current))fail(402,'Срок тестового доступа истёк');
   // Idempotent activation permits a retry after a lost response, not an extension.
   return {token,...details(current)};
  });
 }
 // Test-only ingress guard. Nginx must also block /test/ from the Internet.
 const rates=new Map();
 function rate(req,path){
  if(path==='/robokassa/result'||path==='/health')return;
  const ip=(req.socket.remoteAddress==='127.0.0.1'||req.socket.remoteAddress==='::ffff:127.0.0.1')?(req.headers['x-real-ip']??req.socket.remoteAddress):req.socket.remoteAddress;
  const t=now(),key=String(ip).slice(0,64)+'|'+(path==='/activate'?'activate':'other');
  if(rates.size>4096)for(const[k,v]of rates)if(t-v.since>60000)rates.delete(k);
  if(rates.size>8192)fail(429,'Слишком много запросов');
  let r=rates.get(key);if(!r||t-r.since>60000){r={since:t,count:0};rates.set(key,r);}
  if(++r.count>(path==='/activate'?20:120))fail(429,'Слишком много запросов');
 }
 const server=createServer({requestTimeout:30000,headersTimeout:10000},async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost');if(!url.pathname.startsWith(PREFIX+'/'))fail(404,'Не найдено');
   const path=url.pathname.slice(PREFIX.length);rate(req,path);
   if(req.method==='GET'&&path==='/health')return json(res,200,{status:'ok',mode:'test',aiMode:'mock',...(pilot.enabled()?{pilotEnabled:true}:{})});
   if(req.method==='GET'&&(path==='/admin'||path==='/admin/')){
    localOnly(req);const nonce=randomBytes(16).toString('base64');
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'});
    return res.end(adminPage(nonce));
   }
   if(path.startsWith('/admin/')){
    admin(req);
    if(req.method==='GET'&&path==='/admin/summary')return json(res,200,pilot.summary());
    if(req.method==='GET'&&path==='/admin/site-analytics')return json(res,200,readSiteAnalytics(analyticsSnapshotPath,now()));
    if(req.method==='POST'&&path==='/admin/pilots')return json(res,201,pilot.create(await jsonBody(req,16384)));
    const match=/^\/admin\/pilots\/([a-f0-9]{24})\/(revoke|code|adjust)$/.exec(path);
    if(req.method==='POST'&&match){
     if(match[2]==='revoke')return json(res,200,pilot.revoke(match[1]));
     if(match[2]==='adjust')return json(res,200,pilot.adjust(match[1],await jsonBody(req,16384)));
     return json(res,200,pilot.reveal(match[1]));
    }
    fail(404,'Маршрут админки не найден');
   }
   if(path==='/robokassa/result'&&['GET','POST'].includes(req.method)){
    let params=url.searchParams;
    if(req.method==='POST'){
     if(url.search)fail(400,'Не смешивайте query и body');
     if(!(req.headers['content-type']??'').startsWith('application/x-www-form-urlencoded'))fail(415,'Требуется form-urlencoded');
     params=new URLSearchParams((await readBody(req,16384)).toString('utf8'));
    }
    return plain(res,200,confirm(params));
   }
   if((path==='/robokassa/return'||path==='/robokassa/fail')&&['GET','POST'].includes(req.method)){
    return plain(res,200,path.endsWith('/fail')?'Тестовая оплата не завершена. Доступ не выдан.':'Вы вернулись с платёжной страницы. Доступ выдаётся только после проверенного ResultURL. Вернитесь к оператору.');
   }
   if(path==='/test/checkout'||path.startsWith('/test/checkout/')){
    buyerOnly(req);
    if(req.method==='GET'&&path==='/test/checkout'){
     const nonce=randomBytes(16).toString('base64');
     res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; style-src 'nonce-"+nonce+"'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'});
     return res.end(checkoutPage(nonce));
    }
    if(req.method==='POST'&&path==='/test/checkout/invitations'){
     admin(req);const body=await jsonBody(req,2048);
     return json(res,201,createOrder(body?.plan,true));
    }
    if(req.method==='POST'&&path==='/test/checkout/status'){
     const body=await jsonBody(req,2048);
     const id=body?.id,secret=bearer(req);
     const invitation=Number.isSafeInteger(id)&&id>=1000000000&&id<2000000000?db.prepare('SELECT * FROM buyer_checkout WHERE order_id=?').get(id):null;
     const valid=equal(hash(secret),invitation?.secret_hash??'0'.repeat(64));
     if(!invitation||!valid||invitation.expires_at<=now())fail(404,'Приглашение недействительно или истекло');
     const o=getOrder(id),g=getGrant(id),amount=(o.amount_kop/100).toFixed(2);
     if(o.paid_at===null)return json(res,200,{status:'pending',amount,paymentUrl:paymentLink(id,amount)});
     if(!g||g.revoked_at!==null||(g.expires_at!==null&&g.expires_at<=now()))return json(res,200,{status:'unavailable'});
     return json(res,200,{status:'paid',amount,accessCode:accessCode(o)});
    }
    fail(404,'Не найдено');
   }
   if(req.method==='POST'&&path==='/test/orders'){admin(req);const body=await jsonBody(req,16384);return json(res,201,createOrder(body?.plan));}
   const orderMatch=/^\/test\/orders\/(\d{10})(?:\/(revoke))?$/.exec(path);
   if(orderMatch){
    admin(req);const id=Number(orderMatch[1]),o=getOrder(id);if(!o)fail(404,'Заказ не найден');
    const g=getGrant(id);
    if(req.method==='GET'&&!orderMatch[2])return json(res,200,{id,plan:o.plan,mode:'test',amount:(o.amount_kop/100).toFixed(2),paid:o.paid_at!==null,paidAt:o.paid_at,accessCode:g&&g.revoked_at===null?accessCode(o):null,access:g?details(g):null});
    if(req.method==='POST'&&orderMatch[2]){if(!g)fail(409,'Доступ пока не выдан');db.prepare('UPDATE grants SET revoked_at=COALESCE(revoked_at,?) WHERE order_id=?').run(now(),id);return json(res,200,{revoked:true});}
   }
   if(req.method==='POST'&&path==='/activate'){const body=await jsonBody(req,16384);return json(res,200,typeof body?.code==='string'&&body.code.trim().startsWith('QHP-')?pilot.activate(body.code):activate(body?.code));}
   if(req.method==='GET'&&path==='/access')return json(res,200,bearer(req).startsWith('qhp_')?pilot.status(bearer(req)):details(authorized(req)));
   if(req.method==='POST'&&bearer(req).startsWith('qhp_')&&['/chat/completions','/audio/transcriptions','/embeddings'].includes(path)){
    const t=bearer(req),controller=new AbortController();
    // Reject invalid credentials before reading a large audio/image request.
    const state=pilot.status(t);if(!state.active)fail(402,'Доступ пилота истёк или выключен');
    res.once('close',()=>{if(!res.writableEnded)controller.abort();});
    if(path==='/chat/completions'){
     const body=await jsonBody(req,4*1024*1024);
     await pilot.chat(t,body,controller.signal,async response=>{
      const contentType=(response.headers.get('content-type')??'').includes('text/event-stream')?'text/event-stream; charset=utf-8':'application/json; charset=utf-8';
      res.writeHead(200,{'Content-Type':contentType,'Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'});
      if(contentType.startsWith('text/event-stream')){
       res.socket?.setNoDelay(true);
       res.flushHeaders();
      }
      if(response.body)await pipeline(Readable.fromWeb(response.body),res);else res.end();
     });
     return;
    }
    if(path==='/embeddings')return json(res,200,await pilot.embeddings(t,await jsonBody(req,1024*1024),controller.signal));
    const type=req.headers['content-type']??'';if(!type.startsWith('multipart/form-data;'))fail(415,'Требуется multipart');
    const buffer=await readBody(req,2*1024*1024);let form;
    try{form=await new Request('http://localhost',{method:'POST',headers:{'Content-Type':type},body:buffer}).formData();}catch{fail(400,'Некорректный multipart');}
    const file=form.get('file'),language=form.get('language');if(form.get('model')!==aliases.speech||!file||typeof file==='string'||(language&&typeof language!=='string'))fail(400,'Неверный формат аудио');
    const wav=Buffer.from(await file.arrayBuffer()),info=wavInfo(wav);
    if(language&&!['ru','en','auto'].includes(language))fail(400,'Недопустимый язык');
    // Reject digital silence locally. This is intentionally not an acoustic VAD;
    // client-side VAD still handles speech boundaries and other noises.
    if(info.silent)return json(res,200,{text:''});
    return json(res,200,await pilot.speech(t,wav,language??'auto',info.seconds,controller.signal));
   }
   if(req.method==='POST'&&path==='/chat/completions'){
    authorized(req);
    const body=await jsonBody(req,12*1024*1024);
    if(body?.model!==aliases.chat||!Array.isArray(body.messages)||body.messages.length>128||!body.messages.length)fail(400,'Неверный формат тестового запроса');
    consume(req);
    const id='chatcmpl-test-'+randomBytes(8).toString('hex'),text='Тестовый ответ Quiet Helper Cloud. Реальная AI-модель не вызывается.';
    const base={id,created:Math.floor(now()/1000),model:aliases.chat};
    if(body.stream){res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store','X-Accel-Buffering':'no'});res.write('data: '+JSON.stringify({...base,object:'chat.completion.chunk',choices:[{index:0,delta:{content:text},finish_reason:null}]})+'\n\n');return res.end('data: '+JSON.stringify({...base,object:'chat.completion.chunk',choices:[{index:0,delta:{},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n');}
    return json(res,200,{...base,object:'chat.completion',choices:[{index:0,message:{role:'assistant',content:text},finish_reason:'stop'}]});
   }
   if(req.method==='POST'&&path==='/audio/transcriptions'){
    authorized(req);
    const type=req.headers['content-type']??'';if(!type.startsWith('multipart/form-data;'))fail(415,'Требуется multipart');
    const buffer=await readBody(req,2*1024*1024);
    let form;try{form=await new Request('http://localhost',{method:'POST',headers:{'Content-Type':type},body:buffer}).formData();}catch{fail(400,'Некорректный multipart');}
    const file=form.get('file');if(form.get('model')!==aliases.speech||!file||typeof file==='string')fail(400,'Неверный формат тестовой транскрибации');
    const seconds=wavSeconds(Buffer.from(await file.arrayBuffer()));consume(req,seconds);
    return json(res,200,{text:'Тестовая транскрипция. Реальное распознавание не выполняется.'});
   }
   if(req.method==='POST'&&path==='/embeddings'){
    authorized(req);const body=await jsonBody(req,1024*1024),items=typeof body?.input==='string'?[body.input]:body?.input;
    if(body?.model!==aliases.embedding||!Array.isArray(items)||!items.length||items.length>96||!items.every(x=>typeof x==='string'&&x.length<=40000))fail(400,'Неверный формат тестовых эмбеддингов');
    consume(req);
    return json(res,200,{object:'list',model:aliases.embedding,data:items.map((s,index)=>({object:'embedding',index,embedding:vector(s)}))});
   }
   fail(404,'Маршрут не найден');
  }catch(e){if(!res.headersSent)json(res,(e instanceof HttpError||e instanceof PilotError)?e.status:502,{error:{message:(e instanceof HttpError||e instanceof PilotError)?e.message:'Поставщик временно недоступен или произошла ошибка сервера',type:'quiet_helper_test_error'}});else res.end();}
 });
 return {server,db,close:async()=>{if(server.listening)await new Promise(resolve=>server.close(resolve));db.close();}};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
 const config=JSON.parse(readFileSync(process.env.QH_CONFIG??'/etc/quiet-helper-cloud-test/config.json','utf8'));
 const providerPath=process.env.QH_PROVIDER_CONFIG??'/etc/quiet-helper-cloud-test/providers.json';
 if(existsSync(providerPath)){
  const values=JSON.parse(readFileSync(providerPath,'utf8'));
  for(const key of ['pilotEnabled','alltokensKey','polzaKey','primaryProvider','speechPrimaryProvider','embeddingProvider','embeddingIndexVersion','pilotMaxGrantKop','pilotDailyBudgetKop'])if(Object.hasOwn(values,key))config[key]=values[key];
 }
 const gateway=config.pilotEnabled===true?(await import('./providers.mjs')).createProviderGateway(config):null;
 const app=createApp(config,{gateway});
 app.server.listen(config.port,'127.0.0.1',()=>console.log('Quiet Helper Cloud sandbox: test payments; manual pilot '+(config.pilotEnabled?'enabled':'disabled')));
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>app.close().then(()=>process.exit(0)));
}
