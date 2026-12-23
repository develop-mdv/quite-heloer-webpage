const product = 'https://github.com/develop-mdv/Quiet-Helper';
const version = '0.2.0';
const release = product + '/releases/tag/v' + version;
const installer = 'Quiet-Helper-Setup-' + version + '-x64.exe';
export const config = {
  name: 'Quiet Helper',
  title: 'Quiet Helper — AI-помощник для технических собеседований',
  description: 'Готовься к техническим собеседованиям с Quiet Helper для Windows x64. Разбирай вопросы из разговора и с экрана, подключай свои AI-модели. Бесплатное скачивание.',
  url: (process.env.NEXT_PUBLIC_SITE_URL || 'https://quiet-helper.ru').replace(/\/$/, ''),
  base: process.env.NEXT_PUBLIC_BASE_PATH || '',
  product, version, release, installer, sizeMiB:129,
  download: product + '/releases/download/v' + version + '/' + installer,
  checksum: '923da183f72344d0d2d6e64f5e7e50725266d64e2a0fde1fa0f069584d775315',
  pilotBeta: {
    version: "v0.3.0-beta.2",
    download: "https://github.com/develop-mdv/Quiet-Helper/releases/download/v0.3.0-beta.2/Quiet-Helper-Setup-0.3.0-beta.2-x64.exe",
    release: "https://github.com/develop-mdv/Quiet-Helper/releases/tag/v0.3.0-beta.2",
    checksum: "136103f31eb9206a1796cc27cd2b76accf7976c658fc5d684ed6ad770c2bea8d",
  },
  setup: product + '#подключить-ai',
  feedback: product + '/issues/new/choose',
  // Public business details supplied by the seller for the storefront and legal notices.
  seller: {
    name: 'Майборода Дмитрий Владимирович',
    inn: '463202851753',
    status: 'Самозанятый (НПД)',
    city: 'г. Курск, Россия',
    email: 'dima_may@bk.ru',
    phone: '+7 (962) 375-37-72',
    phoneHref: '+79623753772',
  },
  contact: 'mailto:' + (process.env.NEXT_PUBLIC_SUPPORT_EMAIL || 'dima_may@bk.ru'),
  socials: [] as {label:string; url:string}[],
  firstPartyCounts: process.env.NEXT_PUBLIC_FIRST_PARTY_COUNTS === 'true',
  metrikaId: (process.env.NEXT_PUBLIC_METRIKA_ID || '').replace(/[^0-9]/g, ''),
  cloud: {
    // Set only when the production account portal is ready.
    accountUrl: process.env.NEXT_PUBLIC_ACCOUNT_URL || '',
    tiers: [
      {name:'Одно собеседование', price:100, label:'Один сеанс', description:'Попробовать облачный режим на одной тренировке.'},
      {name:'Неделя', price:500, label:'7 дней доступа', description:'Подготовиться к нескольким интервью за неделю.'},
      {name:'Месяц', price:1200, label:'30 дней доступа', description:'Готовиться в своём темпе в течение месяца.'},
    ],
  },
  copy: {
    customHero: Boolean(process.env.NEXT_PUBLIC_HERO_TITLE),
    hero: process.env.NEXT_PUBLIC_HERO_TITLE || 'На собеседование с уверенностью.',
    cta: process.env.NEXT_PUBLIC_HERO_CTA || 'Скачать бесплатно',
  },
};
export const img = (path: string) => config.base + '/'+path;
export const absolute = (path = '') => config.url + '/' + path.replace(/^\//, '');
export const availableRoutes = ['blog','questions','kak-proyti-sobesedovanie','ii-dlya-poiska-raboty','pomoschnik-dlya-sobesedovaniy','interview/sql','interview/python','interview/qa','interview/data-analyst','interview/system-analyst','download','docs','privacy','terms','offer'];
export const futureRoutes = ['alternatives/pluely','alternatives/cluely','alternatives/sobes-tech'];
