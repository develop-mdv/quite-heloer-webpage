import '@fontsource-variable/inter';
import '@fontsource-variable/literata';
import type { Metadata } from 'next';
import './style.css';
import { FirstPartyCounts } from './ui';
import { absolute, config, img } from '@/lib/site';

export const metadata: Metadata = {
  metadataBase: new URL(absolute()),
  title: {default:config.title, template:'%s | Quiet Helper'},
  description:config.description,
  alternates:{canonical:absolute()},
  openGraph:{type:'website',locale:'ru_RU',siteName:config.name,title:config.title,description:config.description,url:absolute(), images:[{url:absolute('og.png'),width:1200,height:630,alt:'Quiet Helper: AI-помощник для технических собеседований'}]},
  twitter:{card:'summary_large_image',title:config.title,description:config.description,images:[absolute('og.png')]},
  verification: {
    google: process.env.GOOGLE_SITE_VERIFICATION || 'y7KvmMWu1sBAuzvZnkPmvqRkzy8TCUWFsAZkFVQqJw0',
    ...(process.env.YANDEX_SITE_VERIFICATION ? {yandex: process.env.YANDEX_SITE_VERIFICATION} : {}),
  },
  icons:{icon:img('quiet-icon.png')},
};

export default function RootLayout({children}:{children:React.ReactNode}) {
  return <html lang="ru"><body><FirstPartyCounts/>{children}</body></html>;
}
