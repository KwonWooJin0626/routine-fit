import { toMinutes, toTime } from "./model";
import { addDate, durationOf, occursOn, plannerConflicts, validatePlannerErrors } from "./planner";
import { plannerDateSchema, plannerSchema, type Planner, type PlannerBlock } from "./planner-model";
import type { PetExecution } from "./pet-model";

export type TimeEditScope = "date" | "future" | "all";
export type TimeEdit = { blockId:string; date:string; targetDate:string; start:string; end:string };
export type TimeDragKind = "move" | "start" | "end";
export const TIME_EDIT_STEP = 15;

/** Move by a snapped delta, preserving unusual start minutes and exact duration. */
export function dragTimes(start:number,end:number,delta:number,kind:TimeDragKind){
  const step=Math.round(delta/TIME_EDIT_STEP)*TIME_EDIT_STEP;
  if(kind==="move"){
    const shift=Math.max(-start,Math.min(1440-end,step));
    return {start:start+shift,end:end+shift};
  }
  return kind==="start"?{start:Math.max(0,Math.min(end-15,start+step)),end}
    :{start,end:Math.min(1440,Math.max(start+15,end+step))};
}

export function timeEditChanged(b:PlannerBlock,e:TimeEdit){return e.date!==e.targetDate||b.start!==e.start||b.end!==e.end;}

function recordSources(b:PlannerBlock,date:string){
  return [{blockId:b.id,date},...(b.recordOrigin?[{blockId:b.recordOrigin.blockId,date:addDate(date,b.recordOrigin.dayOffset)}]:[])];
}
export function plannerTimeRecord(p:Planner,b:PlannerBlock,date:string){
  for(const src of recordSources(b,date)){const record=p.records?.find(r=>r.blockId===src.blockId&&r.date===src.date);if(record)return record;}
}
export function plannerTimeExecution(records:PetExecution[],b:PlannerBlock,date:string){
  for(const src of recordSources(b,date)){const record=records.find(r=>!r.cancelled&&r.sources.some(s=>s.kind==="planner"&&s.id===src.blockId&&s.date===src.date));if(record)return record;}
}

/** Only plan rows change. Execution records, todos and library templates remain intact. */
export function applyTimeEdit(p:Planner,e:TimeEdit,scope:TimeEditScope,newId:()=>string):Planner{
  plannerDateSchema.parse(e.date);plannerDateSchema.parse(e.targetDate);
  const b=p.blocks.find(b=>b.id===e.blockId);
  if(!b||!occursOn(b,e.date))throw new Error("일정이 변경됐어요. 계획표를 다시 확인해주세요.");
  if(durationOf(b)+toMinutes(b.start)>1440)throw new Error("자정을 넘는 일정은 세부 설정에서 시간을 변경해주세요.");
  const start=toMinutes(e.start),end=e.end==="00:00"?1440:toMinutes(e.end);
  if(!Number.isFinite(start)||!Number.isFinite(end)||end<=start||end-start>=1440)throw new Error("종료 시간은 시작 시간 이후로 선택해주세요.");
  const days=Math.round((Date.parse(e.targetDate+"T12:00Z")-Date.parse(e.date+"T12:00Z"))/86400000);
  const moving=end-start===durationOf(b);
  const shift=(s:string|undefined)=>s?toTime(toMinutes(s)+(moving?start-toMinutes(b.start):0)):undefined;
  const currentRecord=p.records?.some(r=>r.blockId===b.id&&r.date===e.date);
  const origin=currentRecord?{blockId:b.id,dayOffset:0}:b.recordOrigin??{blockId:b.id,dayOffset:0};
  const changed={...b,start:e.start,end:e.end,breakStart:shift(b.breakStart),breakEnd:shift(b.breakEnd),
    recordOrigin:{blockId:origin.blockId,dayOffset:origin.dayOffset-days}};
  // Resizing preserves break offsets; reject a cut through the break instead of deleting it.
  if(b.breakStart&&b.breakEnd){
    const pause=toMinutes(changed.breakStart!),pauseEnd=toMinutes(changed.breakEnd!);
    if(pause<=start||pauseEnd>=end)throw new Error("등록된 쉬는 시간이 잘려요. 세부 설정에서 쉬는 시간을 먼저 조정해주세요.");
  }
  let blocks:PlannerBlock[];
  if(b.kind==="once")blocks=p.blocks.map(x=>x.id===b.id?{...changed,date:e.targetDate}:x);
  else if(scope==="date"){
    blocks=p.blocks.map(x=>x.id===b.id?{...x,excludedDates:[...new Set([...x.excludedDates,e.date])]}:x);
    blocks.push({...changed,id:newId(),groupId:b.groupId??b.id,kind:"once",date:e.targetDate,weekdays:[],until:undefined,excludedDates:[]});
  }else{
    const recurrence={...changed,weekdays:b.weekdays.map(d=>(d+days%7+7)%7),
      date:addDate(scope==="future"?e.date:b.date,days),until:b.until?addDate(b.until,days):undefined,
      excludedDates:b.excludedDates.filter(d=>scope==="all"||d>=e.date).map(d=>addDate(d,days))};
    if(scope==="all")blocks=p.blocks.map(x=>x.id===b.id?recurrence:x);
    else{
      blocks=p.blocks.flatMap(x=>x.id!==b.id?[x]:b.date<e.date?[{...b,until:addDate(e.date,-1)}]:[]);
      blocks.push({...recurrence,id:newId(),groupId:b.groupId??b.id});
    }
  }
  const parsed=plannerSchema.safeParse({...p,blocks});
  if(!parsed.success)throw new Error(parsed.error.issues[0].message);
  const errors=validatePlannerErrors(parsed.data);if(errors.length)throw new Error(errors.join("\n"));
  return parsed.data;
}

export function timeEditConflicts(p:Planner,e:TimeEdit,scope:TimeEditScope){
  const next=applyTimeEdit(p,e,scope,()=>"time-edit-preview");
  const ids=new Set(next.blocks.filter(x=>x.id===e.blockId||!p.blocks.some(b=>b.id===x.id)).map(x=>x.id));
  const dates=scope==="date"?[e.targetDate]:Array.from({length:7},(_,i)=>addDate(e.targetDate,i));
  return [...new Set(dates.flatMap(d=>plannerConflicts(next,d,ids)))];
}
