import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {absolute,availableRoutes,config} from '@/lib/site';
import {topics} from '@/lib/content';
import {DownloadButton,Footer,Header,MobileShare,TrackedLink} from '../ui';
const guides=[["Как пройти собеседование в IT", "kak-proyti-sobesedovanie"], ["ИИ для поиска работы", "ii-dlya-poiska-raboty"], ["ИИ-помощник для собеседований", "pomoschnik-dlya-sobesedovaniy"], ["Пробное техническое собеседование", "blog"], ["Вопросы для тренировки", "questions"]];
const labels=[['Вопросы по SQL','interview/sql'],['Вопросы по Python','interview/python'],['Вопросы для QA','interview/qa'],['Аналитика данных','interview/data-analyst'],['Системный анализ','interview/system-analyst']];
export const dynamicParams=false;
export function generateStaticParams(){return availableRoutes.map(key=>({slug:key.split('/')}));}
export async function generateMetadata({params}:{params:Promise<{slug:string[]}>}):Promise<Metadata>{
 const path=(await params).slug.join('/');
 const topic=topics[path];if(!topic||!availableRoutes.includes(path))notFound();
 const url=absolute(path+'/');
 return {title:topic.title,description:topic.description,alternates:{canonical:url},openGraph:{type:'article',locale:'ru_RU',siteName:config.name,title:topic.title,description:topic.description,url,images:[{url:absolute('og.png'),width:1200,height:630,alt:'Quiet Helper'}]},twitter:{card:'summary_large_image',title:topic.title,description:topic.description,images:[absolute('og.png')]}};
}
export default async function Article({params}:{params:Promise<{slug:string[]}>}){
 const path=(await params).slug.join('/');
 const t=topics[path];if(!t||!availableRoutes.includes(path))notFound();
 const b=config.base;
 return <><a className="skip" href="#main">К содержанию</a><Header/><main id="main" className="article">
 <a className="text-link" href={b+'/'}>На главную</a><h1>{t.title}</h1><p className="article-lede">{t.intro}</p>
 {path==='download'&&<div className="article-card">
  <DownloadButton label="Скачать установщик"/><MobileShare/>
  <p>v{config.version} · Windows x64 · {config.sizeMiB} МиБ</p><p><a className="text-link" href={config.release}>Страница релиза на GitHub</a></p>
  <details className="faq-item"><summary>SHA-256 установщика<span aria-hidden="true"/></summary><code>{config.checksum}</code></details>
 </div>}
 {t.sections.map(s=><section key={s.heading}><h2>{s.heading}</h2><p>{s.body}</p>{s.code&&<pre><code>{s.code}</code></pre>}</section>)}
 {path==='ii-dlya-poiska-raboty'&&<section><h2>Вопросы под твою роль</h2><div className="article-links"><a href={b+'/interview/data-analyst/'}>Аналитик данных</a><a href={b+'/interview/system-analyst/'}>Системный аналитик</a><a href={b+'/interview/qa/'}>QA</a><a href={b+'/interview/sql/'}>SQL</a></div></section>}
 {path==='docs'&&<TrackedLink href={config.setup} event="docs_click" className="text-link">Полная документация на GitHub</TrackedLink>}
 {path==='privacy'&&<section><h2>Правила внешних сервисов</h2><div className="article-links"><a href="https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement">GitHub</a><a href="https://robokassa.com/privacy-policy/">Robokassa</a><a href="https://alltokens.ru/legal/privacy-policy">AllTokens</a><a href="https://polza.ai/documents/user-agreement">Polza AI</a></div></section>}
 {path==='offer'&&<section><h2>Связанные документы</h2><div className="article-links"><a href={b+'/privacy/'}>Политика обработки персональных данных</a><a href={b+'/terms/'}>Условия использования приложения</a><a href={b+'/#pricing'}>Тарифы Cloud</a><a href={'mailto:'+config.seller.email}>Связаться с поддержкой</a></div></section>}
 {path==='download'&&<section aria-labelledby="pilot-download"><h2 id="pilot-download">Бета для закрытого пилота Cloud</h2><p>Тестовая сборка с интерактивным приветственным гайдом. Бесплатные режимы со своим AI-доступом доступны без облачного кода. Для режима Cloud нужен код приглашённого участника; публичные продажи закрыты. Установщик не подписан цифровым сертификатом: проверяйте источник и SHA-256. Стабильная версия для обычного использования доступна выше.</p><div className="article-links"><TrackedLink href={config.pilotBeta.download} event="download_click">Скачать бету {config.pilotBeta.version} для Windows x64</TrackedLink><a href={config.pilotBeta.release}>Что изменилось в бете</a></div><details className="faq-item"><summary>SHA-256 бета-установщика<span aria-hidden="true"/></summary><code>{config.pilotBeta.checksum}</code></details></section>}
 {path==='download'&&<TrackedLink href={b+'/docs/'} event="docs_click" className="text-link">Перейти к настройке модели</TrackedLink>}
 {(guides.some(([,slug])=>slug===path)||path.startsWith('interview/'))&&<section><h2>Ещё для тренировки</h2><div className="article-links">{[...guides,...labels].filter(([,p])=>p!==path).map(([label,p])=><a href={b+'/'+p+'/'} key={p}>{label}</a>)}<a href={b+'/#demo'}>Интерактивное демо</a><a href={b+'/download/'}>Скачать Quiet Helper для Windows</a></div></section>}
 </main><Footer/></>;
}
