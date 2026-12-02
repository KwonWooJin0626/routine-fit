import type { EffectType, PetExecution } from "./pet-model";
import type { LifeBurdenSettings } from "./life-burden-model";
import { executionSegments } from "./pet-execution";

export const BURDEN_VERSION="life-24h-v1";
export const burdenRates:Record<EffectType,number>={study:9,work:9,exercise:6,growth:6,social:-3,sleep:-4,rest:-7,leisure:-5,none:0,meal:-2,commute:4};
const hour=3600000,day=24*hour;
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export type BurdenProfile={multipliers:Record<string,number>;days:number;updatedWeeks:number;personalized:boolean;version:string};
export type BurdenContribution={id:string;minutes:number;points:number;assumed:boolean;type:EffectType};
export type BurdenView={version:string;score:number|null;raw:number;coverageMinutes:number;unknownMinutes:number;status:"missing"|"partial"|"complete";contributions:BurdenContribution[];profile:BurdenProfile;windowStart:string;at:string};

/** Actual completed segments only. Missing meal duration never becomes a guessed interval. */
export function burdenWindow(records:PetExecution[],now:Date,multipliers:Record<string,number>={}){
  const until=now.getTime(),from=until-day;
  const unique=[...new Map([...records].sort((a,b)=>a.updatedAt.localeCompare(b.updatedAt)).map(r=>[r.id,r])).values()];
  const spans=unique.filter(r=>!r.cancelled&&Date.parse(r.end)<=until).flatMap(r=>{
    const segments=r.type==="meal"?(r.mealMinutes?[{start:Date.parse(r.end)-r.mealMinutes*60000,end:Date.parse(r.end)}]:[]):executionSegments(r);
    return segments.map(s=>({r,start:Math.max(from,s.start),end:Math.min(until,s.end)})).filter(s=>s.end>s.start);
  }).sort((a,b)=>(a.r.type==="meal"?1:0)-(b.r.type==="meal"?1:0)||a.start-b.start||a.r.id.localeCompare(b.r.id));
  const points=[...new Set(spans.flatMap(s=>[s.start,s.end]))].sort((a,b)=>a-b),contributions=new Map<string,BurdenContribution>();
  let coverage=0;
  for(let i=1;i<points.length;i++){
    const s=spans.find(s=>s.start<=points[i-1]&&s.end>=points[i]);if(!s)continue;
    const minutes=(points[i]-points[i-1])/60000,r=s.r,rate=burdenRates[r.type];
    const mental=r.burden?.actual?.mental??r.burden?.planned?.mental;
    const factor=rate>0?(mental===undefined?({light:.75,moderate:1,high:1.25}[r.intensity]):(mental+2)/5):1;
    const n=rate*minutes/60*factor*(multipliers[r.type]??1);
    const old=contributions.get(r.id)??{id:r.id,minutes:0,points:0,assumed:rate>0&&mental===undefined,type:r.type};
    old.minutes+=minutes;old.points+=n;contributions.set(r.id,old);coverage+=minutes;
  }
  const raw=30+[...contributions.values()].reduce((n,r)=>n+r.points,0);
  return {raw,score:coverage>0?clamp(raw,0,100):null,coverageMinutes:coverage,unknownMinutes:Math.max(0,1440-coverage),
    status:coverage===0?"missing" as const:coverage>=1296?"complete" as const:"partial" as const,contributions:[...contributions.values()]};
}

/** Conservative weekly updates from explicit burden feedback, never XP or pet-care events. */
export function burdenProfile(records:PetExecution[],settings:LifeBurdenSettings|undefined,now:Date):BurdenProfile{
  const neutral={multipliers:{},days:0,updatedWeeks:0,personalized:false,version:BURDEN_VERSION};
  const cutoff=now.getTime()-60*day,week=7*day;
  const feedback=(settings?.feedback??[]).filter(r=>Date.parse(r.at)<=now.getTime()&&Date.parse(r.at)>=cutoff).sort((a,b)=>a.at.localeCompare(b.at));
  const rows=feedback.map(f=>({f,w:burdenWindow(records,new Date(f.at))})).filter(r=>r.w.coverageMinutes>=720);
  if(!settings?.enabled||rows.length<14)return {...neutral,days:rows.length};
  const multipliers:Record<string,number>={};let updates=0;
  const first=Date.parse(rows[0].f.at);
  const groups=new Map<number,typeof rows>();for(const r of rows){const key=Math.floor((Date.parse(r.f.at)-first)/week);groups.set(key,[...(groups.get(key)??[]),r]);}
  for(const [group,batch] of groups){
    // Finish a whole week, then use only observations available by that week.
    if(first+(group+1)*week>now.getTime())continue;
    const history=rows.filter(r=>Date.parse(r.f.at)<first+(group+1)*week);if(history.length<14)continue;
    for(const type of Object.keys(burdenRates) as EffectType[]){
      if(!burdenRates[type])continue;
      const observations=history.map(r=>({r,amount:r.w.contributions.filter(c=>c.type===type).reduce((n,c)=>n+c.points,0)})).filter(x=>Math.abs(x.amount)>=1);
      if(observations.length<5||Math.max(...observations.map(x=>x.amount))-Math.min(...observations.map(x=>x.amount))<5)continue;
      // Regularized descriptive fitting: never interpret this adjustment as a causal effect.
      const residual=observations.reduce((n,{r,amount})=>n+((r.f.stress-1)*25-clamp(30+r.w.contributions.reduce((n,c)=>n+c.points*(multipliers[c.type]??1),0),0,100))*amount,0);
      const denominator=observations.reduce((n,x)=>n+x.amount*x.amount,0)+100;
      const old=multipliers[type]??1,adjustment=clamp(residual/denominator*.1*history.length/(history.length+20),-.05,.05);
      multipliers[type]=clamp(old+adjustment,.7,1.3);
    }
    if(batch.length)updates++;
  }
  return {multipliers,days:rows.length,updatedWeeks:updates,personalized:Object.keys(multipliers).length>0,version:BURDEN_VERSION};
}
export function calculateBurden(records:PetExecution[],now=new Date(),settings?:LifeBurdenSettings):BurdenView{
  const profile=burdenProfile(records,settings,now);
  return {...burdenWindow(records,now,profile.multipliers),profile,version:BURDEN_VERSION,windowStart:new Date(now.getTime()-day).toISOString(),at:now.toISOString()};
}
