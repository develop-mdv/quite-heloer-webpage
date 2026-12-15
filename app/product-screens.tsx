import { Camera, Expand } from 'lucide-react';
import {img} from '@/lib/site';
const shots = [
 {file:'answer',title:'Разбор вопроса по SQL',description:'Пример ответа с пояснением и подсветкой кода.',alt:'Настоящее окно Quiet Helper с объяснением LEFT JOIN и примером SQL-запроса.',width:696,height:720},
 {file:'history',title:'История тренировки',description:'Вопросы и ответы, к которым можно вернуться после сессии.',alt:'Настоящее окно истории Quiet Helper с тренировочными вопросами по SQL и Python.',width:696,height:720},
] as const;
export default function ProductScreens(){
 return <section className="section shell product-screens" id="screenshots" aria-labelledby="screenshots-title">
   <div className="section-intro">
    <p className="eyebrow"><Camera size={16}/> Скриншоты приложения</p>
    <h2 id="screenshots-title">Так выглядит Quiet Helper</h2>
    <p>Настоящие окна версии 0.2.0 на Windows. Вопросы и ответы учебные, без личных данных.</p>
   </div>
   <div className="screen-gallery">{shots.map(s=><figure key={s.file}>
     <div className="shot-stage"><a className="shot-link" href={img('screenshots/'+s.file+'.webp')} aria-label={'Открыть крупнее: '+s.title}><img src={img('screenshots/'+s.file+'.webp')} alt={s.alt} width={s.width} height={s.height} loading="lazy" decoding="async"/><span className="shot-expand"><Expand size={18}/></span></a></div>
     <figcaption><h3>{s.title}</h3><p>{s.description}</p></figcaption>
   </figure>)}</div>
 </section>;
}
