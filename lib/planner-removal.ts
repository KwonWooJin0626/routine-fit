import { type Day,toMinutes } from "./model";
import { type Planner,type PlannerBlock,type PlannerTemplate } from "./planner-model";
import { addDate,durationOf,occursOn } from "./planner";
import type { BlockEditRequest } from "./planner-edit";

export type RemovalScope="date"|"future"|"all";
export type RemovalTarget={kind:"block"|"template";item:PlannerBlock|PlannerTemplate;date:string};
export type RemovalRequest={scope:RemovalScope;date:string;blockIds:string[];templateIds:string[];removeLibrary:boolean;/** Blocks already recorded on `date`: a future removal keeps that day. */recordedBlockIds?:string[]};
export type PlannerChange={remove?:RemovalRequest;edit?:BlockEditRequest;restorePlans?:Day[];/** Shown instead of the default saved message. */message?:string;/** Names a removal, so the saved notice offers to put it back. */removed?:string;/** Takes the removal back through the screen that keeps its own history. */onUndo?:()=>void};
export function removalCandidates(p:Planner,target:RemovalTarget){
  const group=target.item.groupId??target.item.id;
  const linked=(item:PlannerBlock|PlannerTemplate)=>item.groupId===group||item.id===group;
  return {linkedBlocks:p.blocks.filter(linked),linkedTemplates:p.templates.filter(linked),
    legacyBlocks:p.blocks.filter(b=>!linked(b)&&!b.groupId&&b.title===target.item.title&&b.category===target.item.category),
    legacyTemplates:p.templates.filter(t=>!linked(t)&&!t.groupId&&t.title===target.item.title&&t.category===target.item.category)};
}
export function upcomingDates(b:PlannerBlock,from:string,count=3){
  if(b.kind==="once")return b.date>=from?[b.date]:[];
  const dates:string[]=[],start=from>b.date?from:b.date;
  for(let n=0;n<(b.excludedDates.length+count+1)*7;n++){const date=addDate(start,n);if(b.until&&date>b.until)break;if(occursOn(b,date))dates.push(date);if(dates.length===count)break;}
  return dates;
}
const futureStart=(id:string,r:RemovalRequest)=>r.recordedBlockIds?.includes(id)?addDate(r.date,1):r.date;
/** The day this occurrence starts on; an overnight block may be opened from its second day. */
function occurrenceDate(b:PlannerBlock,date:string){
  if(occursOn(b,date))return date;
  const before=addDate(date,-1);
  if(toMinutes(b.start)+durationOf(b)>1440&&occursOn(b,before))return before;
  return upcomingDates(b,date,1)[0];
}
export type RemovalPlan={one:RemovalRequest;all?:RemovalRequest;onlyDate?:string};
/** `all` exists only when it would remove something besides the chosen block, so the scope is worth asking. */
export function removalPlan(p:Planner,target:RemovalTarget,today:string,recorded:(b:PlannerBlock,date:string)=>boolean=()=>false):RemovalPlan{
  const {linkedBlocks,linkedTemplates}=removalCandidates(p,target),templateIds=linkedTemplates.map(t=>t.id);
  const block=target.kind==="block"?p.blocks.find(b=>b.id===target.item.id):undefined,onlyDate=block&&occurrenceDate(block,target.date);
  const one:RemovalRequest=target.kind==="template"
    ?{scope:"date",date:today,blockIds:[],templateIds:[target.item.id],removeLibrary:true}
    :{scope:"date",date:onlyDate??target.date,blockIds:[target.item.id],templateIds,removeLibrary:false};
  const all:RemovalRequest={scope:"future",date:today,blockIds:linkedBlocks.map(b=>b.id),templateIds,removeLibrary:target.kind==="template",
    recordedBlockIds:linkedBlocks.filter(b=>recorded(b,today)).map(b=>b.id)};
  const others=linkedBlocks.some(b=>upcomingDates(b,futureStart(b.id,all),2).some(date=>b.id!==block?.id||date!==onlyDate));
  return {one,onlyDate,...(others?{all}:{})};
}
export function affectedBlock(b:PlannerBlock,r:RemovalRequest){return r.blockIds.includes(b.id)&&(r.scope==="all"||r.scope==="date"&&occursOn(b,r.date)||r.scope==="future"&&upcomingDates(b,futureStart(b.id,r),1).length>0);}
export function applyBlockRemoval(p:Planner,r:RemovalRequest):Planner{
  const blocks=p.blocks.flatMap(b=>{
    if(!affectedBlock(b,r))return [b];
    if(r.scope==="all"||b.kind==="once")return [];
    if(r.scope==="date")return [{...b,excludedDates:[...new Set([...b.excludedDates,r.date])]}];
    const until=addDate(futureStart(b.id,r),-1);return until<b.date?[]:[{...b,until:b.until&&b.until<until?b.until:until}];
  });
  return {...p,blocks,templates:r.removeLibrary?p.templates.filter(t=>!r.templateIds.includes(t.id)):p.templates};
}
function matchesOccurrence(id:string,r:RemovalRequest){
  for(const blockId of r.blockIds){const prefix=`plan-${blockId}-`;if(!id.startsWith(prefix))continue;const date=id.slice(prefix.length,prefix.length+10);if(!/^\d{4}-\d{2}-\d{2}$/.test(date))continue;if(r.scope==="all"||r.scope==="date"&&date===r.date||r.scope==="future"&&date>=futureStart(blockId,r))return true;}
  return false;
}
// Remove only linked schedule rows. Health routine progress is never deleted.
export function removeSavedBlockPlans(days:Day[],r:RemovalRequest):Day[]{return days.map(day=>({...day,timeline:day.timeline.filter(t=>!matchesOccurrence(t.id,r)),planningContext:day.planningContext?{...day.planningContext,importedIds:day.planningContext.importedIds.filter(id=>!matchesOccurrence(id,r))}:undefined}));}
export function restoreSavedBlockPlans(days:Day[],snapshots:Day[],wake="07:00"):Day[]{return days.map(day=>{const previous=snapshots.find(d=>d.date===day.date);if(!previous)return day;const absolute=(t:string)=>toMinutes(t)+(toMinutes(t)<toMinutes(wake)?1440:0);return {...day,timeline:[...previous.timeline.filter(t=>!t.routineId),...day.timeline.filter(t=>!!t.routineId)].sort((a,b)=>absolute(a.start)-absolute(b.start)),planningContext:previous.planningContext};});}
