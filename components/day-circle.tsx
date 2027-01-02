"use client";
import { useId,useState,type KeyboardEvent } from "react";
import { toMinutes,toTime,type AppState } from "@/lib/model";
import type { PetDocument } from "@/lib/pet-model";
import { actualTimeSpans,partitionTime,plannedTimeSpans,timeCategoryColor,timeLabel,type TimeSpan } from "@/lib/lifestyle-charts";
import { plannerCategories } from "@/lib/planner-model";

const C=130,point=(minute:number,r:number)=>{const a=minute/1440*2*Math.PI-Math.PI/2;return [C+r*Math.cos(a),C+r*Math.sin(a)].map(n=>n.toFixed(2)).join(" ");};
/** A wedge of the 24-hour pie: midnight on top, noon at the bottom. */
export function wedge(from:number,until:number,outer:number,inner:number){
  const end=Math.min(until,from+1439.9),large=end-from>720?1:0;
  return `M${point(from,outer)}A${outer} ${outer} 0 ${large} 1 ${point(end,outer)}L${point(end,inner)}A${inner} ${inner} 0 ${large} 0 ${point(from,inner)}Z`;
}
const overlaps=(spans:TimeSpan[])=>{const points=[...new Set(spans.flatMap(s=>[s.from,s.until]))].sort((a,b)=>a-b);return points.slice(1).flatMap((until,i)=>new Set(spans.filter(s=>s.from<until&&s.until>points[i]).map(s=>s.id)).size>1?[{from:points[i],until}]:[]);};
const categoryName=(key:TimeSpan["category"])=>plannerCategories[key as keyof typeof plannerCategories]??({sleep:"수면",leisure:"여가"} as Record<string,string>)[key]??"기타";

export function DayCircle({state,date,minute,pet,onEvent,onEmpty}:{state:AppState;date:string;minute:number|null;pet?:PetDocument|null;onEvent?:(blockId:string,date:string)=>void;onEmpty?:()=>void}){
  const title=useId(),[focus,setFocus]=useState<{span:TimeSpan;actual:boolean}|null>(null);
  const planned=plannedTimeSpans(state,date),actual=actualTimeSpans(state,date,pet),plan=partitionTime(planned,date),real=partitionTime(actual,date);
  const wake=toMinutes(state.schedule.wake),bed=toMinutes(state.schedule.bed),asleep=(wake-bed+1440)%1440;
  const key=(run:()=>void)=>(e:KeyboardEvent)=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();run();}};
  const describe=(s:TimeSpan)=>`${s.title}, ${toTime(s.from)}부터 ${s.until===1440?"24:00":toTime(s.until)}까지 ${timeLabel(s.until-s.from)}`;
  const openPlan=(s:TimeSpan)=>{const at=s.id.lastIndexOf(":");onEvent?.(s.id.slice(0,at),s.id.slice(at+1));};
  const hover=(span:TimeSpan,isActual:boolean)=>({onMouseEnter:()=>setFocus({span,actual:isActual}),onMouseLeave:()=>setFocus(null),onFocus:()=>setFocus({span,actual:isActual}),onBlur:()=>setFocus(null)});
  const shown=focus?.span;
  return <div className="day-circle">
    <svg viewBox="0 0 260 260" role="group" aria-labelledby={title}>
      <title id={title}>{`하루 24시간 원. 계획 ${timeLabel(plan.occupied)}, 실제로 한 시간 ${timeLabel(real.occupied)}`}</title>
      <circle className="dc-base" cx={C} cy={C} r="104" onClick={onEmpty}/>
      {asleep>0&&asleep<720&&<path className="dc-sleep" d={bed<wake?wedge(bed,wake,104,38):wedge(bed,wake+1440,104,38)}><title>설정한 수면 시간</title></path>}
      {planned.map(s=><path key={`p${s.id}${s.from}`} className="dc-plan" d={wedge(s.from,s.until,104,38)} fill={timeCategoryColor(s.category,state)} role="button" tabIndex={0} aria-label={`계획 ${describe(s)}`} onClick={()=>openPlan(s)} onKeyDown={key(()=>openPlan(s))} {...hover(s,false)}/>)}
      {actual.map((s,i)=><path key={`a${s.id}${i}`} className="dc-actual" d={wedge(s.from,s.until,92,38)} fill={timeCategoryColor(s.category,state)} role="img" tabIndex={0} aria-label={`한 일 ${describe(s)}`} {...hover(s,true)}/>)}
      {overlaps(planned).map(s=><path key={`o${s.from}`} className="dc-overlap" d={wedge(s.from,s.until,104,38)}/>)}
      {planned.filter(s=>s.until-s.from>=70).map(s=>{const [x,y]=point((s.from+s.until)/2,71).split(" "),filled=actual.some(a=>a.from<=(s.from+s.until)/2&&a.until>=(s.from+s.until)/2);return <text key={`t${s.id}${s.from}`} className={`dc-label ${filled?"is-filled":""}`} x={x} y={Number(y)+3.5}>{s.title.length>5?`${s.title.slice(0,4)}…`:s.title}</text>;})}
      {Array.from({length:24},(_,h)=><line key={h} className="dc-tick" x1={point(h*60,106).split(" ")[0]} y1={point(h*60,106).split(" ")[1]} x2={point(h*60,h%6?109:112).split(" ")[0]} y2={point(h*60,h%6?109:112).split(" ")[1]}/>)}
      {[0,6,12,18].map(h=>{const [x,y]=point(h*60,121).split(" ");return <text key={h} className="dc-hour" x={x} y={Number(y)+4}>{h}</text>;})}
      {minute!==null&&<g className="dc-now" aria-hidden="true"><line x1={point(minute,38).split(" ")[0]} y1={point(minute,38).split(" ")[1]} x2={point(minute,110).split(" ")[0]} y2={point(minute,110).split(" ")[1]}/><circle cx={point(minute,110).split(" ")[0]} cy={point(minute,110).split(" ")[1]} r="3.5"/></g>}
      <text className="dc-total" x={C} y={C-1}>{timeLabel(real.occupied)}</text><text className="dc-caption" x={C} y={C+14}>한 시간</text>
    </svg>
    <p className="dc-note" aria-live="polite">{shown?<><b>{shown.title}</b> {focus.actual?"실제":"계획"} {toTime(shown.from)}–{shown.until===1440?"24:00":toTime(shown.until)}, {categoryName(shown.category)} {timeLabel(shown.until-shown.from)}</>:planned.length||actual.length?<>계획 <b>{timeLabel(plan.occupied)}</b>, 비어 있는 시간 <b>{timeLabel(Math.max(0,1440-asleep-plan.occupied))}</b>{plan.overlap>0&&<>, 겹친 시간 <b>{timeLabel(plan.overlap)}</b></>}</>:"일정을 담으면 하루가 조각으로 채워져요."}</p>
    <p className="dc-legend"><span><i className="is-plan"/>계획</span><span><i className="is-actual"/>실제로 한 시간</span><span><i className="is-sleep"/>설정한 수면</span></p>
  </div>;
}
