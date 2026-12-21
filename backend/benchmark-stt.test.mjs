import test from 'node:test';
import assert from 'node:assert/strict';
import {fixtureSet,score,transcribeRoute,routes,summarize} from './benchmark-stt.mjs';
test('four synthetic fixtures have real mono PCM data, reproducible references, and a silent control',()=>{
 const fixtures=fixtureSet();assert.equal(fixtures.length,4);
 for(const f of fixtures){assert(f.seconds>0&&f.seconds<=15);
  const bytes=f.wav.subarray(44);
  assert.equal(bytes.some(x=>x!==0),f.id!=='silence');
 }
});
test('word errors and exact mixed-language terms are scored separately, silence does not count as WER',()=>{
 assert.deepEqual(score('Что такое LEFT JOIN в SQL','что такое left join в SQL?',['LEFT JOIN','SQL']),{errors:0,words:6,wer:0,termsTotal:2,termsHit:2,missedTerms:[],silenceFalsePositive:false});
 assert.equal(score('Python и Docker','Пайтон и Докер',['Python','Docker']).termsHit,0);
 assert.equal(score('','Спасибо',[]).silenceFalsePositive,true);
});
test('current gateway, alternate chat and dedicated ASR use fixed routes, syntax and preserve unknown costs',async()=>{
 const conf={alltokensKey:'fixture-a',polzaKey:'fixture-p'},f=fixtureSet()[0];
 for(const route of [routes[0],routes[2],routes[5]]){
  const res=await transcribeRoute(route,f,conf,'auto',async(url,request)=>{
   assert.equal(request.redirect,'error');
   if(route.kind==='asr'){
    assert.match(url,/\/audio\/transcriptions$/);assert.equal(request.body.get('model'),route.model);
    assert.equal(request.body.has('language'),false);assert.equal(request.body.get('file').size,f.wav.length);
    return Response.json({text:f.reference});
   }
   assert.match(url,/\/chat\/completions$/);
   const p=JSON.parse(request.body);assert.equal(p.model,route.model);assert.equal(p.reasoning.effort,'minimal');assert.equal(p.messages[0].content[1].input_audio.format,'wav');
   return Response.json({choices:[{message:{content:f.reference},finish_reason:'stop'}],usage:{cost:.01}});
  });
  assert.equal(res.text,f.reference);assert.equal(res.costRub,route.kind==='asr'?null:.01);
 }
});
test('summary excludes silence from latency and accuracy and does not report unknown costs as confirmed',()=>{
 const a={route:routes[0].id,status:'ok',ms:200,score:score('SQL','SQL',['SQL']),reportedRub:null,catalogEstimateRub:.005,accountedRub:.05};
 const b={...a,ms:1000,score:score('','',[])};
 const [s]=summarize([a,b]);assert.equal(s.medianMs,200);assert.equal(s.terms,'1/1');assert.equal(s.unpriced,2);assert.equal(s.silenceTests,1);
});
