"use client";
import { Link2 } from "lucide-react";
import type { AppState } from "@/lib/model";
import { dday } from "@/lib/time-growth";
import { timeLabel } from "@/lib/lifestyle-charts";
import { planStatusLabel,type Deadline } from "@/lib/backplan";
import type { StackRow } from "@/lib/habit-stack";
import { reviewPeriod } from "@/lib/weekly-review";
import { useTimeGrowth } from "./time-growth-context";

export function deadlineNote(d:Deadline){
  const p=d.plan;if(d.kind==="milestone")return d.goalTitle??"마일스톤";
  if(p?.missed&&p.status!=="done")return `놓친 시간 ${p.missed}번, 다시 나눠 볼까요`;
  if(!p)return d.todo?.estimate?"기한이 지났어요":"걸릴 시간을 적으면 나눠 드려요";
  if(p.status==="done")return "필요한 시간을 모두 넣었어요";
  if(p.placed&&p.missing)return `${timeLabel(p.placed)} 담음, ${timeLabel(p.missing)} 부족`;
  return d.ready?"계획에 나눠 담았어요":`${planStatusLabel[p.status]}, ${p.latestStart?`늦어도 ${Number(p.latestStart.slice(5,7))}월 ${Number(p.latestStart.slice(8))}일 시작`:"시간이 모자라요"}`;
}
export function DeadlineList({rows,limit}:{rows:Deadline[];limit?:number}){
  const tools=useTimeGrowth();if(!tools)return null;
  const shown=limit?rows.slice(0,limit):rows;
  return <ul className="tg-deadlines">{shown.map(d=><li key={`${d.kind}:${d.id}`}><button type="button" onClick={()=>d.kind==="todo"?tools.open({kind:"backplan",todoId:d.id}):tools.open({kind:"goal",id:d.goalId})}>
    <b className={d.due<=tools.today||d.plan?.status==="short"&&!d.ready?"is-urgent":undefined}>{dday(d.due,tools.today)}</b><span><strong>{d.title}</strong><small>{deadlineNote(d)}</small></span></button></li>)}</ul>;
}
export function StackList({rows,busy,canCheck,onToggle,onTime}:{rows:StackRow[];busy:boolean;canCheck:boolean;onToggle:(id:string)=>void;onTime:(row:StackRow)=>void}){
  return <div className="tg-stacks" role="group" aria-label="이어 하는 습관">{rows.map(r=><div key={r.stack.id} className={`tg-stack ${r.done?"is-done":""} ${r.ready?"is-next":""}`} data-row>
    <input type="checkbox" aria-label={`${r.stack.title} 완료`} checked={r.done} disabled={busy||!canCheck} onChange={()=>onToggle(r.stack.id)}/>
    <span><strong>{r.stack.title}</strong><small><Link2 size={12} aria-hidden="true"/>{r.ready?"지금 이어서, ":""}{r.label}</small></span>
    {r.done&&canCheck?<button type="button" className="desk-link" disabled={busy} onClick={()=>onTime(r)}>시간 적기</button>:<small>{r.stack.minutes}분</small>}</div>)}</div>;
}
/** Waits quietly until the next review day. It never reports a missed review. */
export function ReviewCard({state,minute,compact=false}:{state:AppState;minute:number;compact?:boolean}){
  const tools=useTimeGrowth();if(!tools)return null;
  const p=reviewPeriod(tools.growth,tools.today,minute),used=!!state.planner?.blocks.length||!!state.activityJournal?.records.length;
  if(!p.pending||!used)return null;
  if(compact)return <button type="button" className="desk-link tg-review-card" onClick={()=>tools.open({kind:"review"})}>한 주 마무리</button>;
  return <button type="button" className="desk-suggestion tg-review-card" onClick={()=>tools.open({kind:"review"})}><span>이번 주를 가볍게 마무리해 볼까요?</span><b>5분 리뷰</b></button>;
}
