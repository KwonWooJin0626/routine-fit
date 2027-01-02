import { localDate,toMinutes,type AppState } from "./model";
import type { PetDocument } from "./pet-model";
import { addDate,occurrencesInWindow,weekday,weekdayNames } from "./planner";
import { partitionTime,plannedTimeSpans } from "./lifestyle-charts";
import { weeklyReviewSchema,type TimeGrowth,type WeeklyReview } from "./time-growth-model";
import { growthOf,practiceDays,goalsIn,quarterOf } from "./time-growth";
import { activeStacks,stackMinute } from "./habit-stack";

export const reviewDayLabel=(weekday:number)=>`${weekdayNames[weekday]}요일`;
/** The week to close: from the day after the last review through today, two weeks at most. */
export function reviewPeriod(tg:TimeGrowth,today:string,minute=1440){
  const back=(weekday(today)-tg.review.weekday+7)%7,due=addDate(today,back===0&&minute<toMinutes(tg.review.time)?-7:-back);
  const last=tg.reviews.filter(r=>r.until<=today).sort((a,b)=>a.until.localeCompare(b.until)).at(-1),floor=addDate(today,-13);
  const next=last?addDate(last.until,1):addDate(today,-6),from=next<floor?floor:next>today?today:next;
  return {from,until:today,due,pending:!last||last.until<due,reviewedToday:last?.until===today,last};
}
export function reviewSummary(state:AppState,from:string,until:string,today:string,pet?:PetDocument|null,minute=1440){
  const tg=growthOf(state),days=practiceDays(state,from,until,pet),dates=days.map(d=>d.date);
  const planned=dates.reduce((n,d)=>n+partitionTime(plannedTimeSpans(state,d),d).occupied,0);
  const goals=[...new Set([quarterOf(from),quarterOf(until)])].flatMap(q=>goalsIn(tg,q)).map(goal=>({goal,minutes:days.reduce((n,d)=>n+(d.goals[goal.id]??0),0)}));
  const open=dates.flatMap(date=>occurrencesInWindow(state.planner,date).filter(o=>o.date===date&&(date<today||o.until<=minute)&&!state.planner?.records?.some(r=>r.blockId===o.block.id&&r.date===date)).map(o=>({block:o.block,date})));
  const stacks=activeStacks(tg).flatMap(stack=>{const due=dates.filter(d=>d>=stack.createdAt&&stackMinute(state,stack,d)!==null);return due.length?[{stack,due:due.length,done:due.filter(d=>stack.done.includes(d)).length}]:[];});
  const doneTodos=(state.planner?.todos??[]).filter(t=>t.status==="done"&&t.completedAt&&dates.includes(localDate(new Date(t.completedAt)))).length;
  return {from,until,dates,days,planned,actual:days.reduce((n,d)=>n+d.minutes,0),recordedDays:days.filter(d=>d.minutes>0).length,doneTodos,goals,open,stacks,
    best:[...days].sort((a,b)=>b.minutes-a.minutes)[0]};
}
export type ReviewSummary=ReturnType<typeof reviewSummary>;
/** Closing the same day again replaces that review instead of adding another. */
export function closeWeek(tg:TimeGrowth,s:ReviewSummary,note:string,focus:string,now:Date,id:string):TimeGrowth{
  const same=tg.reviews.find(r=>r.until===s.until);
  const review:WeeklyReview=weeklyReviewSchema.parse({id:same?.id??id,from:same?.from??s.from,until:s.until,closedAt:now.toISOString(),note,focus,plannedMinutes:s.planned,actualMinutes:s.actual,doneTodos:s.doneTodos,goals:s.goals.map(g=>({id:g.goal.id,title:g.goal.title,minutes:g.minutes})).slice(0,10)});
  return {...tg,reviews:[...tg.reviews.filter(r=>r.id!==review.id),review].sort((a,b)=>a.until.localeCompare(b.until)).slice(-120)};
}
