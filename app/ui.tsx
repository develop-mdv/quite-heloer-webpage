'use client';
import {useEffect,useRef,useState} from 'react';
import {AudioLines, Check, ChevronLeft, ChevronRight, CircleHelp, CodeXml, Copy, Download, FileText, Github, Headphones, History, Maximize, Menu, Monitor, Scan, Send, Settings2, Share2, Terminal, X} from 'lucide-react';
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
   <a onClick={()=>setExpanded(false)} href={anchor('features')}>Возможности</a><a onClick={()=>setExpanded(false)} href={anchor('start')}>Как работает</a><a onClick={()=>setExpanded(false)} href={anchor('download')}>Скачать</a><a onClick={()=>setExpanded(false)} href={anchor('faq')}>FAQ</a>
  </nav>
  <div className="nav-actions"><TrackedLink href={config.product} event="github_click" className="icon-button github-icon" ariaLabel="GitHub Quiet Helper"><Github size={20}/></TrackedLink><a className="button small" href={anchor('download')}>Скачать</a></div>
 </div></header>;
}
export function TrackedLink({href,event,children,className,ariaLabel}:{href:string;event:EventName;children:React.ReactNode;className?:string;ariaLabel?:string}) {
 return <a className={className} href={href} aria-label={ariaLabel} onClick={()=>track(event)}>{children}</a>;
}
export function DownloadButton({hero=false,label,small=false}:{hero?:boolean;label?:string;small?:boolean}) {
 return <a href={config.download} className={'button direct-download'+(small?' small':'')} onClick={()=>{if(hero)track('hero_download_click');track('download_click',{placement:hero?'hero':'body'});}}><Download size={18}/>{label||config.copy.cta}</a>;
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
 return <div className="mobile-share"><p><Monitor size={17}/> Quiet Helper устанавливается на компьютер с Windows x64.</p><div className="share-actions"><button type="button" className="button" onClick={share}><Share2 size={17}/> Поделиться</button><button className="button ghost small" type="button" onClick={copy} aria-label="Скопировать ссылку"><Copy size={17}/> Копировать</button><a className="button ghost small" href={'https://t.me/share/url?url='+encodeURIComponent(shareLink)+'&text='+encodeURIComponent('Quiet Helper для Windows')} onClick={()=>track('mobile_share',{method:'telegram'})}><Send size={16}/> Telegram</a></div>
 <span className="share-status" aria-live="polite">{status}</span>{status.startsWith('Скопируй')&&<input aria-label="Ссылка на страницу скачивания" value={shareLink} readOnly onFocus={e=>e.currentTarget.select()}/>}</div>;
}

const scenarios = [
 {id:'sql',label:'SQL',question:'Чем LEFT JOIN отличается от INNER JOIN?',headline:'Разница в строках без пары',answer:'INNER JOIN возвращает только строки, для которых нашлась пара в обеих таблицах. LEFT JOIN сохраняет все строки левой таблицы; если пары справа нет, справа будут NULL.',code:'SELECT u.name, o.id\nFROM users AS u\nLEFT JOIN orders AS o ON o.user_id = u.id;',note:'Здесь пользователь без заказа всё равно попадёт в результат.'},
 {id:'python',label:'Python',question:'Чем генератор отличается от списка?',headline:'Генератор вычисляет значения по одному',answer:'Список сразу хранит все элементы. Генератор выдаёт следующий элемент по запросу и подходит, когда вход большой, а результаты используются последовательно.',code:'squares = (n * n for n in range(1_000_000))\nprint(next(squares))  # 0\nprint(next(squares))  # 1',note:'Пройденные значения не сохраняются: для повторного прохода создай новый генератор.'},
 {id:'star',label:'Поведенческий',question:'Расскажи о случае, когда релиз оказался под угрозой.',headline:'Собери ответ по схеме STAR',answer:'Сначала обозначь ситуацию и свою задачу. Затем расскажи, что сделал лично ты, и чем это закончилось. Оставь в ответе только те факты, которые можешь объяснить на уточняющих вопросах.',code:'S — за день до релиза упал тест миграции\nT — проверить последствия для данных\nA — воспроизвёл сбой и предложил откат\nR — релиз перенесли до повторной проверки',note:'Это учебный пример. Для своего ответа подставь собственный опыт.'},
];
function Code({value}:{value:string}) {
 const rex=/(\b(?:SELECT|FROM|LEFT JOIN|AS|ON|print|next|for|in|range)\b|\b[\d_]+\b|#[^\n]*)/g;
 return <pre><code>{value.split(rex).map((token,i)=>i%2?<span className="syntax" key={i}>{token}</span>:token)}</code></pre>;
}
export function Demo(){
 const [active,setActive]=useState(0);
 const [opened,setOpened]=useState(false);
 const viewed=useRef(new Set([0]));
 const started=useRef(false);
 const completed=useRef(false);
 const demoRef=useRef<HTMLElement>(null);
 function begin(){if(!started.current){started.current=true;track('demo_start');}setOpened(true);}
 function select(i:number) {
  begin();setActive(i);viewed.current.add(i);
  if(i!==active)track('demo_scenario_change',{scenario:scenarios[i].id});
  if(viewed.current.size===3&&!completed.current){completed.current=true;track('demo_complete');}
 }
 useEffect(()=>{
  const handler=()=>{if(location.hash==='#demo')begin();};
  window.addEventListener('hashchange',handler);handler();
  return ()=>window.removeEventListener('hashchange',handler);
 },[]);
 const s=scenarios[active];
 return <section id="demo" ref={demoRef} className="demo anchor" aria-label="Интерактивная демонстрация Quiet Helper">
  <div className="demo-cap"><span><span className="demo-dot"/> Интерактивная демонстрация</span><span className="demo-cap-aside">Тренировочная сессия · Без API</span></div>
  <div className="demo-card">
   <div className="app-bar"><div><img src={img('quiet-icon.png')} alt="" width="23" height="23"/><b>Quiet Helper</b></div><div className="app-tools" aria-hidden="true"><Headphones/><History/><Settings2/><X/></div></div>
   <div className="demo-body">
    <div className="scenario-pane"><p className="micro">Выбери сценарий</p><div role="tablist" aria-label="Сценарии демо" className="scenario-tabs" onKeyDown={e=>{
     let i:number|undefined;if(e.key==='ArrowRight'||e.key==='ArrowDown')i=(active+1)%scenarios.length;if(e.key==='ArrowLeft'||e.key==='ArrowUp')i=(active+scenarios.length-1)%scenarios.length;if(e.key==='Home')i=0;if(e.key==='End')i=scenarios.length-1;
     if(i!==undefined){e.preventDefault();select(i);document.getElementById('qtab-'+i)?.focus();}
    }}>{scenarios.map((x,i)=><button type="button" key={x.id} role="tab" id={'qtab-'+i} aria-selected={active===i} aria-controls="question-panel" tabIndex={active===i?0:-1} onClick={()=>select(i)}>{i===0?<Terminal size={16}/>:i===1?<CodeXml size={16}/>:<CircleHelp size={16}/>}<span>{x.label}</span></button>)}</div>
    <div className="transcript"><span><AudioLines size={16}/> Собеседник</span><p>{s.question}</p></div></div>
    <div className="answer-pane" id="question-panel" role="tabpanel" aria-labelledby={'qtab-'+active} tabIndex={0}>
     <div className="answer-toolbar"><ChevronLeft size={15}/><span>Ответ {active+1} из {scenarios.length}</span><ChevronRight size={15}/></div>
     <div className="answer-content" key={s.id}><h2>{s.headline}</h2><p>{s.answer}</p><Code value={s.code}/><p className="answer-note">{s.note}</p></div>
    </div>
   </div>
   <div className="app-bottom" aria-hidden="true"><span><Monitor/>Экран</span><span><Scan/>Область</span><span><AudioLines/>По разговору</span><span className="app-input">Спросить что угодно…</span><Maximize size={15} className="app-max"/></div>
  </div>
  <p className="demo-disclaimer">{opened?'Ответы подготовлены заранее. Ничего не отправляется AI-провайдеру.':'Веб-демо по интерфейсу приложения. Ответы подготовлены заранее.'}</p>
 </section>;
}
export function DemoLink(){return <a className="button ghost" href="#demo" onClick={()=>window.dispatchEvent(new Event('hashchange'))}><span className="play-mark" aria-hidden="true"/>Посмотреть демо</a>;}
export const faq = [
 ['Что такое Quiet Helper?','Это desktop AI-помощник для технических собеседований и подготовки к ним. Он помогает разбирать заданные вопросы, выбранные задачи с экрана и тренировочные ответы.'],
 ['Как установить приложение?','Скачай установщик для Windows x64 со страницы загрузки и запусти его. Node.js и npm не нужны. При первом запуске подключи совместимого провайдера и проверь соединение. Windows может предупредить о неподписанной сборке.'],
 ['Бесплатное ли оно?','Установщик Quiet Helper можно скачать бесплатно. Обязательной подписки на Quiet Helper нет. Сторонний AI-провайдер может тарифицировать свои запросы отдельно.'],
 ['Нужен ли API-ключ?','Только если его требует выбранный OpenAI-совместимый API. Для Codex CLI вместо ключа в приложении используется вход в Codex.'],
 ['Какие AI-модели поддерживаются?','Подходит модель доступного тебе OpenAI-совместимого API с подходящим ID. Для задач с экрана нужна поддержка изображений. Можно также настроить подключение Codex CLI отдельно.'],
 ['Можно ли использовать локальные модели?','Да, если локальный сервер предоставляет совместимый API. Локальное распознавание через Whisper настраивается отдельно; при недоступности локального пути возможен переход на облачный STT.'],
 ['Поддерживается ли русский язык?','У приложения есть русский интерфейс. Возможности распознавания речи и качество ответов зависят от выбранных моделей и настроек.'],
 ['Где хранится история?','Текст вопросов, ответов и транскриптов сохраняется локально в истории интервью. Сама история не хранит исходные аудиозаписи или снимки экрана.'],
 ['Какие данные передаются AI-провайдерам?','Это зависит от действия и настроек: например, изображение для анализа экрана, аудио при облачном распознавании, текст запроса, релевантная история и фрагменты базы знаний. Подключённые сервисы обрабатывают данные на своих условиях.'],
 ['Можно ли использовать приложение во время реального интервью?','Сначала проверь правила работодателя и получи разрешение на использование AI и обработку разговора. Если это не разрешено, используй Quiet Helper до интервью, чтобы потренироваться.'],
 ['Есть ли версия для macOS?','Публичный установщик на момент запуска сайта доступен только для Windows x64.'],
];
export function Faq(){return <div className="faq-list">{faq.map(([q,a],i)=><details key={q} className="faq-item" onToggle={e=>{if(e.currentTarget.open)track('faq_expand',{question:String(i+1)});}}><summary>{q}<span aria-hidden="true"/></summary><p>{a}</p></details>)}</div>;}
export function Footer(){
 const b=config.base;
 return <footer className="footer"><div className="shell footer-layout"><div><a className="brand" href={b+'/'}><img src={img('quiet-icon.png')} alt="" width="28" height="28"/><span>Quiet Helper</span></a><p>Desktop AI-ассистент для Windows.<br/>Готовься к техническим собеседованиям.</p></div>
  <div><b>Продукт</b><a href={b+'/download/'}>Скачать</a><TrackedLink href={b+'/docs/'} event="docs_click">Документация</TrackedLink><a href={b+'/questions/'}>Вопросы для тренировки</a><a href={b+'/blog/'}>Блог</a></div>
  <div><b>Обратная связь</b><TrackedLink href={config.product} event="github_click">GitHub</TrackedLink><TrackedLink href={config.feedback} event="feedback_click">Написать через GitHub Issues</TrackedLink>{config.contact&&<a href={config.contact}>Контакты</a>}{config.socials.map(s=><a href={s.url} key={s.url}>{s.label}</a>)}</div>
  <div><b>Информация</b><a href={b+'/privacy/'}>Конфиденциальность</a><a href={b+'/terms/'}>Условия использования</a><Analytics/></div>
 </div></footer>;
}
