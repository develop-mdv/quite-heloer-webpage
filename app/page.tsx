import {AudioLines, BookOpen, Braces, ChevronRight, CircleCheck, CodeXml, Cpu, Github, History, Layers3, Monitor, Scan, Terminal} from 'lucide-react';
import {absolute,config} from '@/lib/site';
import ProductScreens from './product-screens';
import {Demo,DemoLink,DownloadButton,Faq,Footer,Header,MobileShare,TrackedLink} from './ui';

const roles=[
 ['Backend и Frontend','Как сделать POST идемпотентным при повторном запросе?','questions',CodeXml],
 ['QA и AQA','Почему автотест проходит отдельно, но падает в наборе?','interview/qa',CircleCheck],
 ['Системный анализ','Что должно быть в контракте API отмены заказа?','interview/system-analyst',Layers3],
 ['Аналитика данных и Data Engineering','Почему LEFT JOIN увеличил число строк?','interview/data-analyst',Braces],
 ['DevOps','Что проверить первым, если сервис начал возвращать 503?','questions',Terminal],
] as const;
const steps=[
 ['Установи Quiet Helper','Скачай установщик для Windows x64 и запусти его. Node.js и npm не нужны.'],
 ['Подключи свою модель','Укажи адрес совместимого API и модель. Ключ нужен, только если его требует провайдер.'],
 ['Проведи тренировку','Возьми реальный по сложности вопрос. Сначала ответь вслух, затем сравни ответ с разбором.'],
];

export default function Home(){
 const b=config.base;
 const jsonLd={ '@context':'https://schema.org','@type':'SoftwareApplication',name:config.name,description:config.description,url:absolute(),downloadUrl:config.download,applicationCategory:'EducationalApplication',operatingSystem:'Windows x64',softwareVersion:config.version,offers:{'@type':'Offer',price:0,priceCurrency:'RUB'}};
 return <>
 <a className="skip" href="#main">К содержанию</a><Header home/>
 <main id="main">
 <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(jsonLd).replace(/</g,'\\u003c')}}/>
 <section className="hero"><div className="shell hero-wrap">
   <div className="hero-copy"><div className="eyebrow"><Monitor size={15}/> Desktop AI-ассистент для Windows</div>
    <h1>{config.copy.customHero ? config.copy.hero : <><span>AI-помощник</span><span>для технических</span><span>собеседований</span></>}</h1>
    <p className="hero-tagline">Собеседуйся увереннее. AI всегда под рукой.</p>
    <p className="hero-description">Разбирай сложные технические вопросы и задачи с экрана. Получай объяснения с учётом своего резюме, заметок и базы знаний.</p>
    <div className="hero-actions"><DownloadButton hero/><DemoLink/></div>
    <MobileShare/>
    <p className="hero-spec">Windows x64 <span>·</span> Свои AI-модели <span>·</span> Без обязательной подписки</p>
   </div>
   <Demo/>
 </div></section>

 <ProductScreens/>

 <section id="features" className="section shell anchor">
  <div className="section-intro"><p className="eyebrow">Возможности</p><h2>Разбирай вопрос,<br className="desktop-break"/> пока помнишь контекст</h2><p>Всё, что обычно разбросано между разговором, задачей и заметками, под рукой в одном окне.</p></div>
  <div className="bento">
   <article className="tile tile-speech"><div><AudioLines className="feature-icon"/><h3>Распознавание речи</h3><p>Получай текст разговора, чтобы вернуться к формулировке вопроса или разобрать ответ после тренировки.</p></div><div className="tile-visual wave-card" aria-hidden="true"><div><span>Собеседник</span><AudioLines size={17}/></div><div className="wave">{[9,15,12,25,36,21,11,30,40,22,32,12,19,43,29,18,14,32,23,13,9,20,12,18,8,24,16,10,19,12,8].map((h,i)=><i key={i} style={{height:h}}/>)}</div><span className="mono">Как проверить, что решение масштабируется?</span></div></article>
   <article className="tile tile-screen"><div><Scan className="feature-icon"/><h3>Вопросы с экрана</h3><p>Выдели задачу или весь экран и попроси модель с поддержкой изображений разобрать увиденное.</p></div><div className="tile-visual screen-card" aria-hidden="true"><span>Задача на экране</span><div className="selection">Найти первый неповторяющийся символ</div><kbd>Ctrl</kbd> <kbd>Shift</kbd> <kbd>S</kbd></div></article>
   <article className="tile tile-code"><div><Braces className="feature-icon"/><h3>Код и формулы</h3><p>Читай разбор с форматированием кода, подсветкой синтаксиса и математическими формулами.</p></div><div className="tile-visual code-card" aria-hidden="true"><code><span>def</span> first_unique(text):<br/>&nbsp;&nbsp;counts = Counter(text)<br/>&nbsp;&nbsp;<span>return</span> next(…)</code><small>Сложность: O(n)</small></div></article>
   <article className="tile tile-knowledge"><div><BookOpen className="feature-icon"/><h3>Личная база знаний</h3><p>Добавь резюме, заметки и технические материалы, чтобы опираться на собственный опыт, а не на общие примеры.</p></div><div className="tile-visual files-card" aria-hidden="true"><span><BookOpen size={16}/>Резюме.pdf</span><span><BookOpen size={16}/>Заметки к интервью.md</span><span><BookOpen size={16}/>Технические материалы.txt</span></div></article>
   <article className="tile tile-history"><div><History className="feature-icon"/><h3>Контекст и история</h3><p>Возвращайся к предыдущим вопросам и смотри, что стоило объяснить яснее. Текстовая история хранится на компьютере.</p></div><div className="tile-visual history-card" aria-hidden="true"><span><i/>Уточнение к предыдущему вопросу</span><span><i/>Разбор задачи по SQL</span><span><i/>Тренировочная сессия</span></div></article>
   <article className="tile tile-model"><div><Cpu className="feature-icon"/><h3>Своя модель</h3><p>Подключай облачные и локальные модели через OpenAI-совместимый API. Доступен и отдельный вариант с Codex CLI.</p></div><div className="tile-visual model-card" aria-hidden="true"><span>Модель и доступ</span><code>OpenAI-совместимый API</code><small>URL эндпоинта + ID модели</small></div></article>
  </div>
 </section>

 <section className="section shell role-layout"><div className="section-intro">
  <p className="eyebrow">Для кого</p><h2>Тренируйся на вопросах своей роли</h2><p>Не заучивай формулировку. Объясни, почему выбрал это решение и где оно не сработает.</p><a className="text-link" href={b+'/questions/'}>Все вопросы для тренировки <ChevronRight size={16}/></a>
 </div><div className="role-list">{roles.map(([role,q,slug,Icon])=><a href={b+'/'+slug+'/'} key={role} className="role-row"><Icon size={20}/><span><strong>{role}</strong><small>{q}</small></span><ChevronRight size={17}/></a>)}</div></section>

 <section id="start" className="section section-band anchor"><div className="shell"><div className="section-intro"><p className="eyebrow">Как начать</p><h2>Три шага до первой тренировки</h2></div>
  <ol className="steps">{steps.map(([h,p],i)=><li key={h}><span className="step-number">0{i+1}</span><h3>{h}</h3><p>{p}</p></li>)}</ol>
  <TrackedLink className="text-link" href={b+'/docs/'} event="docs_click">Открыть инструкцию по настройке <ChevronRight size={16}/></TrackedLink>
 </div></section>

 <section className="section shell value-layout"><div className="section-intro"><p className="eyebrow">Почему Quiet Helper</p><h2>Модель выбираешь ты</h2><p>Quiet Helper не требует своего облачного тарифа. Используй то подключение, которое подходит твоему бюджету и сценарию.</p></div>
  <div className="value-card"><div className="value-title"><div><span className="micro">Стоимость приложения</span><strong>Бесплатно</strong></div><span className="device-pill"><Monitor size={15}/> Windows x64</span></div>
   <ul>{['Без обязательной подписки на Quiet Helper','Свои облачные API и локальные модели','Гибкие настройки модели и распознавания','Текстовая история хранится локально','Публичный исходный код на GitHub'].map(x=><li key={x}><CircleCheck size={17}/>{x}</li>)}</ul>
   <p>AI-провайдеры могут тарифицировать свои запросы отдельно. Локальное хранение истории не означает, что вся обработка происходит офлайн.</p>
  </div>
 </section>

 <section id="faq" className="section shell faq-layout anchor"><div className="section-intro"><p className="eyebrow">FAQ</p><h2>Частые вопросы</h2><p>Как настроить модель, что хранится локально и когда можно использовать AI на интервью.</p></div><Faq/></section>

 <section id="download" className="section shell anchor"><div className="final-card"><p className="eyebrow">Quiet Helper · v{config.version}</p><h2>Подготовься к следующему собеседованию с Quiet Helper</h2><div className="final-actions"><DownloadButton label="Скачать бесплатно для Windows"/><TrackedLink className="button ghost" href={config.product} event="github_click"><Github size={18}/> Посмотреть исходный код</TrackedLink></div><MobileShare/><p className="muted actual-release"><a href={b+'/download/'}>Windows x64 · Данные о релизе</a></p></div></section>
 </main><Footer/></>;
}
