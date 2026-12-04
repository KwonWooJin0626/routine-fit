import { localDate,toMinutes,type AppState,type Checkin,type Routine } from "./model";
import { sourceKey,type PetExecution,type PetSource,type ExecutionPlan } from "./pet-model";
import { executionMinutes,executionSegments } from "./pet-execution";
import { plannerExecutionTimes } from "./pet-guidance";
import { occurrencesInWindow } from "./planner";
import { canonicalRoutineId,routineFamily } from "./routine-identity";

const DAY=86400000,MINUTE=60000;
export const ROUTINE_EVIDENCE_VERSION="plan-execution-v1";
const familyFor=(r:PetExecution)=>r.growthKind==="reading"?"reading":r.type==="leisure"?"rest":r.type;
const productive=(r:PetExecution)=>!["meal","sleep","none"].includes(r.type);
const rounded=(n:number)=>Math.round(n*10)/10;
function union(rows:{start:number;end:number}[]){let n=0,end=0;for(const s of [...rows].sort((a,b)=>a.start-b.start)){if(s.end>end){n+=s.end-Math.max(end,s.start);end=s.end;}}return n/MINUTE;}
function hash(s:string){let n=2166136261;for(const c of s)n=Math.imul(n^c.charCodeAt(0),16777619);return (n>>>0).toString(36);}
export type ExecutionObservation={id:string;date:string;canonicalId?:string;family:string;actualMinutes:number;plannedMinutes:number|null;ratio:number|null;routineSources:PetSource[];plans:ExecutionPlan[];planMatches:boolean;capacityEligible:boolean};
export type RoutineEvidence={version:typeof ROUTINE_EVIDENCE_VERSION;date:string;at:string;key:string;observations:ExecutionObservation[];summary:{plannedMinutes:number;comparedPlannedMinutes:number;actualMinutes:number;confirmedMinutes:number;overrunMinutes:number;unconfirmedCount:number;ratio:number|null};mentalHigh:boolean;physicalHigh:boolean;tired:boolean;unwell:boolean;mentalSource:"actual"|"planned"|"unknown";physicalSource:"actual"|"planned"|"unknown";focusMinutes:number;exerciseMinutes:number;exercisePlanned:boolean;availableMinutes:number|null;earliestMinute:number;confidence:"starting"|"partial"|"confirmed"};

export function buildRoutineEvidence(app:AppState,date=localDate(),now=new Date(),checkin?:Checkin,lookbackDays=28):RoutineEvidence{
 const at=now.getTime(),start=Date.parse(date+"T00:00:00+09:00"),end=start+DAY,until=Math.min(end,at);
 const journal=[...new Map([...(app.activityJournal?.records??[])].sort((a,b)=>a.updatedAt.localeCompare(b.updatedAt)).map(r=>[r.id,r])).values()];
 const records=journal.filter(r=>!r.cancelled&&Date.parse(r.end)<=at&&Date.parse(r.end)>=at-lookbackDays*DAY);
 const observations:ExecutionObservation[]=records.filter(r=>r.type!=="meal"||r.mealMinutes!==undefined).map(r=>{
  const routineSources=r.sources.filter(s=>s.kind==="routine"),routine=routineSources.flatMap(s=>app.days.find(d=>d.date===s.date)?.routines.filter(t=>t.id===s.id)??[])[0];
  const plans:ExecutionPlan[]=r.plans??[];
  const planned=plans.length?plans.reduce((n,p)=>n+p.minutes,0):null,minutes=r.type==="meal"?r.mealMinutes!:executionMinutes(r),planMatches=plans.every(p=>!p.effect||p.effect===r.type);
  return {id:r.id,date:localDate(new Date(r.end)),canonicalId:planMatches?(plans.find(p=>p.canonicalId)?.canonicalId??(routine?canonicalRoutineId(routine):undefined)):undefined,family:planMatches?(plans.find(p=>p.family)?.family??(routine?routineFamily(routine):familyFor(r))):familyFor(r),actualMinutes:minutes,plannedMinutes:planned,ratio:planned!==null&&planned>0?(planMatches?Math.min(1,minutes/planned):0):null,routineSources,plans,planMatches,capacityEligible:productive(r)};
 });
 const current=records.filter(r=>Date.parse(r.end)>start&&Date.parse(r.start)<end);
 const allSlices=current.flatMap(r=>(r.type==="meal"?(r.mealMinutes?[{start:Date.parse(r.end)-r.mealMinutes*MINUTE,end:Date.parse(r.end)}]:[]):executionSegments(r)).map(s=>({r,start:Math.max(s.start,start),end:Math.min(s.end,until)})).filter(s=>s.end>s.start)),slices=allSlices.filter(s=>productive(s.r));
 const focusMinutes=union(slices.filter(s=>["study","work","growth"].includes(s.r.type))),exerciseMinutes=union(slices.filter(s=>s.r.type==="exercise"));
 const axis=(name:"mental"|"physical")=>{
  const known=slices.map(s=>({...s,value:s.r.burden?.actual?.[name]??s.r.burden?.planned?.[name],actual:s.r.burden?.actual?.[name]!==undefined})).filter(s=>s.value!==undefined);
  const high=union(known.filter(s=>s.value!>=4)),source=known.length&&known.every(s=>s.actual)?"actual" as const:known.length?"planned" as const:"unknown" as const;
  return {high,source};
 };
 const mental=axis("mental"),physical=axis("physical"),morning=app.morningRecords?.find(m=>m.date===date);
 const c=checkin??app.days.find(d=>d.date===date)?.checkin;
 const energy=c&&c.reported!==false&&c.energyKnown!==false?c.energy:morning?.energy;
 const unwell=!!(c?.unwell||morning?.unwell),tired=unwell||(energy!==undefined&&energy<=2);
 const mentalHigh=mental.high>=90||focusMinutes>=240||(c?.reported!==false&&c?.stressKnown!==false&&(c?.stress??0)>=4)||(tired&&((morning?.previousMental??0)>=4||(morning?.highMentalMinutes??0)>=90));
 const physicalHigh=physical.high>=60||exerciseMinutes>=60||(tired&&((morning?.previousPhysical??0)>=4||(morning?.highPhysicalMinutes??0)>=90));
 const units=new Map<string,{minutes:number;actual:number;confirmed:boolean;comparable:boolean;end:number}>();
 for(const o of occurrencesInWindow(app.planner,date)){
  if(o.date!==date)continue;const times=plannerExecutionTimes(o.block,o.date);if(Date.parse(times.end)>until)continue;
  const skipped=app.planner?.records?.some(r=>r.blockId===o.block.id&&r.date===date&&r.status==="skipped");
  units.set(sourceKey({kind:"planner",id:o.block.id,date:o.date}),{minutes:executionMinutes(times),actual:0,confirmed:!!skipped,comparable:true,end:Date.parse(times.end)});
 }
 for(const r of app.days.find(d=>d.date===date)?.routines??[]){
  if(r.activity?.linkedEvent||r.held||r.minutes<=0)continue;
  if(r.preferredTime&&start+(toMinutes(r.preferredTime)+r.minutes)*MINUTE>until)continue;
  const finished=app.days.find(d=>d.date===date)?.statuses[r.id];
  // A daily routine without a time is comparable only after explicit evidence.
  if(finished)units.set(sourceKey({kind:"routine",id:r.id,date}),{minutes:r.minutes,actual:0,confirmed:finished==="skipped",comparable:true,end:until});
 }
 for(const observation of observations){
  const plans=observation.plans.filter(p=>p.source.date===date);if(!plans.length)continue;
  const total=observation.plannedMinutes??0;
  for(const p of plans){const key=sourceKey(p.source);const old=units.get(key);units.set(key,{minutes:p.minutes,actual:(old?.actual??0)+(observation.planMatches?observation.actualMinutes:0)*(total>0?p.minutes/total:0),confirmed:true,comparable:true,end:p.end?Date.parse(p.end):until});}
 }
 for(const record of current.filter(r=>!r.plans?.length&&(r.type!=="meal"||r.mealMinutes!==undefined)))for(const source of record.sources){const unit=units.get(sourceKey(source));if(unit){unit.confirmed=true;unit.comparable=false;}}
 // Legacy facts without a frozen denominator remain confirmed time, never a guessed ratio.
 const values=[...units.values()],confirmed=values.filter(v=>v.confirmed&&v.comparable);
 const plannedMinutes=values.reduce((n,v)=>n+v.minutes,0),compared=confirmed.reduce((n,v)=>n+v.minutes,0),actual=confirmed.reduce((n,v)=>n+v.actual,0);
 const earliest=date===localDate(now)?Math.max(0,Math.min(1440,(at-start)/MINUTE)):0;
 const wake=toMinutes(app.schedule.wake),bed=toMinutes(app.schedule.bed)+(toMinutes(app.schedule.bed)<=wake?1440:0),from=Math.max(wake,earliest),to=Math.min(1440,bed);
 const occupied=occurrencesInWindow(app.planner,date,from,to).map(o=>({start:start+Math.max(o.from,from)*MINUTE,end:start+Math.min(o.until,to)*MINUTE})).filter(s=>s.end>s.start);
 for(const e of app.schedule.events){const a=toMinutes(e.start),b=a+(toMinutes(e.end)-a+1440)%1440;if(b>from&&a<to)occupied.push({start:start+Math.max(a,from)*MINUTE,end:start+Math.min(b,to)*MINUTE});}
 const available=date===localDate(now)?Math.max(0,to-from-union(occupied)-Math.max(0,3-[app.schedule.breakfast,app.schedule.lunch,app.schedule.dinner].filter(t=>toMinutes(t)<=earliest).length)*20):null;
 const exercisePlanned=occurrencesInWindow(app.planner,date).some(o=>o.block.category==="exercise"&&!app.planner?.records?.some(r=>r.blockId===o.block.id&&r.date===o.date&&r.status==="skipped"));
 const summary={plannedMinutes:rounded(plannedMinutes),comparedPlannedMinutes:rounded(compared),actualMinutes:rounded(actual),confirmedMinutes:rounded(union(allSlices)),overrunMinutes:rounded(confirmed.reduce((n,v)=>n+Math.max(0,v.actual-v.minutes),0)),unconfirmedCount:values.filter(v=>!v.confirmed).length,ratio:compared>0?Math.min(1,actual/compared):null};
 const key=hash(JSON.stringify([date,records.map(r=>[r.id,r.updatedAt,r.plans,r.burden]),journal.filter(r=>r.cancelled).map(r=>[r.id,r.updatedAt]),summary,morning?.recordedAt]));
 return {version:ROUTINE_EVIDENCE_VERSION,date,at:now.toISOString(),key,observations,summary,mentalHigh,physicalHigh,tired,unwell,mentalSource:mental.source,physicalSource:physical.source,focusMinutes:rounded(focusMinutes),exerciseMinutes:rounded(exerciseMinutes),exercisePlanned,availableMinutes:available,earliestMinute:earliest,confidence:observations.length===0?"starting":summary.unconfirmedCount?"partial":"confirmed"};
}

export function fitRoutineToEvidence(r:Routine,e:RoutineEvidence){
 const family=routineFamily(r),original=r.minutes;
 const focus=["study","growth","language","career","reading","planning"].includes(family),exercise=family==="exercise";
 const matching=e.observations.filter(o=>o.capacityEligible&&(o.canonicalId===canonicalRoutineId(r)||o.family===family)&&o.actualMinutes>0&&(!o.plannedMinutes||o.plannedMinutes>=original/2&&o.plannedMinutes<=original*2));
 const recent=matching.filter(o=>Date.parse(o.date+"T00:00:00+09:00")>=Date.parse(e.at)-7*DAY),sample=recent.length>=5&&new Set(recent.map(o=>o.date)).size>=3?recent:matching;
 const enough=sample.length>=5&&new Set(sample.map(o=>o.date)).size>=3,reasons:string[]=[];
 let minutes=original;
 if(enough&&original>0){const sorted=sample.map(o=>o.actualMinutes).sort((a,b)=>a-b),median=sorted[Math.floor(sorted.length/2)];minutes=Math.min(original,Math.max(1,Math.floor(median/5)*5||Math.floor(median)||1));reasons.push(`최근 ${sample.length}건의 실제 수행은 주로 ${Math.round(median)}분이어서 ${minutes}분을 제안해요.`);}
 if((focus&&(e.mentalHigh||e.tired)||exercise&&(e.physicalHigh||e.tired))&&minutes>5){minutes=5;reasons.push(focus?"최근 집중 시간·부담과 오늘 컨디션을 참고해 짧게 시작해요.":"최근 활동 시간·피로와 오늘 컨디션을 참고해 분량을 줄였어요.");}
 if(!reasons.length)reasons.push(e.observations.length?"확인된 실제 수행과 오늘 남은 시간을 참고했어요.":"아직 실제 기록이 적어 기본 분량으로 시작해요.");
 const recovery=family==="rest"||family==="music",workload=recovery&&(e.mentalHigh||e.physicalHigh||e.tired)?1:(focus&&e.mentalHigh||exercise&&e.physicalHigh)?.35:.7;
 const ratios=sample.filter(o=>o.ratio!==null),execution=ratios.length?(2+ratios.reduce((n,o)=>n+(enough&&minutes>0&&o.planMatches?Math.min(1,o.actualMinutes/minutes):o.ratio!),0))/(4+ratios.length):null;
 const changed=minutes!==original,adjusted=changed?{...r,minutes,title:r.title.replaceAll(`${original}분`,`${minutes}분`),detail:`오늘 제안 분량은 ${minutes}분이에요. ${r.detail.replaceAll(`${original}분`,`${minutes}분`)}`.slice(0,300)}:r;
 return {routine:adjusted,workload,execution,observations:sample.length,personalized:enough,reasons:reasons.slice(0,2),originalMinutes:original};
}
