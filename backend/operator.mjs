import {readFileSync} from 'node:fs';
const config=JSON.parse(readFileSync(process.env.QH_CONFIG??'/etc/quiet-helper-cloud-test/config.json','utf8'));
if(config.mode!=='test'||config.aiMode!=='mock')throw Error('Sandbox only');
const [command,arg]=process.argv.slice(2);
const url='http://127.0.0.1:'+config.port+'/api/v1/test/orders';
const headers={Authorization:'Bearer '+config.adminToken,'Content-Type':'application/json'};
let response;
if(command==='admin-token'){console.log(config.adminToken);process.exit(0);}
switch(command){
 case 'invite':
  if(!process.stdout.isTTY)throw Error('Show invitation only in a private interactive terminal; do not redirect output');
  response=await fetch('http://127.0.0.1:'+config.port+'/api/v1/test/checkout/invitations',{method:'POST',headers,body:JSON.stringify({plan:arg??'session'})});
  break;
 case 'create': response=await fetch(url,{method:'POST',headers,body:JSON.stringify({plan:arg??'session'})});break;
 case 'status':
 case 'revoke':
  if(!/^\d{10}$/.test(arg??''))throw Error('Specify order ID');
  response=await fetch(url+'/'+arg+(command==='revoke'?'/revoke':''),{method:command==='revoke'?'POST':'GET',headers});break;
 default: throw Error('Usage: operator.mjs create [session|week|month] | invite [session|week|month] | status ID | revoke ID');
}
const result=await response.json();
if(!response.ok){console.error(result.error?.message??'Request failed');process.exitCode=1;}
else if(command==='invite'){
 console.log('Тестовый заказ: '+result.id+'\nКлюч заказа: '+result.secret+'\nДействует до: '+new Date(result.expiresAt).toISOString());
}else console.log(JSON.stringify(result,null,2));
