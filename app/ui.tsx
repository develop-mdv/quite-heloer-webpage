'use client';
import {useEffect,useRef,useState} from 'react';
import {Copy, Download, Github, Menu, Monitor, Send, Share2, X} from 'lucide-react';
import {absolute,config,img} from '@/lib/site';

type EventName = 'hero_download_click'|'download_click'|'demo_start'|'demo_scenario_change'|'demo_complete'|'github_click'|'docs_click'|'mobile_share'|'faq_expand'|'feedback_submit'|'feedback_click';
type EventParams = Record<string,string>;
declare global { interface Window { ym?: (...args:unknown[])=>void; } }
const consentKey='qh.analytics.v1';
function optedIn() {try{return localStorage.getItem(consentKey)==='yes';} catch{return false;}}
function boot() {
 const id=Number(config.metrikaId);
 if (!id||!optedIn()||document.getElementById('qh-metrika'))return;
 const q:unknown[][]=[];
 window.ym=(...args:unknown[])=>q.push(args);
 Object.assign(window.ym,{a:q,l:Date.now()});
 window.ym(id,'init',{clickmap:false,trackLinks:false,webvisor:false,accurateTrackBounce:false,defer:true});
 const script=document.createElement('script');script.id='qh-metrika';script.async=true;script.src='https://mc.yandex.ru/metrika/tag.js';document.head.append(script);
 const search=new URLSearchParams(location.search);
 const utm=Object.fromEntries(['utm_source','utm_medium','utm_campaign','utm_content','utm_term'].flatMap(k=>{const v=search.get(k);return v&&/^[\p{L}\p{N}_. -]{1,80}$/u.test(v)?[[k,v]]:[];}));
 try {if(Object.keys(utm).length)sessionStorage.setItem('qh.utm',JSON.stringify(utm));}catch{}
 window.ym(id,'hit',location.origin+location.pathname);
}
function track(event:EventName,props?:EventParams) {
 if(!config.metrikaId||!optedIn())return;
 let source={};try{source=JSON.parse(sessionStorage.getItem('qh.utm')||'{}');}catch{}
 window.ym?.(Number(config.metrikaId),'reachGoal',event,{...source,...props});
}
// No cookies, IPs, identifiers, URL or UTM in this event. Navigation never waits.
function aggregate(event:'page'|'stable'|'beta') {
 if(!config.firstPartyCounts || location.origin!==config.url || config.base)return;
 void fetch('/__qh_metrics/'+event,{method:'POST',keepalive:true,credentials:'omit',
  referrerPolicy:'no-referrer',cache:'no-store',mode:'same-origin'}).catch(()=>{});
}
export function FirstPartyCounts() {
 const counted=useRef(false);
 useEffect(()=>{if(!counted.current){counted.current=true;aggregate('page');}},[]);
 return null;
}
export function Analytics() {
 const [panel,setPanel]=useState(false);
 const [choice,setChoice]=useState('');
 useEffect(()=>{if(!config.metrikaId)return;try{const c=localStorage.getItem(consentKey)||'';setChoice(c);setPanel(!c);boot();}catch{}},[]);
 function choose(c:string) {
  try {
   localStorage.setItem(consentKey,c);
   if(c==='yes')boot();
   else {sessionStorage.removeItem('qh.utm');if(choice==='yes')location.reload();}
   setChoice(c);setPanel(false);
  }catch{setPanel(false);}
 }
 if(!config.metrikaId)return null;
 return <><button type="button" className="plain-button" onClick={()=>setPanel(true)}>Настройки аналитики</button>{panel&&<aside className="consent" aria-label="Согласие на аналитику"><b>Разрешить аналитику?</b><p>Метрика помогает понять, откуда приходят посетители. Сайт работает и без неё. <a href={config.base+'/privacy/'}>Подробнее</a></p><div><button className="button small ghost" onClick={()=>choose('no')}>Нет, спасибо</button><button className="button small" onClick={()=>choose('yes')}>Разрешить</button></div></aside>}</>;
}

export function Header({home=false}:{home?:boolean}) {
 const homeUrl=config.base+'/';
 const [expanded,setExpanded]=useState(false);
 const anchor=(section:string)=>home?'#'+section:homeUrl+'#'+section;
 return <header className="site-header"><div className="shell header-layout">
  <a className="brand" href={homeUrl} aria-label="Quiet Helper, главная"><img src={img('quiet-icon.png')} alt="" width="30" height="30"/><span>Quiet Helper</span></a>
  <button className="nav-toggle icon-button" type="button" aria-expanded={expanded} aria-controls="site-nav" aria-label={expanded?'Закрыть меню':'Открыть меню'} onClick={()=>setExpanded(!expanded)}>{expanded?<X size={21}/>:<Menu size={21}/>}</button>
  <nav id="site-nav" className={expanded?'nav open':'nav'} aria-label="Основная навигация" onKeyDown={e=>{if(e.key==='Escape'){setExpanded(false);document.querySelector<HTMLButtonElement>('.nav-toggle')?.focus();}}}>
   <a onClick={()=>setExpanded(false)} href={anchor('features')}>Возможности</a><a onClick={()=>setExpanded(false)} href={anchor('start')}>Как работает</a><a onClick={()=>setExpanded(false)} href={anchor('download')}>Скачать</a><a onClick={()=>setExpanded(false)} href={anchor('pricing')}>Тарифы</a><a onClick={()=>setExpanded(false)} href={anchor('faq')}>FAQ</a>
  </nav>
  <div className="nav-actions">{config.cloud.accountUrl&&<a className="text-link" href={config.cloud.accountUrl}>Войти</a>}<TrackedLink href={config.product} event="github_click" className="icon-button github-icon" ariaLabel="GitHub Quiet Helper"><Github size={20}/></TrackedLink><a className="button small" href={anchor('download')}>Скачать</a></div>
 </div></header>;
}
export function TrackedLink({href,event,children,className,ariaLabel}:{href:string;event:EventName;children:React.ReactNode;className?:string;ariaLabel?:string}) {
 return <a className={className} href={href} aria-label={ariaLabel} onClick={()=>{if(event==='download_click'&&href===config.pilotBeta.download)aggregate('beta');else if(event==='download_click'&&href===config.download)aggregate('stable');track(event);}}>{children}</a>;
}
export function DownloadButton({hero=false,label,small=false}:{hero?:boolean;label?:string;small?:boolean}) {
 return <a href={config.download} className={'button direct-download'+(small?' small':'')} onClick={()=>{aggregate('stable');if(hero)track('hero_download_click');track('download_click',{placement:hero?'hero':'body'});}}><Download size={18}/>{label||config.copy.cta}</a>;
}
export function MobileShare() {
 const [status,setStatus]=useState('');
 const shareLink=absolute('download/');
 async function copy() {
  try{await navigator.clipboard.writeText(shareLink);setStatus('Ссылка скопирована');track('mobile_share',{method:'copy'});}
  catch{setStatus('Скопируй ссылку из поля ниже');}
 }
 async function share() {
  if(!navigator.share){await copy();return;}
  try{await navigator.share({title:'Quiet Helper для Windows',url:shareLink});setStatus('Ссылка отправлена');track('mobile_share',{method:'system'});}
  catch(err){if(!(err instanceof DOMException && err.name==='AbortError')) await copy();}
 }
 return <div className="mobile-share"><p><Monitor size={17}/> Quiet Helper устанавливается на компьютер с Windows x64.</p><div className="share-actions"><button type="button" className="button" onClick={share}><Share2 size={17}/> Отправить на ПК</button><button className="button ghost small" type="button" onClick={copy} aria-label="Скопировать ссылку"><Copy size={17}/> Копировать</button><a className="button ghost small" href={'https://t.me/share/url?url='+encodeURIComponent(shareLink)+'&text='+encodeURIComponent('Quiet Helper для Windows')} onClick={()=>track('mobile_share',{method:'telegram'})}><Send size={16}/> Telegram</a></div>
 <span className="share-status" aria-live="polite">{status}</span>{status.startsWith('Скопируй')&&<input aria-label="Ссылка на страницу скачивания" value={shareLink} readOnly onFocus={e=>e.currentTarget.select()}/>}</div>;
}

export function Demo(){
 const [opened,setOpened]=useState(false);
 const frame=useRef<HTMLIFrameElement>(null);
 const viewed=useRef(new Set(['sql']));
 const started=useRef(false);
 const completed=useRef(false);
 useEffect(()=>{
  function begin(){
   if(!started.current){started.current=true;track('demo_start');}
   setOpened(true);
  }
  function hash(){if(location.hash==='#demo')begin();}
  function message(e:MessageEvent){
   if(e.origin!==location.origin||e.source!==frame.current?.contentWindow||e.data?.source!=='quiet-helper-native-demo-v1')return;
   const {scenario,event}=e.data;
   if(!['sql','python','star'].includes(scenario)||!['used','scenario'].includes(event))return;
   begin();viewed.current.add(scenario);
   if(event==='scenario')track('demo_scenario_change',{scenario});
   if(viewed.current.size===3&&!completed.current){completed.current=true;track('demo_complete');}
  }
  window.addEventListener('hashchange',hash);window.addEventListener('message',message);hash();
  return ()=>{window.removeEventListener('hashchange',hash);window.removeEventListener('message',message);};
 },[]);
 return <section className="demo" aria-label="Интерактивная демонстрация Quiet Helper">
  <div className="demo-cap"><span><span className="demo-dot"/> Интерактивное демо</span><span className="demo-cap-aside">Интерфейс v0.2.0</span></div>
  {opened ? <iframe className="native-demo-frame" ref={frame} src={img('native-demo/')} title="Демо настоящего окна Quiet Helper"
    allow="microphone 'none'; camera 'none'; display-capture 'none'" referrerPolicy="no-referrer"/>
    : <a className="native-demo-cover" href="#demo" aria-label="Запустить интерактивное демо">
       <img alt="Окно Quiet Helper v0.2.0 с учебным разбором SQL" src={img('screenshots/answer.webp')} width={696} height={720}/>
       <span className="button"><span className="play-mark" aria-hidden="true"/>Запустить демо</span>
      </a>}
  <p className="demo-disclaimer">{opened?'Учебные ответы. Запросы к AI-провайдеру не отправляются.':'Настоящий интерфейс приложения с учебными ответами.'} Захват и настройки доступны только в приложении.</p>
 </section>;
}
export function DemoLink(){return <a className="button ghost" href="#demo"><span className="play-mark" aria-hidden="true"/>Посмотреть демо</a>;}
export const faq = [
 ['Что такое Quiet Helper?','Это desktop AI-помощник для технических собеседований и подготовки к ним. Он помогает разбирать заданные вопросы, выбранные задачи с экрана и тренировочные ответы.'],
 ['Как установить приложение?','Скачай установщик для Windows x64 со страницы загрузки и запусти его. Node.js и npm не нужны. При первом запуске подключи совместимого провайдера и проверь соединение. Windows может предупредить о неподписанной сборке.'],
 ['Бесплатное ли оно?','Установщик Quiet Helper можно скачать бесплатно. Можно подключить свою модель и пользоваться приложением без подписки. Сторонние AI-сервисы могут брать плату за запросы. Отдельный платный облачный режим пока недоступен.'],
 ['Нужен ли API-ключ?','Только если его требует выбранный OpenAI-совместимый API. Для Codex CLI вместо ключа в приложении используется вход в Codex.'],
 ['Какие AI-модели поддерживаются?','Подходит модель доступного тебе OpenAI-совместимого API с подходящим ID. Для задач с экрана нужна поддержка изображений. Можно также настроить подключение Codex CLI отдельно.'],
 ['Можно ли использовать локальные модели?','Да, если локальный сервер предоставляет совместимый API. Локальное распознавание через Whisper настраивается отдельно; при недоступности локального пути возможен переход на облачный STT.'],
 ['Поддерживается ли русский язык?','У приложения есть русский интерфейс. Возможности распознавания речи и качество ответов зависят от выбранных моделей и настроек.'],
 ['Где хранится история?','Текст вопросов, ответов и транскриптов сохраняется локально в истории интервью. Сама история не хранит исходные аудиозаписи или снимки экрана.'],
 ['Какие данные передаются AI-провайдерам?','Это зависит от действия и настроек: например, изображение для анализа экрана, аудио при облачном распознавании, текст запроса, релевантная история и фрагменты базы знаний. Подключённые сервисы обрабатывают данные на своих условиях.'],
 ['Можно ли использовать приложение во время реального интервью?','Сначала проверь правила работодателя и получи разрешение на использование AI и обработку разговора. Если это не разрешено, используй Quiet Helper до интервью, чтобы потренироваться.'],
 ['Есть ли версия для macOS?','Публичный установщик на момент запуска сайта доступен только для Windows x64.'],
];
function FaqItem({item}:{item:number}){
 const [q,a]=faq[item];
 return <details className="faq-item" onToggle={e=>{if(e.currentTarget.open)track('faq_expand',{question:String(item+1)});}}><summary>{q}<span aria-hidden="true"/></summary><p>{a}</p></details>;
}
export function Faq(){
 return <div className="faq-list">{[2,1,3,5,8,9].map(item=><FaqItem key={item} item={item}/>)}
 <details className="faq-item faq-more"><summary>Ещё вопросы<span aria-hidden="true"/></summary><div>{[0,4,6,7,10].map(item=><FaqItem key={item} item={item}/>)}</div></details></div>;
}
export function Footer(){
 const b=config.base;
 return <footer className="footer"><div className="shell footer-layout"><div><a className="brand" href={b+'/'}><img src={img('quiet-icon.png')} alt="" width="28" height="28"/><span>Quiet Helper</span></a><p>AI-помощник для подготовки<br/>к собеседованиям на Windows.</p></div>
  <div><b>Продукт</b><a href={b+'/download/'}>Скачать</a><TrackedLink href={b+'/docs/'} event="docs_click">Документация</TrackedLink><a href={b+'/questions/'}>Вопросы для тренировки</a><a href={b+'/kak-proyti-sobesedovanie/'}>Как пройти собеседование</a><a href={b+'/blog/'}>Блог</a></div>
  <div><b>Обратная связь</b><TrackedLink href={config.product} event="github_click">GitHub</TrackedLink><TrackedLink href={config.feedback} event="feedback_click">Написать через GitHub Issues</TrackedLink><a href={'mailto:'+config.seller.email}>{config.seller.email}</a><a href={'tel:'+config.seller.phoneHref}>{config.seller.phone}</a>{config.socials.map(s=><a href={s.url} key={s.url}>{s.label}</a>)}</div>
  <div><b>Информация</b><a href={b+'/privacy/'}>Конфиденциальность</a><a href={b+'/terms/'}>Условия использования</a><a href={b+'/offer/'}>Публичная оферта и возврат</a><Analytics/></div>
 </div><div className="shell footer-seller"><b>Исполнитель: {config.seller.status}</b><span>{config.seller.name} · ИНН {config.seller.inn} · {config.seller.city}</span></div></footer>;
}
