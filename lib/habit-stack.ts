import { localDate,toMinutes,toTime,type AppState,type Checkin,type Routine } from "./model";
import { addDate,durationOf,occursOn } from "./planner";
import type { PlannerBlock } from "./planner-model";
import type { PetExecution } from "./pet-model";
import { getRoutineCatalog } from "./routine-catalog";
import { canonicalRoutineId,routineFamily } from "./routine-identity";
import { CHAIN_LIMIT,STACK_LIMIT,habitStackSchema,type HabitStack,type QuarterGoal,type TimeGrowth } from "./time-growth-model";
import { activeGoals,growthOf } from "./time-growth";
import type { RecommendationMemory } from "./recommendation-model";

export type Anchor=HabitStack["anchor"];
export const anchorNames={wake:"일어난 뒤",breakfast:"아침 먹은 뒤",lunch:"점심 먹은 뒤",dinner:"저녁 먹은 뒤"} as const;
export const activeStacks=(tg:TimeGrowth)=>tg.stacks.filter(s=>!s.endedAt);
export function anchorLabel(anchor:Anchor,state:AppState){
  if(anchor.kind==="block")return `${state.planner?.blocks.find(b=>b.id===anchor.id)?.title??anchor.title} 다음`;
  if(anchor.kind==="stack"){const s=growthOf(state).stacks.find(s=>s.id===anchor.id);return s?`${s.title} 다음`:"앞 습관 다음";}
  return anchorNames[anchor.kind];
}
const anchorKey=(a:Anchor)=>a.kind==="block"||a.kind==="stack"?`${a.kind}:${a.id}`:a.kind;
const blockDone=(state:AppState,records:PetExecution[],b:PlannerBlock,date:string)=>!!state.planner?.records?.some(r=>r.blockId===b.id&&r.date===date&&r.status!=="skipped")||records.some(r=>!r.cancelled&&r.sources.some(s=>s.kind==="planner"&&s.id===b.id&&s.date===date));

/** Things that already happen on their own, the steadiest first. */
export function anchorOptions(state:AppState,records:PetExecution[],today=localDate()){
  const past=Array.from({length:14},(_,i)=>addDate(today,-i-1));
  const blocks=(state.planner?.blocks??[]).filter(b=>b.kind==="fixed"&&(!b.until||b.until>=today)).map(b=>{
    const days=past.filter(d=>occursOn(b,d)),kept=days.filter(d=>blockDone(state,records,b,d)).length,steady=days.length>=6&&kept/days.length>=.8;
    return {anchor:{kind:"block" as const,id:b.id,title:b.title},label:`${b.title} 다음`,hint:steady?`지난 2주에 ${days.length}번 중 ${kept}번 했어요`:`매주 ${b.weekdays.length}번, ${b.end}에 끝나요`,steady,often:b.weekdays.length,kept};
  }).sort((a,b)=>Number(b.steady)-Number(a.steady)||b.often-a.often||b.kept-a.kept).slice(0,8);
  const daily=(["wake","breakfast","lunch","dinner"] as const).map(kind=>({anchor:{kind},label:anchorNames[kind],hint:`매일 ${state.schedule[kind]}쯤`,steady:false}));
  const tg=growthOf(state),chains=activeStacks(tg).filter(s=>chainLength(tg,s)<CHAIN_LIMIT&&!activeStacks(tg).some(x=>x.anchor.kind==="stack"&&x.anchor.id===s.id)&&stackStats(state,s,today).settled).map(s=>({anchor:{kind:"stack" as const,id:s.id},label:`${s.title} 다음`,hint:"자리 잡은 습관 뒤에 하나 더",steady:true}));
  return [...blocks.filter(b=>b.steady),...chains,...daily,...blocks.filter(b=>!b.steady)].map(o=>({...o,key:anchorKey(o.anchor)}));
}
export function chainLength(tg:TimeGrowth,stack:HabitStack){let n=1,at:HabitStack|undefined=stack;const seen=new Set<string>();while(at?.anchor.kind==="stack"&&!seen.has(at.id)){seen.add(at.id);const id:string=at.anchor.id;at=tg.stacks.find(s=>s.id===id);if(at)n++;}return n;}

/** Minute of the day when the habit's turn comes, or null on a day without its anchor. */
export function stackMinute(state:AppState,stack:HabitStack,date:string,depth=0):number|null{
  const a=stack.anchor;
  if(a.kind==="wake")return toMinutes(state.schedule.wake);
  if(a.kind==="block"){const b=state.planner?.blocks.find(b=>b.id===a.id);return b&&occursOn(b,date)?toMinutes(b.start)+durationOf(b):null;}
  if(a.kind==="stack"){const parent=growthOf(state).stacks.find(s=>s.id===a.id);if(!parent||depth>CHAIN_LIMIT)return null;const at=stackMinute(state,parent,date,depth+1);return at===null?null:at+parent.minutes;}
  return toMinutes(state.schedule[a.kind])+30;
}
export type StackRow={stack:HabitStack;label:string;at:string;done:boolean;ready:boolean};
/** Today's habits. `ready` means what comes before is finished, so this one is next. */
export function stackRows(state:AppState,date:string,minute:number|null,records:PetExecution[]):StackRow[]{
  const tg=growthOf(state);
  return activeStacks(tg).filter(s=>s.createdAt<=date).flatMap(stack=>{
    const at=stackMinute(state,stack,date);if(at===null)return [];
    const a=stack.anchor,done=stack.done.includes(date),block=a.kind==="block"?state.planner?.blocks.find(b=>b.id===a.id):undefined;
    const before=a.kind==="stack"?!!tg.stacks.find(s=>s.id===a.id)?.done.includes(date):block?blockDone(state,records,block,date):minute!==null&&minute>=at;
    return [{stack,label:anchorLabel(a,state),at:toTime(at%1440),minute:at,done,ready:!done&&before}];
  }).sort((a,b)=>Number(a.done)-Number(b.done)||Number(b.ready)-Number(a.ready)||a.minute-b.minute).map(({minute:_,...row})=>row);
}
/** Only days that had the anchor count; a day without it is never a miss. */
export function stackStats(state:AppState,stack:HabitStack,today=localDate()){
  const since=stack.changedAt??stack.createdAt,days:string[]=[];
  for(let i=0;i<120&&days.length<14;i++){const d=addDate(today,-i);if(d<since)break;if(d===today&&!stack.done.includes(d))continue;if(stackMinute(state,stack,d)!==null)days.push(d);}
  const count=(rows:string[])=>rows.filter(d=>stack.done.includes(d)).length,week=days.slice(0,7);
  return {days:days.length,done:count(days),settled:count(days)>=10,struggling:week.length>=7&&count(week)<3};
}
export function saveStack(tg:TimeGrowth,value:HabitStack):TimeGrowth{
  const parsed=habitStackSchema.safeParse(value);if(!parsed.success)throw new Error(parsed.error.issues[0].message);
  const stack=parsed.data,exists=tg.stacks.some(s=>s.id===stack.id);
  if(!exists&&activeStacks(tg).length>=STACK_LIMIT)throw new Error(`이어 하는 습관은 ${STACK_LIMIT}개까지 둘 수 있어요.`);
  if(chainLength(tg,stack)>CHAIN_LIMIT)throw new Error(`한 번에 이어 하는 습관은 ${CHAIN_LIMIT}개까지가 좋아요.`);
  const rows=exists?tg.stacks.map(s=>s.id===stack.id?stack:s):[...tg.stacks,stack];
  return {...tg,stacks:rows.length>40?[...rows.filter(s=>s.endedAt).slice(rows.length-40),...rows.filter(s=>!s.endedAt)]:rows};
}
export const toggleStack=(tg:TimeGrowth,id:string,date:string):TimeGrowth=>({...tg,stacks:tg.stacks.map(s=>s.id!==id?s:{...s,done:s.done.includes(date)?s.done.filter(d=>d!==date):[...s.done,date].sort().slice(-120)})});
/** Habits behind the removed one move up to its anchor. */
export function endStack(tg:TimeGrowth,id:string,date:string):TimeGrowth{
  const ended=tg.stacks.find(s=>s.id===id);if(!ended)return tg;
  return {...tg,stacks:tg.stacks.map(s=>s.id===id?{...s,endedAt:date}:s.anchor.kind==="stack"&&s.anchor.id===id?{...s,anchor:ended.anchor,changedAt:date}:s)};
}

const families:Record<QuarterGoal["category"],string[]>={study:["study"],work:["planning","organize"],task:["planning","study"],meal:["food"],growth:["reading","study","reflection"],exercise:["exercise"],social:["reflection"],rest:["rest"],commute:[]};
export const goalFamilies=(goals:Pick<QuarterGoal,"title"|"category">[])=>goals.flatMap(g=>families[g.category].map(family=>({title:g.title,family})));
/** What the quarter says about routines: families that serve a goal, and habits already in place. */
export function routineGoals(state:AppState,today=localDate()){return goalFamilies(activeGoals(growthOf(state),today));}
export function withoutStacked(memory:RecommendationMemory,state:AppState|null|undefined):RecommendationMemory{
  const ids=state?activeStacks(growthOf(state)).flatMap(s=>s.routineId?[canonicalRoutineId(s.routineId)]:[]):[];
  return ids.length?{...memory,excludedToday:[...new Set([...memory.excludedToday,...ids])]}:memory;
}
/** Short routines that serve the goal. Without a goal, the easiest everyday ones. */
export function stackSuggestions(state:AppState,checkin:Checkin,goal?:QuarterGoal):Routine[]{
  const used=new Set(activeStacks(growthOf(state)).map(s=>s.routineId)),wanted=goal?families[goal.category]:["rest","food","reading"];
  const rows=getRoutineCatalog(state.answers,checkin,state.inbody.at(-1)).filter(r=>!r.held&&!r.activity&&r.minutes>=1&&r.minutes<=10&&!used.has(r.id)&&wanted.includes(routineFamily(r)));
  return [...new Map(rows.sort((a,b)=>wanted.indexOf(routineFamily(a))-wanted.indexOf(routineFamily(b))||a.minutes-b.minutes).map(r=>[r.title,r])).values()].slice(0,6);
}
