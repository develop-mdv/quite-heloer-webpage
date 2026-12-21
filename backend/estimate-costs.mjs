// Catalog snapshot, not an invoice. Adjust volumes to the measured session.
const prices={alltokens:{chatInput:180,chatOutput:897,embedding:25},polzaLower:{chatInput:91.06,chatOutput:455.3,embedding:16.69},polzaHigher:{chatInput:181.99,chatOutput:909.95,embedding:24.08}};
const assumptions={answers:30,answerPromptTokens:2000,answerCompletionTokens:400,
 speechChunks:60,speechPromptTokens:500,speechCompletionTokens:50,embeddingTokens:30000};
const estimate=(p,a)=>({
 answers:a.answers*(a.answerPromptTokens*p.chatInput+a.answerCompletionTokens*p.chatOutput)/1e6,
 speech:a.speechChunks*(a.speechPromptTokens*p.chatInput+a.speechCompletionTokens*p.chatOutput)/1e6,
 embedding:a.embeddingTokens*p.embedding/1e6
});
const scenarios={example:assumptions,longHistory:{...assumptions,answerPromptTokens:6000,answerCompletionTokens:800}};
console.log('Catalog snapshot 2026-12-21; ₽ per 1M tokens; actual price/route, image and audio tokenization may differ.');
for(const [name,a] of Object.entries(scenarios)){
 console.log(name,JSON.stringify(a));
 for(const [provider,p] of Object.entries(prices)){
  const e=estimate(p,a),total=Object.values(e).reduce((n,x)=>n+x,0);
  console.log(provider,JSON.stringify({...Object.fromEntries(Object.entries(e).map(([k,v])=>[k,+v.toFixed(2)])),total:+total.toFixed(2)}));
 }
}
console.log('Proposed internal AI cost envelope, subject to representative measurements:');
for(const price of [100,500,1200])console.log(price+' ₽ access -> '+(price*.4)+' ₽ AI envelope, before adjusting for fees/tax/support.');
