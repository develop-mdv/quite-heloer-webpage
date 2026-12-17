'use client';

import { Camera, Expand, X } from 'lucide-react';
import {img} from '@/lib/site';

const shots = [
 {file:'answer',title:'Разбор вопроса по SQL',description:'Пример ответа с пояснением и подсветкой кода.',alt:'Настоящее окно Quiet Helper с объяснением LEFT JOIN и примером SQL-запроса.',width:696,height:720},
 {file:'history',title:'История тренировки',description:'Вопросы и ответы, к которым можно вернуться после сессии.',alt:'Настоящее окно истории Quiet Helper с тренировочными вопросами по SQL и Python.',width:696,height:720},
] as const;

export default function ProductScreens(){
 return <section className="section shell product-screens" id="screenshots" aria-labelledby="screenshots-title">
   <div className="section-intro">
    <p className="eyebrow"><Camera size={16}/> Скриншоты приложения</p>
    <h2 id="screenshots-title">Внутри приложения</h2>
    <p>Два настоящих экрана Quiet Helper с примерами из тренировки.</p>
   </div>
   <div className="screen-gallery">{shots.map(s=>{
     const src=img('screenshots/'+s.file+'.webp');
     const modalId='screenshot-view-'+s.file;
     const openerId='screenshot-open-'+s.file;
     return <figure key={s.file}>
       <div className="shot-stage"><a className="shot-link" id={openerId} href={src} aria-haspopup="dialog" aria-label={'Открыть крупнее: '+s.title} onClick={event=>{
         if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
         const modal=document.getElementById(modalId) as HTMLDialogElement|null;
         if(!modal||typeof modal.showModal!=='function')return;
         event.preventDefault();
         if(!modal.open)modal.showModal();
       }}><img src={src} alt={s.alt} width={s.width} height={s.height} loading="lazy" decoding="async"/><span className="shot-expand"><Expand size={18} aria-hidden="true"/></span></a></div>
       <figcaption><h3>{s.title}</h3><p>{s.description}</p></figcaption>
       <dialog id={modalId} className="shot-lightbox" aria-labelledby={modalId+'-title'} onClose={()=>document.getElementById(openerId)?.focus({preventScroll:true})} onClick={event=>{
         if(event.target===event.currentTarget)event.currentTarget.close();
       }}>
         <div className="shot-lightbox-card">
           <div className="shot-lightbox-bar"><p id={modalId+'-title'}>{s.title}</p><form method="dialog"><button className="shot-close" type="submit" aria-label="Закрыть скриншот"><X size={21} aria-hidden="true"/></button></form></div>
           <img src={src} alt={s.alt} width={s.width} height={s.height} loading="lazy" decoding="async"/>
         </div>
       </dialog>
     </figure>;
   })}</div>
 </section>;
}
