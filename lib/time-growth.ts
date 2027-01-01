import { humanDocument } from "./activity-journal";
import type { AppState } from "./model";
import { executionSegments } from "./pet-execution";
import type { PetDocument,PetSource } from "./pet-model";
import { addDate,mondayOf } from "./planner";
import type { Planner } from "./planner-model";
import { ACTIVE_GOALS,emptyTimeGrowth,quarterGoalSchema,type QuarterGoal,type TimeGrowth } from "./time-growth-model";

export const growthOf=(state:Pick<AppState,"timeGrowth">)=>state.timeGrowth??emptyTimeGrowth();
export const daysBetween=(from:string,to:string)=>Math.round((Date.parse(`${to}T12:00Z`)-Date.parse(`${from}T12:00Z`))/86400000);
export const dday=(due:string,today:string)=>{const n=daysBetween(today,due);return n>0?`D-${n}`:n===0?"D-DAY":`D+${-n}`;};
export const quarterOf=(date:string)=>`${date.slice(0,4)}-Q${Math.ceil(Number(date.slice(5,7))/3)}`;
export function quarterRange(quarter:string){
  const year=Number(quarter.slice(0,4)),n=Number(quarter.at(-1)),month=(v:number)=>String(v).padStart(2,"0"),next=n===4?`${year+1}-01-01`:`${year}-${month(n*3+1)}-01`;
  return {start:`${year}-${month(n*3-2)}-01`,end:addDate(next,-1)};
}
export const moveQuarter=(quarter:string,step:1|-1)=>quarterOf(step===1?addDate(quarterRange(quarter).end,1):addDate(quarterRange(quarter).start,-1));
export const quarterLabel=(quarter:string)=>`${quarter.slice(0,4)}년 ${quarter.at(-1)}분기`;
export const goalsIn=(tg:TimeGrowth,quarter:string)=>tg.goals.filter(g=>g.quarter===quarter);
export const activeGoals=(tg:TimeGrowth,today:string)=>goalsIn(tg,quarterOf(today)).filter(g=>!g.closedAt);

export function saveGoal(tg:TimeGrowth,value:QuarterGoal):TimeGrowth{
  const parsed=quarterGoalSchema.safeParse(value);if(!parsed.success)throw new Error(parsed.error.issues[0].message);
  const goal=parsed.data,exists=tg.goals.some(g=>g.id===goal.id);
  if(!exists&&goalsIn(tg,goal.quarter).length>=ACTIVE_GOALS)throw new Error(`한 분기 목표는 ${ACTIVE_GOALS}개까지 둘 수 있어요.`);
  const {start,end}=quarterRange(goal.quarter);
  if(goal.milestones.some(m=>m.due<start||m.due>end))throw new Error(`마일스톤 날짜는 ${start}부터 ${end} 사이로 골라주세요.`);
  const sorted={...goal,milestones:[...goal.milestones].sort((a,b)=>a.due.localeCompare(b.due))};
  return {...tg,goals:exists?tg.goals.map(g=>g.id===goal.id?sorted:g):[...tg.goals,sorted]};
}
/** Records stay; only the goal and its links go away. */
export function removeGoal(tg:TimeGrowth,id:string):TimeGrowth{
  return {...tg,goals:tg.goals.filter(g=>g.id!==id),stacks:tg.stacks.map(s=>s.goalId===id?{...s,goalId:undefined}:s),links:Object.fromEntries(Object.entries(tg.links).filter(([,goal])=>goal!==id))};
}
export function unlinkGoal(p:Planner,id:string):Planner{
  const clear=<T extends {goalId?:string;milestoneId?:string}>(rows:T[])=>rows.map(r=>r.goalId===id?{...r,goalId:undefined,milestoneId:undefined}:r);
  return {...p,blocks:clear(p.blocks),...(p.todos?{todos:clear(p.todos)}:{})};
}
export function recordMetric(goal:QuarterGoal,date:string,value:number):QuarterGoal{
  if(!goal.metric)throw new Error("먼저 잴 수치를 정해주세요.");
  return {...goal,metric:{...goal.metric,values:[...goal.metric.values.filter(v=>v.date!==date),{date,value}].sort((a,b)=>a.date.localeCompare(b.date)).slice(-60)}};
}

function planGoals(p:Planner|undefined){
  const rows=new Map<string,string|undefined>(),todos=new Map((p?.todos??[]).map(t=>[t.id,t.goalId]));
  for(const [id,goal] of todos)rows.set(`todo:${id}`,goal);
  for(const b of p?.blocks??[])rows.set(`planner:${b.id}`,b.goalId??(b.todoId?todos.get(b.todoId):undefined));
  return rows;
}
/** Remembers which goal each plan item belongs to, including items deleted later. */
export function syncGoalLinks(tg:TimeGrowth,planner?:Planner):TimeGrowth{
  const links={...tg.links},goals=new Set(tg.goals.map(g=>g.id));let changed=false;
  for(const [key,goal] of planGoals(planner)){
    if(goal&&goals.has(goal)){if(links[key]!==goal){links[key]=goal;changed=true;}}else if(links[key]){delete links[key];changed=true;}
  }
  return changed?{...tg,links:Object.fromEntries(Object.entries(links).slice(-3000))}:tg;
}
export const stackSourceId=(id:string,date:string)=>`stack:${id}:${date}`;
/** One record counts for one goal: the first linked source wins. */
export function goalResolver(state:AppState){
  const tg=growthOf(state),plans=planGoals(state.planner),known=new Set(tg.goals.map(g=>g.id));
  return (sources:PetSource[])=>{
    for(const s of sources){
      const key=`${s.kind}:${s.id}`,stack=s.kind==="manual"&&s.id.startsWith("stack:")?tg.stacks.find(x=>x.id===s.id.split(":")[1]):undefined;
      const goal=stack?stack.goalId:plans.has(key)?plans.get(key):tg.links[key];
      if(goal&&known.has(goal))return goal;
    }
  };
}
type Span={from:number;until:number};
const union=(spans:Span[])=>{let minutes=0,last=-Infinity;for(const s of [...spans].sort((a,b)=>a.from-b.from)){const from=Math.max(s.from,last);if(s.until>from)minutes+=s.until-from;last=Math.max(last,s.until);}return minutes;};
/** Confirmed time per Korean calendar day. Sleep is left out and overlapping activities count once. */
export function practiceDays(state:AppState,from:string,until:string,pet?:PetDocument|null){
  const resolve=goalResolver(state),start=Date.parse(`${from}T00:00:00+09:00`),count=daysBetween(from,until)+1;
  const days=Array.from({length:count},()=>({all:[] as Span[],goals:new Map<string,Span[]>(),loose:[] as Span[]}));
  for(const r of humanDocument(state,pet).records){
    if(r.cancelled||r.type==="sleep"||Date.parse(r.end)<=start)continue;
    const goal=resolve(r.sources);
    for(const s of executionSegments(r)){
      let a=(s.start-start)/60000;const b=Math.min((s.end-start)/60000,count*1440);a=Math.max(0,a);
      for(let d=Math.floor(a/1440);d<count&&d*1440<b;d++){
        const span={from:Math.max(a,d*1440),until:Math.min(b,(d+1)*1440)};if(span.until<=span.from)continue;
        const day=days[d];day.all.push(span);if(goal)day.goals.set(goal,[...(day.goals.get(goal)??[]),span]);else day.loose.push(span);
      }
    }
  }
  return days.map((d,i)=>{const minutes=union(d.all),linked=union([...d.goals.values()].flat());return {date:addDate(from,i),minutes,goals:Object.fromEntries([...d.goals].map(([id,s])=>[id,union(s)])) as Record<string,number>,other:minutes-linked};});
}
export type PracticeDay=ReturnType<typeof practiceDays>[number];
const sum=(days:PracticeDay[],id?:string)=>days.reduce((n,d)=>n+(id?d.goals[id]??0:d.minutes),0);
export const metricProgress=(m:{start:number;target:number},value:number)=>Math.max(0,Math.min(1,(value-m.start)/(m.target-m.start)));

export function quarterView(state:AppState,quarter:string,today:string,pet?:PetDocument|null){
  const {start,end}=quarterRange(quarter),until=end<today?end:today,started=start<=today,days=started?practiceDays(state,start,until,pet):[];
  const weeks:{start:string;end:string;minutes:number;goals:Record<string,number>;other:number}[]=[];
  for(const d of days){
    const monday=mondayOf(d.date);let week=weeks.at(-1);if(!week||mondayOf(week.start)!==monday){week={start:d.date,end:d.date,minutes:0,goals:{},other:0};weeks.push(week);}
    week.end=d.date;week.minutes+=d.minutes;week.other+=d.other;for(const [id,n] of Object.entries(d.goals))week.goals[id]=(week.goals[id]??0)+n;
  }
  const recorded=(rows:PracticeDay[])=>rows.filter(d=>d.minutes>0).length,early=days.slice(0,28),late=days.slice(-28);
  // Two separate four-week windows, each with enough recorded days, or no comparison at all.
  const comparable=days.length>=56&&recorded(early)>=7&&recorded(late)>=7;
  const goals=goalsIn(growthOf(state),quarter).map(goal=>{
    const minutes=sum(days,goal.id),m=goal.metric,latest=m?(m.values.at(-1)?.value??m.start):undefined;
    const open=goal.milestones.filter(x=>!x.doneAt);
    return {goal,minutes,milestonesDone:goal.milestones.length-open.length,next:open[0],
      metric:m&&latest!==undefined?{...m,latest,progress:metricProgress(m,latest),measured:m.values.length>0}:undefined,
      week:sum(days.slice(-(daysBetween(mondayOf(until),until)+1)),goal.id),
      compare:comparable?{early:sum(early,goal.id)/4,late:sum(late,goal.id)/4}:undefined};
  });
  return {quarter,start,end,until,started,finished:end<today,elapsed:days.length,totalDays:daysBetween(start,end)+1,minutes:sum(days),recordedDays:recorded(days),
    other:days.reduce((n,d)=>n+d.other,0),weeks,goals,compare:comparable?{early:sum(early)/4,late:sum(late)/4}:undefined,
    milestones:goals.reduce((n,g)=>n+g.goal.milestones.length,0),milestonesDone:goals.reduce((n,g)=>n+g.milestonesDone,0)};
}
export type QuarterView=ReturnType<typeof quarterView>;

/** Saves the quarter's result and carries the chosen goals, with unfinished milestones, into the next one. */
export function closeQuarter(state:AppState,view:QuarterView,carry:string[],now:Date,id:()=>string):TimeGrowth{
  const tg=growthOf(state),at=now.toISOString(),next=moveQuarter(view.quarter,1),range=quarterRange(next);
  const room=ACTIVE_GOALS-goalsIn(tg,next).length,picked=view.goals.filter(g=>carry.includes(g.goal.id));
  if(picked.length>room)throw new Error(`다음 분기에는 목표를 ${Math.max(0,room)}개 더 둘 수 있어요.`);
  const result={quarter:view.quarter,closedAt:at,totalMinutes:view.minutes,recordedDays:view.recordedDays,goals:view.goals.map(g=>({id:g.goal.id,title:g.goal.title,minutes:g.minutes,milestones:g.goal.milestones.length,milestonesDone:g.milestonesDone,
    ...(g.metric?{metric:{label:g.metric.label,unit:g.metric.unit,start:g.metric.start,target:g.metric.target,latest:g.metric.latest}}:{})}))};
  const carried=picked.map(({goal,metric}):QuarterGoal=>({id:id(),quarter:next,title:goal.title,category:goal.category,weeklyMinutes:goal.weeklyMinutes,createdAt:at,
    ...(metric&&metric.latest!==metric.target?{metric:{label:metric.label,unit:metric.unit,start:metric.latest,target:metric.target,values:[]}}:{}),
    milestones:goal.milestones.filter(m=>!m.doneAt).map(m=>({id:id(),title:m.title,due:m.due>=range.start&&m.due<=range.end?m.due:range.end}))}));
  const moved=new Map(picked.map((p,i)=>[p.goal.id,carried[i].id]));
  return {...tg,goals:[...tg.goals.map(g=>g.quarter===view.quarter?{...g,closedAt:at}:g),...carried].slice(-60),
    stacks:tg.stacks.map(s=>s.goalId&&moved.has(s.goalId)&&!s.endedAt?{...s,goalId:moved.get(s.goalId)}:s),
    results:[...tg.results.filter(r=>r.quarter!==view.quarter),result].slice(-40)};
}
