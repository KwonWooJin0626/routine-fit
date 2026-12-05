import type { Planner,PlannerBlock } from "./planner-model";
import type { PetExecution } from "./pet-model";
import { executionSegments,executionMinutes } from "./pet-execution";
import { calendarSegments } from "./planner-overlap";
import { plannerTimeExecution } from "./planner-time-edit";
import { blockEffect } from "./pet-guidance";

export type ActualSegment={key:string;record:PetExecution;from:number;until:number;category:PlannerBlock["category"];lane:number;lanes:number};
const unique=(records:PetExecution[])=>[...new Map(records.map(r=>[r.id,r])).values()].filter(r=>!r.cancelled);
export function actualCategory(record:PetExecution,planner?:Planner):PlannerBlock["category"]{
 for(const s of record.sources){const category=s.kind==="todo"?planner?.todos?.find(t=>t.id===s.id)?.category:s.kind==="planner"?planner?.blocks.find(b=>b.id===s.id)?.category:undefined;if(category)return category;}
 if(record.growthKind==="task")return "task";
 return ({study:"study",work:"work",exercise:"exercise",growth:"growth",social:"social",sleep:"rest",rest:"rest",leisure:"growth",none:"growth",meal:"meal",commute:"commute"} as const)[record.type];
}
/** Read-only projection: rendering never creates plans, rewards or new facts. */
export function actualSegmentsForDate(records:PetExecution[],date:string,planner?:Planner):ActualSegment[]{
 const start=Date.parse(date+"T00:00:00+09:00"),end=start+86400000;
 const rows:ActualSegment[]=unique(records).flatMap(record=>{
  const segments=record.type==="meal"?(record.mealMinutes?[{start:Date.parse(record.end)-record.mealMinutes*60000,end:Date.parse(record.end)}]:[]):executionSegments(record);
  return segments.filter(s=>s.start<end&&s.end>start).map((s,i)=>({key:record.id+":"+date+":"+i,record,from:(Math.max(start,s.start)-start)/60000,until:(Math.min(end,s.end)-start)/60000,category:actualCategory(record,planner),lane:0,lanes:1}));
 }).sort((a,b)=>a.from-b.from||a.until-b.until||a.key.localeCompare(b.key));
 return arrangeActualSegments(rows);
}
function arrangeActualSegments(rows:ActualSegment[]){
 let group:ActualSegment[]=[],ends:number[]=[];
 const finish=()=>{for(const r of group)r.lanes=ends.length;group=[];ends=[];};
 for(const row of rows){if(group.length&&ends.every(end=>end<=row.from))finish();let lane=ends.findIndex(end=>end<=row.from);if(lane<0)lane=ends.length;ends[lane]=row.until;row.lane=lane;group.push(row);}finish();return rows;
}
/** An exact plan/actual match already has the plan's confirmed badge. Keep the fact,
 * but do not paint the same interval twice. Moved, partial and unlinked facts stay visible. */
export function separateActualSegmentsForDate(records:PetExecution[],date:string,planner:Planner){
 const plans=calendarSegments(planner,date);
 return arrangeActualSegments(actualSegmentsForDate(records,date,planner).filter(s=>!plans.some(p=>p.occurrences.length===1&&p.from===s.from&&p.until===s.until&&blockEffect(p.occurrences[0].block)===s.record.type&&plannerTimeExecution([s.record],p.occurrences[0].block,p.occurrences[0].date)?.id===s.record.id)));
}
export function todoExecutionTotals(records:PetExecution[],planner?:Planner){
 const result=new Map<string,{minutes:number;count:number}>();
 for(const record of unique(records)){
  const ids=new Set(record.sources.flatMap(s=>s.kind==="todo"?[s.id]:s.kind==="planner"?planner?.blocks.filter(b=>b.id===s.id&&b.todoId).map(b=>b.todoId!)??[]:[]));
  const minutes=record.type==="meal"?record.mealMinutes??0:executionMinutes(record);
  for(const id of ids){const old=result.get(id)??{minutes:0,count:0};result.set(id,{minutes:old.minutes+minutes,count:old.count+1});}
 }return result;
}
