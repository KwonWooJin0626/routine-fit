import type { AppState } from "./model";
import { localDate } from "./model";
import type { PetDocument,PetExecution } from "./pet-model";
import type { Planner } from "./planner-model";
import { addDate,mondayOf,occurrencesInWindow,type Occurrence } from "./planner";
import { actualTimeSpans,partitionTime } from "./lifestyle-charts";
import { executionMinutes } from "./pet-execution";

export type DeskEvent=Occurrence&{status?:"done"|"partial"|"skipped"};
export type DeskAgenda={events:DeskEvent[];past:DeskEvent[];current:DeskEvent[];next:DeskEvent[];gap:{from:number;minutes:number}|null};

/** Splits one day into what is over, what is happening and what comes next. `minute` is null for any day but today. */
export function deskAgenda(planner:Planner|undefined,date:string,minute:number|null):DeskAgenda{
  const events=occurrencesInWindow(planner,date).map(o=>({...o,status:planner?.records?.find(r=>r.blockId===o.block.id&&r.date===o.date)?.status}));
  if(minute===null)return {events,past:[],current:[],next:events,gap:null};
  const past=events.filter(o=>o.until<=minute),current=events.filter(o=>o.from<=minute&&o.until>minute),next=events.filter(o=>o.from>minute);
  const busyUntil=Math.max(minute,...current.map(o=>o.until)),first=next[0];
  const gap=first&&first.from-busyUntil>=15?{from:busyUntil,minutes:first.from-busyUntil}:null;
  return {events,past,current,next,gap};
}

/** Confirmed activity per day of the week. Sleep is left out and overlapping activities count once. */
export function weekPractice(app:AppState,date:string,pet?:PetDocument|null){
  const monday=mondayOf(date);
  return Array.from({length:7},(_,i)=>{const day=addDate(monday,i);return {date:day,minutes:Math.round(partitionTime(actualTimeSpans(app,day,pet).filter(s=>s.category!=="sleep"),day).occupied)};});
}

/** Minutes slept for the night that ended on `date`, or null when it was not recorded. */
export function sleptMinutes(records:PetExecution[],date:string){
  const rows=records.filter(r=>!r.cancelled&&r.type==="sleep"&&(r.sources.some(s=>s.kind==="sleep"&&s.date===date)||(!r.sources.some(s=>s.kind==="sleep")&&localDate(new Date(r.end))===date)));
  return rows.length?Math.round(rows.reduce((n,r)=>n+executionMinutes(r),0)):null;
}
