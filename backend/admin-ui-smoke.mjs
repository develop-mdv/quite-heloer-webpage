// Runs the real admin HTML in Chromium with a synthetic gateway. No network calls.
import {createRequire} from 'node:module';
import {createApp} from './server.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync} from 'node:fs';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.QH_PLAYWRIGHT_MODULE??'playwright-core');
const token='b'.repeat(43);
const config={mode:'test',aiMode:'mock',merchantLogin:'fixture',testPassword1:'one',testPassword2:'two',hashAlgorithm:'sha256',accessSecret:'a'.repeat(43),adminToken:token,port:8787,dbPath:':memory:',buyerCheckoutEnabled:true,pilotEnabled:true,pilotMaxGrantKop:1000,pilotDailyBudgetKop:2000,primaryProvider:'polza',embeddingProvider:'alltokens'};
const app=createApp(config,{gateway:{embeddingIndexVersion:'mock-pilot-v1'}});
await new Promise(r=>app.server.listen(0,'127.0.0.1',r));
let browser;try{
 browser=await chromium.launch({executablePath:process.env.QH_CHROME??'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});
 await page.context().grantPermissions(['clipboard-read','clipboard-write']);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:'+app.server.address().port+'/api/v1/admin/');
 await page.locator('#copy-command').click();
 assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),'sudo qh-cloud-test admin-token');
 assert.match(await page.locator('#command-status').innerText(),/Команда скопирована/);
 await page.locator('#token').fill(token);await page.locator('#login').click();
 await page.locator('#dash').waitFor({state:'visible'});
 assert.match(await page.locator('#enabled').innerText(),/Включён/);
 await page.locator('#issue input[name=label]').fill('QA-pilot');
 await page.locator('#issue-btn').click();await page.locator('#code-box').waitFor({state:'visible'});
 const displayed=await page.locator('#code').innerText();assert.match(displayed,/^QHP-/);
 await page.locator('#pilots tr').filter({hasText:'QA-pilot'}).waitFor();
 // Never store the valid fixture code in the artifact screenshot.
 await page.locator('#logout').click();await page.locator('#token').fill(token);await page.locator('#login').click();
 await page.locator('#pilots tr').filter({hasText:'QA-pilot'}).waitFor();
 mkdirSync('admin-smoke-output',{recursive:true});
 await page.screenshot({path:'admin-smoke-output/admin-desktop.png',fullPage:true});
 page.on('dialog',d=>d.accept());
 await page.getByRole('button',{name:'Отозвать',exact:true}).click();
 await page.locator('#pilots tr').filter({hasText:'Отозван'}).waitFor();
 await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 await page.screenshot({path:'admin-smoke-output/admin-mobile.png',fullPage:true});
 // Separate browser context; no receipts, credentials, or codes in screenshots.
 try{
 const root='http://127.0.0.1:'+app.server.address().port;
 const buyer=await browser.newPage({viewport:{width:390,height:844}});
 const buyerContext=buyer.context();
 await buyerContext.grantPermissions(['clipboard-read','clipboard-write']);
 let externalRequests=0,buyerErrors=0;
 buyer.on('pageerror',()=>{buyerErrors++;});
 await buyerContext.route('**/*',route=>{
  if(new URL(route.request().url()).origin===root)return route.continue();
  externalRequests++;return route.abort();
 });
 const invite=await fetch(root+'/api/v1/test/checkout/invitations',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:'{"plan":"session"}'});
 assert.equal(invite.status,201);
 const {id,secret}=await invite.json();
 const checkout=root+'/api/v1/test/checkout';
 await buyer.goto(checkout,{timeout:10000});
 await buyer.locator('#order').fill(String(id),{timeout:5000});
 await buyer.locator('#secret').fill('x'.repeat(43),{timeout:5000});
 await buyer.locator('#submit').click({timeout:5000});
 await buyer.getByText('Проверь номер и ключ.',{exact:false}).waitFor({timeout:5000});
 assert.equal(await buyer.locator('#code').count(),1);
 assert.equal(await buyer.locator('#result').isVisible(),false);
 await buyer.locator('#secret').fill(secret,{timeout:5000});
 await buyer.locator('#submit').click({timeout:5000});
 const payment=buyer.getByRole('link',{name:/Открыть тестовую Robokassa/});
 await payment.waitFor({timeout:5000});
 const ext=new URL(await payment.getAttribute('href'));
 assert.equal(ext.origin,'https://auth.robokassa.ru');
 assert.equal(ext.searchParams.get('IsTest'),'1');
 assert.equal(ext.href.includes(secret),false);
 const signature=createHash('sha256').update('100.00:'+id+':'+config.testPassword2).digest('hex');
 const callback=await fetch(root+'/api/v1/robokassa/result',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({InvId:String(id),OutSum:'100.00',SignatureValue:signature})});
 assert.equal(callback.status,200);
 await buyer.locator('#submit').click({timeout:5000});
 await buyer.getByText('Тестовая оплата подтверждена.',{exact:true}).waitFor({timeout:5000});
 assert.match(await buyer.locator('#code').innerText(),/^QHT-/);
 await buyer.locator('#copy-code').click({timeout:5000});
 assert.match(await buyer.evaluate(()=>navigator.clipboard.readText()),/^QHT-/);
 await buyer.evaluate(()=>navigator.clipboard.writeText(''));
 assert.equal(await buyer.locator('#secret').inputValue(),'');
 assert.equal(buyer.url(),checkout);
 assert.equal(await buyer.evaluate(()=>localStorage.length+sessionStorage.length),0);
 assert.equal(await buyer.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.equal(externalRequests,0);
 assert.equal(buyerErrors,0);
 }catch{throw new Error('Private buyer browser smoke failed; details suppressed to keep invitation artifacts out of logs.');}
 assert.deepEqual(errors,[]);
 console.log('Admin and private buyer flows verified in Chromium, including mobile layout; mock gateway only.');
}finally{await browser?.close();await app.close();}
