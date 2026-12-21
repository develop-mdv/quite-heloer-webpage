export function checkoutPage(nonce){return `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><title>Тестовая оплата · Quiet Helper</title><style nonce="${nonce}">
:root{color-scheme:dark;font:16px/1.5 system-ui;color:#fafafa;background:#09090b}*{box-sizing:border-box}body{margin:0;padding:24px}main{max-width:560px;margin:12vh auto 0}article{padding:clamp(20px,5vw,36px);background:#15151b;border:1px solid #2a2935;border-radius:20px}h1{font-size:clamp(26px,6vw,42px);line-height:1.13;margin:14px 0}.badge{color:#d8bfff;font-size:13px;font-weight:650;letter-spacing:.04em}p{color:#c1bccf}label{display:block;margin:16px 0 0}input,button,a{font:inherit;border-radius:8px}input{width:100%;margin-top:5px;border:1px solid #5d576c;background:#0e0e14;color:#fff;padding:11px}button,a{display:inline-block;background:#eee7fb;color:#17111f;border:0;font-weight:650;text-decoration:none;padding:11px 14px;cursor:pointer}form button{margin-top:18px}button:disabled{opacity:.6;cursor:wait}small{display:block;margin-top:18px;color:#c1bccf}code{display:block;overflow-wrap:anywhere;background:#0e0e14;padding:12px;border-radius:8px;margin:12px 0}a:focus-visible,button:focus-visible,input:focus-visible{outline:2px solid #d8bfff;outline-offset:3px}[hidden]{display:none!important}
</style></head><body><main><article><span class="badge">QUIET HELPER / ЗАКРЫТЫЙ ТЕСТ</span><h1>Проверка тестовой оплаты</h1><p>Деньги не списываются. Код работает только с тестовыми AI-ответами.</p>
<form id="recover" autocomplete="off"><label>Номер заказа<input id="order" inputmode="numeric" pattern="[0-9]{10}" maxlength="10" required></label><label>Ключ заказа<input id="secret" type="password" minlength="43" maxlength="43" required></label><button id="submit">Проверить заказ</button></form>
<p id="status" role="status" aria-live="polite"></p><a id="pay" target="_blank" rel="noopener noreferrer" hidden>Открыть тестовую Robokassa ↗</a><div id="result" hidden><div>Тестовый код</div><code id="code"></code><button id="copy-code" type="button">Скопировать код</button></div>
<small>После теста в Robokassa вернись в эту вкладку. Подтверждение может прийти с задержкой. Ключ действует 24 часа с создания заказа; в этой странице он не сохраняется.</small>
</article></main><script nonce="${nonce}">
const form=document.querySelector('#recover'),pay=document.querySelector('#pay'),result=document.querySelector('#result'),status=document.querySelector('#status'),submit=document.querySelector('#submit'),code=document.querySelector('#code'),order=document.querySelector('#order'),secret=document.querySelector('#secret');
let timer,revision=0;
function clear(){pay.hidden=true;pay.removeAttribute('href');result.hidden=true;code.textContent='';}
async function check(id,key,version){
 if(version!==revision)return;
 submit.disabled=true;
 try{
  const res=await fetch('./checkout/status',{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+key},body:JSON.stringify({id}),cache:'no-store',credentials:'omit'});
  if(version!==revision)return;
  if(!res.ok){clear();status.textContent=res.status===404?'Проверь номер и ключ. Возможно, срок доступа истёк.':'Проверка временно недоступна. Попробуй ещё раз.';return;}
  const data=await res.json();if(version!==revision)return;
  clear();
  if(data.status==='pending'){const url=new URL(data.paymentUrl);if(url.origin!=='https://auth.robokassa.ru'||url.searchParams.get('IsTest')!=='1')throw new Error();
   status.textContent='Тестовый заказ: '+data.amount+' ₽. Ждём подтверждения от Robokassa.';pay.href=url.href;pay.hidden=false;
   timer=setTimeout(()=>check(id,key,version),8000);
  }else if(data.status==='paid'){status.textContent='Тестовая оплата подтверждена.';code.textContent=data.accessCode;result.hidden=false;secret.value='';}
   else status.textContent='Код отозван или срок доступа истёк.';
 }catch{if(version===revision){clear();status.textContent='Не удалось проверить заказ. Попробуй ещё раз.';}}
 finally{if(version===revision)submit.disabled=false;}
}
document.querySelector('#copy-code').addEventListener('click',async()=>{
 if(!code.textContent)return;
 try{await navigator.clipboard.writeText(code.textContent);status.textContent='Тестовый код скопирован.';}
 catch{status.textContent='Копирование недоступно. Выдели код вручную.';}
});
form.addEventListener('submit',e=>{e.preventDefault();clearTimeout(timer);clear();status.textContent='Проверяем заказ…';void check(Number(order.value),secret.value.trim(),++revision);});
form.addEventListener('input',()=>{++revision;clearTimeout(timer);clear();submit.disabled=false;status.textContent='';});
</script></body></html>`;}
