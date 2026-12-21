import { BookOpen, Check, ChevronRight, Github, MessageCircle, Monitor, Scan, Sparkles } from 'lucide-react';
import {absolute,config} from '@/lib/site';
import {Demo,DemoLink,DownloadButton,Faq,Footer,Header,MobileShare,TrackedLink} from './ui';
import ProductScreens from './product-screens';

const benefits=[
 {title:'Разберись в вопросе',text:'Задай вопрос из разговора и получи объяснение, которое можно пересказать своими словами.',Icon:MessageCircle},
 {title:'Потренируйся на задаче',text:'Покажи задачу с экрана и разбери решение по шагам.',Icon:Scan},
 {title:'Опирайся на свой опыт',text:'Добавь резюме или заметки, чтобы разбирать вопросы на знакомых примерах.',Icon:BookOpen},
];
const steps=[
 ['Скачай приложение','Запусти установщик на компьютере с Windows.'],
 ['Подключи AI-модель','Подойдёт совместимый сервис или локальная модель. В инструкции показано, что указать.'],
 ['Ответь на первый вопрос','Попробуй ответить сам, сравни с разбором и повтори без подсказки.'],
];

export default function Home(){
 const b=config.base;
 const jsonLd={ '@context':'https://schema.org','@type':'SoftwareApplication',name:config.name,description:config.description,url:absolute(),downloadUrl:config.download,applicationCategory:'EducationalApplication',operatingSystem:'Windows x64',softwareVersion:config.version,offers:{'@type':'Offer',price:0,priceCurrency:'RUB'}};
 return <>
 <a className="skip" href="#main">К содержанию</a><Header home/>
 <main id="main">
 <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(jsonLd).replace(/</g,'\\u003c')}}/>
 <section className="hero"><div className="shell hero-wrap">
   <div className="hero-copy">
    <p className="eyebrow"><Monitor size={15}/> AI-помощник для собеседований на Windows</p>
    <h1>{config.copy.customHero ? config.copy.hero : <>На собеседование<br className="hero-break"/> <em>с уверенностью.</em></>}</h1>
    <p className="hero-description">Тренируйся отвечать на вопросы и разбирай задачи в своём темпе, чтобы на интервью было проще объяснить ход мысли.</p>
    <div className="hero-actions"><DownloadButton hero label={config.copy.cta}/><DemoLink/><a className="hero-pricing-link" href="#pricing">Тарифы Cloud <ChevronRight size={16} aria-hidden="true"/></a></div>
    <MobileShare/>
    <ul className="hero-spec" aria-label="Условия скачивания"><li><Check size={14}/> Windows x64</li><li><Check size={14}/> Бесплатное приложение</li><li><Check size={14}/> Свои модели без подписки</li></ul>
   </div>
 </div></section>

 <section id="demo" className="shell demo-stage anchor" aria-labelledby="demo-heading">
   <div className="demo-stage-copy"><p className="eyebrow">Попробуй прямо здесь</p><h2 id="demo-heading">От вопроса<br/>к ответу.</h2><p>Посмотри, как Quiet Helper объясняет задачу по SQL. Или переключись на Python и вопросы про твой опыт.</p><span className="stage-note">Настоящий интерфейс · Учебные ответы</span></div>
   <Demo/>
 </section>

 <section id="pricing" className="section shell anchor" aria-labelledby="pricing-heading">
   <div className="pricing-head">
     <div className="section-intro"><p className="eyebrow">Стоимость</p><h2 id="pricing-heading">Начни бесплатно.</h2><p>Скачай Quiet Helper для Windows и подключи свою модель. Платить Quiet Helper за этот режим не нужно. Сторонний AI-сервис может брать плату за запросы.</p></div>
     <DownloadButton/>
   </div>
   <div className="cloud-pricing">
     <div className="cloud-pricing-head"><div><p className="eyebrow">Quiet Helper Cloud</p><h3>Готовься к собеседованию без настройки AI</h3></div><span className="cloud-badge">Закрытый пилот</span></div>
     <p className="cloud-note">Cloud тестируется в закрытом пилоте. Доступ получают только приглашённые участники по коду. Публичные продажи не открыты; тарифы ниже предварительные. Для бесплатной версии по-прежнему можно подключить свой AI-провайдер.</p>
     <ul className="cloud-grid" aria-label="Планируемые облачные тарифы">
       {config.cloud.tiers.map(tier=><li key={tier.name}><h4>{tier.name}</h4><p className="cloud-price">{tier.price.toLocaleString('ru-RU')} ₽</p><p className="cloud-duration">{tier.label}</p><p>{tier.description}</p></li>)}
     </ul>
     <p className="cloud-note"><a className="text-link" href={b+'/offer/'}>Публичная оферта, получение доступа и условия возврата <ChevronRight size={16}/></a></p>
   </div>
 </section>

 <section id="features" className="section shell anchor">
   <div className="section-intro"><p className="eyebrow">Чем поможет</p><h2>Подготовка, которая ближе к интервью</h2></div>
   <div className="benefit-grid">{benefits.map(({title,text,Icon})=><article className="benefit-card" key={title}><span className="benefit-icon"><Icon size={22}/></span><h3>{title}</h3><p>{text}</p></article>)}</div>
   <div className="role-strip"><a className="text-link" href={b+'/kak-proyti-sobesedovanie/'}>Как пройти собеседование в IT <ChevronRight size={17}/></a></div>
   <div className="role-strip"><p>Для разработчиков, тестировщиков, аналитиков и DevOps.</p><a className="text-link" href={b+'/questions/'}>Вопросы для тренировки <ChevronRight size={17}/></a></div>
 </section>

 <ProductScreens/>

 <section id="start" className="section section-band anchor"><div className="shell">
   <div className="section-intro"><p className="eyebrow">Как начать</p><h2>Первая тренировка за три шага</h2></div>
   <ol className="steps">{steps.map(([h,p],i)=><li key={h}><span className="step-number">0{i+1}</span><h3>{h}</h3><p>{p}</p></li>)}</ol>
   <TrackedLink className="text-link" href={b+'/docs/'} event="docs_click">Инструкция по настройке <ChevronRight size={17}/></TrackedLink>
 </div></section>

 <section id="faq" className="section shell faq-layout anchor">
   <div className="section-intro"><p className="eyebrow">FAQ</p><h2>Частые вопросы</h2><p>Про цену, настройку и использование на интервью.</p></div><Faq/>
 </section>

 <section id="download" className="section shell anchor"><div className="final-card">
   <p className="eyebrow"><Sparkles size={16}/> Quiet Helper для Windows</p>
   <h2>Начни с одного вопроса.</h2><p>Скачай Quiet Helper бесплатно и попробуй первую тренировку.</p>
   <div className="final-actions"><DownloadButton label="Скачать для Windows"/><TrackedLink className="button ghost" href={config.product} event="github_click"><Github size={18}/> Исходный код</TrackedLink></div>
   <MobileShare/><p className="actual-release"><a href={b+'/download/'}>Windows x64 · v{config.version} · Сведения об установщике</a></p>
 </div></section>
 </main><Footer/></>;
}
