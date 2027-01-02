import { toMinutes,toTime,type AppState } from "./model";
import { humanDocument } from "./activity-journal";
import { executionMinutes } from "./pet-execution";
import type { PetDocument } from "./pet-model";
import { addDate,durationOf,occurrencesInWindow } from "./planner";
import { todoExecutionTotals } from "./planner-actual";
import { plannerBlockSchema,plannerSchema,type Planner,type PlannerBlock,type PlannerTodo } from "./planner-model";
import { daysBetween,growthOf,activeGoals } from "./time-growth";

export const DEFAULT_FACTOR=1.2,DAILY_TASK_MINUTES=120,CAPACITY_SHARE=.6;
const MIN_SESSION=30,MAX_SESSION=90,REST=10;
export type PlanSession={date:string;start:string;end:string;minutes:number};
export type Backplan={done:number;scheduled:number;needed:number;finishBy:string;latestStart:string|null;capacity:number;load:number;status:"done"|"easy"|"tight"|"short";sessions:PlanSession[];unplaced:number;missed:number;/** Placed here and still counting: ahead, under way, or checked without a time. */placed:number;/** Time still without a place, apart from the cushion. */missing:number;replaceable:string[]};
export const planStatusLabel={done:"다 배치했어요",easy:"여유",tight:"빠듯",short:"부족"} as const;

/** How long work really takes compared with the plan. Needs five records; before that a cautious default. */
export function personalFactor(state:AppState,pet?:PetDocument|null){
  const ratios=humanDocument(state,pet).records.filter(r=>!r.cancelled&&r.status!=="partial"&&!["sleep","meal"].includes(r.type)).flatMap(r=>{const plan=r.plans?.find(p=>p.minutes>=5);return plan?[{end:r.end,value:executionMinutes(r)/plan.minutes}]:[];}).sort((a,b)=>a.end.localeCompare(b.end)).slice(-20).map(r=>r.value).sort((a,b)=>a-b);
  if(ratios.length<5)return {value:DEFAULT_FACTOR,samples:ratios.length,personal:false};
  const mid=ratios.length/2,median=ratios.length%2?ratios[Math.floor(mid)]:(ratios[mid-1]+ratios[mid])/2;
  return {value:Math.round(Math.max(.8,Math.min(2,median))*10)/10,samples:ratios.length,personal:true};
}
/** Finishing a little early leaves room for the unexpected. */
export const finishTarget=(due:string,today:string)=>{const left=daysBetween(today,due);return addDate(due,left>=14?-2:left>=4?-1:0);};

/** Awake time without events, meals or the gaps around events. */
export function freeSpans(state:AppState,planner:Planner|undefined,date:string,from=0,until=1440){
  const s=state.schedule,wake=toMinutes(s.wake),bed=toMinutes(s.bed)<=wake?1440:toMinutes(s.bed);
  const events=occurrencesInWindow(planner,date),busy=events.map(o=>({from:o.from-s.buffer,until:o.until+s.buffer}));
  if(!events.some(o=>o.block.category==="meal"))for(const meal of [s.breakfast,s.lunch,s.dinner])busy.push({from:toMinutes(meal),until:toMinutes(meal)+40});
  const outside=events.filter(o=>["study","work"].includes(o.block.category)&&o.block.kind==="fixed");
  if(outside.length&&!events.some(o=>o.block.category==="commute")){
    const first=Math.min(...outside.map(o=>o.from)),last=Math.max(...outside.map(o=>o.until));
    busy.push({from:first-s.commute,until:first},{from:last,until:last+s.commute});
  }
  let cursor=Math.max(wake+Math.min(s.preparation,60),from);const end=Math.min(bed,until),free:{from:number;until:number}[]=[];
  for(const b of busy.sort((a,b)=>a.from-b.from)){if(b.from>cursor)free.push({from:cursor,until:Math.min(b.from,end)});cursor=Math.max(cursor,b.until);}
  free.push({from:cursor,until:end});
  return free.map(x=>({from:Math.ceil(x.from/10)*10,until:Math.floor(x.until/10)*10})).filter(x=>x.until-x.from>=MIN_SESSION);
}
const peakWindow={morning:[360,720],afternoon:[720,1080],evening:[1080,1440]} as const;

/** Sessions this planner placed for the task that have neither started nor been recorded. */
function openSessions(planner:Planner|undefined,todoId:string,today:string,minute:number,timed:Set<string>){
  const all=(planner?.blocks??[]).filter(b=>b.todoId===todoId&&b.kind==="once"),record=(b:PlannerBlock)=>planner?.records?.find(r=>r.blockId===b.id),rows=all.filter(b=>!record(b));
  const later=(b:PlannerBlock)=>b.date>today||b.date===today&&toMinutes(b.start)>minute;
  return {mine:rows.filter(b=>b.planOrigin==="backplan"&&later(b)),other:rows.filter(b=>b.planOrigin!=="backplan"&&later(b)),missed:rows.filter(b=>b.planOrigin==="backplan"&&!later(b)&&(b.date<today||toMinutes(b.end)>toMinutes(b.start)&&toMinutes(b.end)<=minute)),
    // Under way now, or checked off without its time: no longer movable, but not missing either.
    settled:all.filter(b=>b.planOrigin==="backplan"&&!later(b)&&(record(b)?["done","partial"].includes(record(b)!.status)&&!timed.has(b.id):b.date===today&&(toMinutes(b.end)>minute||toMinutes(b.end)<=toMinutes(b.start))))};
}
/** Counts back from the due date. Nothing is saved here: the caller shows the result first. */
export function backplan(state:AppState,todo:PlannerTodo,today:string,minute:number,factor:number,pet?:PetDocument|null):Backplan|null{
  if(!todo.dueDate||!todo.estimate)return null;
  const planner=state.planner,records=humanDocument(state,pet).records,done=todoExecutionTotals(records,planner).get(todo.id)?.minutes??0;
  const open=openSessions(planner,todo.id,today,minute,new Set(records.filter(r=>!r.cancelled).flatMap(r=>r.sources.filter(s=>s.kind==="planner").map(s=>s.id)))),scheduled=open.other.reduce((n,b)=>n+durationOf(b),0);
  const needed=Math.ceil(Math.max(0,Math.max(0,todo.estimate-done)*factor-scheduled)/5)*5,finishBy=finishTarget(todo.dueDate,today);
  const placed=[...open.mine,...open.settled].reduce((n,b)=>n+durationOf(b),0),bare=Math.min(needed,Math.max(0,todo.estimate-done-scheduled));
  const mine=new Set(open.mine.map(b=>b.id)),without=planner?{...planner,blocks:planner.blocks.filter(b=>!mine.has(b.id))}:undefined;
  const days=Array.from({length:Math.max(0,Math.min(120,daysBetween(today,finishBy)+1))},(_,i)=>{
    const date=addDate(today,i),spans=freeSpans(state,without,date,date===today?minute+10:0,date===todo.dueDate&&todo.dueTime?toMinutes(todo.dueTime):1440);
    return {date,spans,capacity:Math.floor(Math.min(DAILY_TASK_MINUTES,spans.reduce((n,s)=>n+s.until-s.from,0)*CAPACITY_SHARE)/5)*5};
  });
  const capacity=days.reduce((n,d)=>n+d.capacity,0),load=needed?capacity?needed/capacity:Infinity:0;
  let back=needed,latestStart:string|null=null;for(const d of [...days].reverse()){if(back<=0)break;back-=d.capacity;if(back<=0)latestStart=d.date;}
  const [peakFrom,peakUntil]=peakWindow[state.schedule.peak],sessions:PlanSession[]=[];let left=needed;
  for(const d of days){
    let room=d.capacity;if(left<=0)break;
    const inPeak=(s:{from:number;until:number})=>Math.max(0,Math.min(s.until,peakUntil)-Math.max(s.from,peakFrom));
    for(const span of [...d.spans].sort((a,b)=>Number(inPeak(b)>=MIN_SESSION)-Number(inPeak(a)>=MIN_SESSION)||a.from-b.from)){
      let at=inPeak(span)>=MIN_SESSION?Math.max(span.from,peakFrom):span.from;
      while(left>0&&room>0){
        const limit=Math.min(MAX_SESSION,room,span.until-at);let size=Math.min(limit,left);
        // Never leave a crumb that is too short to sit down for.
        if(left-size>0&&left-size<MIN_SESSION&&size>=MIN_SESSION*2)size=left-MIN_SESSION;
        if(size<Math.min(MIN_SESSION,left))break;
        sessions.push({date:d.date,start:toTime(at),end:toTime(at+size),minutes:size});left-=size;room-=size;at+=size+REST;
      }
    }
  }
  return {done,scheduled,needed,finishBy,latestStart,capacity,load,status:!needed?"done":load<=.7?"easy":load<=1&&left<=0?"tight":"short",sessions:sessions.sort((a,b)=>a.date.localeCompare(b.date)||a.start.localeCompare(b.start)),unplaced:Math.max(0,left),missed:open.missed.length,placed,missing:placed<bare?needed-placed:0,replaceable:[...mine]};
}
/** Replaces only the sessions this feature placed earlier; everything else keeps its time. */
export function applyBackplan(planner:Planner,todo:PlannerTodo,plan:Backplan,id:()=>string):Planner{
  const replace=new Set(plan.replaceable),blocks=plan.sessions.map(s=>plannerBlockSchema.parse({id:id(),todoId:todo.id,goalId:todo.goalId,planOrigin:"backplan",title:todo.title,category:todo.category??"task",adjustability:"movable",kind:"once",date:s.date,weekdays:[],excludedDates:[],start:s.start,end:s.end,location:todo.location,task:"",mental:todo.mental??3,physical:todo.physical??1,mentalSource:todo.mental?"template":"default",physicalSource:todo.physical?"template":"default",shade:1}));
  const parsed=plannerSchema.safeParse({...planner,blocks:[...planner.blocks.filter(b=>!replace.has(b.id)),...blocks]});
  if(!parsed.success)throw new Error(planner.blocks.length+blocks.length>180?"계획표에 담을 수 있는 일정이 가득 찼어요. 지난 일정을 정리한 뒤 다시 해주세요.":parsed.error.issues[0].message);
  return parsed.data;
}
export const clearBackplan=(planner:Planner,plan:Backplan):Planner=>({...planner,blocks:planner.blocks.filter(b=>!plan.replaceable.includes(b.id))});

export type Deadline={kind:"todo"|"milestone";id:string;title:string;due:string;dueTime?:string;goalId?:string;goalTitle?:string;todo?:PlannerTodo;plan:Backplan|null;ready:boolean};
/** Everything with a date to meet, nearest first. */
export function deadlines(state:AppState,today:string,minute:number,pet?:PetDocument|null,limit=12):Deadline[]{
  const goals=activeGoals(growthOf(state),today),name=new Map(goals.map(g=>[g.id,g.title])),factor=personalFactor(state,pet).value;
  const rows:Deadline[]=[
    ...(state.planner?.todos??[]).filter(t=>t.status!=="done"&&t.dueDate).map(t=>({kind:"todo" as const,id:t.id,title:t.title,due:t.dueDate!,dueTime:t.dueTime,goalId:t.goalId,goalTitle:name.get(t.goalId??""),todo:t,plan:null,ready:false})),
    ...goals.flatMap(g=>g.milestones.filter(m=>!m.doneAt).map(m=>({kind:"milestone" as const,id:m.id,title:m.title,due:m.due,goalId:g.id,goalTitle:g.title,plan:null,ready:false}))),
  ];
  return rows.sort((a,b)=>a.due.localeCompare(b.due)||a.title.localeCompare(b.title)).slice(0,limit).map(r=>{const plan=r.todo&&r.due>=today?backplan(state,r.todo,today,minute,factor,pet):null;return {...r,plan,ready:!!plan&&(plan.status==="done"||plan.replaceable.length>0&&!plan.missing)};});
}
/** While a deadline does not fit, no new habit is suggested. */
export const deadlinePressure=(rows:Deadline[])=>rows.some(d=>d.plan?.status==="short"&&!d.ready);
