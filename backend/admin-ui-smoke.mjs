// Runs the real admin HTML in Chromium with a synthetic gateway. No network calls.
import {createRequire} from 'node:module';
import {createApp} from './server.mjs';
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.QH_PLAYWRIGHT_MODULE??'playwright-core');
const token='b'.repeat(43);
const config={mode:'test',aiMode:'mock',merchantLogin:'fixture',testPassword1:'one',testPassword2:'two',hashAlgorithm:'sha256',accessSecret:'a'.repeat(43),adminToken:token,port:8787,dbPath:':memory:',pilotEnabled:true,pilotMaxGrantKop:1000,pilotDailyBudgetKop:2000,primaryProvider:'polza',embeddingProvider:'alltokens'};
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
 assert.deepEqual(errors,[]);
 console.log('Admin login, issue, list, revoke, mobile layout verified; mock gateway only.');
}finally{await browser?.close();await app.close();}
