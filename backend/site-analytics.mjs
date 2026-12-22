import {readFileSync,statSync} from 'node:fs';
export const SNAPSHOT='/var/lib/quiet-helper-analytics-cache/summary.json';
const keys=['page','stable','beta'];
const safeNum=n=>Number.isSafeInteger(n)&&n>=0;
const safeDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&Number.isFinite(Date.parse(d));
const safeTime=t=>typeof t==='string'&&t.length<=40&&Number.isFinite(Date.parse(t));
const old=(t,now)=>!safeTime(t)||now-Date.parse(t)>15*60*1000||Date.parse(t)>now+60*1000;
const eventCounts=x=>x&&keys.every(k=>safeNum(x[k]))?Object.fromEntries(keys.map(k=>[k,x[k]])):null;
export function readSiteAnalytics(path=SNAPSHOT,now=Date.now()){
 const result={site:null,siteStatus:'unavailable',github:null,githubStatus:'unavailable'};
 try{
  if(statSync(path).size>128*1024)return result;
  const raw=JSON.parse(readFileSync(path,'utf8'));
  const site=raw.site,data=site?.data,period=data?.period;
  if(safeTime(site?.asOf)&&safeDate(period?.from)&&safeDate(period?.through)&&period.from<=period.through){
   const start=Date.parse(period.from),end=Date.parse(period.through);
   const byDay=data.byDay;
   if(end-start===29*86400000&&byDay&&typeof byDay==='object'&&!Array.isArray(byDay)&&Object.keys(byDay).length<=30){
    const periods={};let valid=true;
    for(const [d,counts] of Object.entries(byDay)){if(!safeDate(d)||d<period.from||d>period.through||!eventCounts(counts)){valid=false;break;}}
    if(valid){
     for(const days of [7,30]){
      const lower=new Date(end-(days-1)*86400000).toISOString().slice(0,10);
      const totals={page:0,stable:0,beta:0};
      for(const [d,c] of Object.entries(byDay))if(d>=lower)for(const k of keys)totals[k]+=c[k];
      if(!eventCounts(totals)){valid=false;break;}
      periods[days]={from:lower,through:period.through,events:totals};
     }
     if(valid){result.site={asOf:site.asOf,periods};result.siteStatus=old(site.asOf,now)?'stale':'ok';}
    }
   }
  }
  const gh=raw.github;
  if(safeTime(gh?.asOf)&&Array.isArray(gh.installers)&&gh.installers.length<=500&&gh.installers.every(a=>typeof a.tag==='string'&&/^v?[0-9][A-Za-z0-9.+_-]{0,80}$/.test(a.tag)&&typeof a.asset==='string'&&/^Quiet-Helper-Setup-[A-Za-z0-9.+_-]{1,100}-x64\.exe$/i.test(a.asset)&&safeNum(a.download_count))){
   const installers=gh.installers.map(a=>({tag:a.tag,asset:a.asset,count:a.download_count}));
   const total=installers.reduce((n,a)=>n+a.count,0);
   if(safeNum(total)){result.github={asOf:gh.asOf,total,installers};result.githubStatus=gh.stale||old(gh.asOf,now)?'stale':'ok';}
  }
 }catch{}
 return result;
}
