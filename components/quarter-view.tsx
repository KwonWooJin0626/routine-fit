"use client";
import { ChevronLeft,ChevronRight,Flag,Plus } from "lucide-react";
import type { AppState } from "@/lib/model";
import type { PetDocument } from "@/lib/pet-model";
import { timeLabel } from "@/lib/lifestyle-charts";
import { dday,daysBetween,growthOf,moveQuarter,quarterLabel,quarterOf,quarterRange,quarterView,type QuarterView as View } from "@/lib/time-growth";
import { ACTIVE_GOALS } from "@/lib/time-growth-model";
import type { PlannerTodo } from "@/lib/planner-model";
import { useTimeGrowth } from "./time-growth-context";

/** Colour follows the goal's place in the quarter, and every bar also carries its name. */
export const goalColors=["#257de0","#f47230","#00b894"],otherColor="#c3cad4";
const hours=(minutes:number)=>minutes<60?`${Math.round(minutes)}분`:`${Math.round(minutes/6)/10}시간`;
const day=(date:string)=>`${Number(date.slice(5,7))}월 ${Number(date.slice(8))}일`;
const number=(n:number)=>Math.round(n*100)/100;
export function changeText(c:{early:number;late:number}){const diff=c.late-c.early;return Math.abs(diff)<10?"비슷한 속도":`주 ${hours(Math.abs(diff))} ${diff>0?"늘었어요":"줄었어요"}`;}

export function QuarterPanel({state,quarter,onQuarter,pet,pending}:{state:AppState;quarter:string;onQuarter:(quarter:string)=>void;pet?:PetDocument|null;pending:boolean}){
  const tools=useTimeGrowth();if(!tools)return null;
  const {today,open}=tools,v=quarterView(state,quarter,today,pet),color=(id:string)=>goalColors[v.goals.findIndex(g=>g.goal.id===id)]??otherColor;
  const measured=v.goals.filter(g=>g.metric?.measured),max=Math.max(60,...v.weeks.map(w=>w.minutes)),editable=!v.finished||!v.goals.every(g=>g.goal.closedAt);
  const saved=growthOf(state).results.find(r=>r.quarter===quarter),nextWeeks=Math.max(0,Math.ceil(v.totalDays/7)+1-v.weeks.length);
  return <div className="quarter-view">
    <div className="gw-controls qv-controls"><div className="gw-date"><button type="button" className="icon-button" aria-label="이전 분기" onClick={()=>onQuarter(moveQuarter(quarter,-1))}><ChevronLeft size={17}/></button><strong>{quarterLabel(quarter)}</strong><button type="button" className="icon-button" aria-label="다음 분기" onClick={()=>onQuarter(moveQuarter(quarter,1))}><ChevronRight size={17}/></button></div>
      <p className="gw-period">{day(v.start)}부터 {day(v.end)}까지{v.started&&!v.finished?`, ${v.elapsed}일째`:""}</p>
      {quarter!==quarterOf(today)&&<button type="button" className="text-link" onClick={()=>onQuarter(quarterOf(today))}>이번 분기로</button>}</div>
    <div className="qv-scroll">
      <div className="qv-tiles" aria-label="분기 핵심 수치">
        <div><span>쌓은 시간</span><strong>{pending?"…":hours(v.minutes)}</strong><small>{v.recordedDays}일 기록, 수면은 빼고 셌어요</small></div>
        <div><span>이룬 것</span><strong>{v.milestones?<>{v.milestonesDone}<i>/{v.milestones}</i></>:"0"}</strong><small>{v.milestones?"마일스톤":"마일스톤을 정하면 세어 드려요"}</small></div>
        <div><span>발전</span><strong>{v.compare?changeText(v.compare):measured[0]?.metric?`${number(measured[0].metric.start)}→${number(measured[0].metric.latest)}${measured[0].metric.unit}`:"기록 쌓는 중"}</strong><small>{v.compare?"처음 4주와 최근 4주 비교":measured[0]?.metric?`${measured[0].goal.title} ${measured[0].metric.label}`:"8주가 지나면 처음과 견줘 드려요"}</small></div>
      </div>
      <div className="qv-body">
        <section className="qv-goals" aria-label="분기 목표"><header><h2>분기 목표</h2>{editable&&v.goals.length<ACTIVE_GOALS&&v.goals.length>0&&!v.finished&&<button type="button" className="text-link" onClick={()=>open({kind:"goal",quarter})}><Plus size={14}/>목표 추가</button>}</header>
          {!v.goals.length?<div className="qv-empty"><h3>{v.finished?"이 분기에는 목표가 없었어요":"이번 석 달에 키우고 싶은 것 하나"}</h3><p>목표를 정하면 할 일과 일정을 연결할 수 있고, 들인 시간이 여기에 쌓여요.</p>{!v.finished&&<button type="button" className="button primary" onClick={()=>open({kind:"goal",quarter})}>첫 목표 정하기</button>}</div>
          :v.goals.map(g=><article key={g.goal.id} className="qv-goal"><header><i style={{background:color(g.goal.id)}}/><button type="button" className="qv-goal-title" onClick={()=>open({kind:"goal",id:g.goal.id})}>{g.goal.title}</button><strong>{pending?"…":hours(g.minutes)}</strong></header>
            {g.goal.weeklyMinutes&&<Meter label={v.finished?"마지막 주":"이번 주"} value={g.week/g.goal.weeklyMinutes} text={`${hours(g.week)} / ${hours(g.goal.weeklyMinutes)}`} color={color(g.goal.id)}/>}
            {g.goal.milestones.length>0&&<Meter label="마일스톤" value={g.milestonesDone/g.goal.milestones.length} text={`${g.milestonesDone} / ${g.goal.milestones.length}`} color={color(g.goal.id)}/>}
            {g.metric&&<Meter label={g.metric.label} value={g.metric.progress} text={`${number(g.metric.latest)} / ${number(g.metric.target)}${g.metric.unit}`} color={color(g.goal.id)} note={`시작 ${number(g.metric.start)}`}/>}
            <footer><small>{g.next?`다음은 ${g.next.title}, ${dday(g.next.due,today)}`:g.compare?`처음 4주보다 ${changeText(g.compare)}`:g.goal.milestones.length?"마일스톤을 모두 이뤘어요":"마일스톤을 더하면 다음 한 걸음이 보여요"}</small>{g.metric&&!v.finished&&<button type="button" className="text-link" onClick={()=>open({kind:"metric",id:g.goal.id})}>수치 적기</button>}</footer></article>)}
          {v.goals.length>0&&v.other>0&&<p className="qv-other"><i style={{background:otherColor}}/>목표 밖 시간 {hours(v.other)}</p>}
        </section>
        <section className="qv-flow" aria-label="주마다 쌓은 시간"><header><h2>주마다 쌓은 시간</h2><span>가장 많은 주 {hours(Math.max(0,...v.weeks.map(w=>w.minutes)))}</span></header>
          {v.goals.length>1&&<p className="dc-legend">{v.goals.map(g=><span key={g.goal.id}><i style={{background:color(g.goal.id)}}/>{g.goal.title}</span>)}<span><i style={{background:otherColor}}/>목표 밖</span></p>}
          <div className="qv-weeks" role="list">{v.weeks.map(w=>{const parts=[...v.goals.flatMap(g=>w.goals[g.goal.id]?[{key:g.goal.id,name:g.goal.title,minutes:w.goals[g.goal.id],color:color(g.goal.id)}]:[]),...(w.other?[{key:"other",name:"목표 밖",minutes:w.other,color:otherColor}]:[])],text=`${day(w.start)}부터 ${day(w.end)}까지 ${timeLabel(w.minutes)}${parts.map(p=>`, ${p.name} ${timeLabel(p.minutes)}`).join("")}`;
            return <div key={w.start} role="listitem" tabIndex={0} aria-label={text} className={w.end>=today?"is-now":undefined}><span className="qv-tip" aria-hidden="true"><b>{hours(w.minutes)}</b>{parts.map(p=><em key={p.key}>{p.name} {hours(p.minutes)}</em>)}</span><span className="qv-bar">{parts.map(p=><i key={p.key} style={{height:`${p.minutes/max*100}%`,background:p.color}}/>)}</span><small>{Number(w.start.slice(5,7))}/{Number(w.start.slice(8))}</small></div>;})}{Array.from({length:nextWeeks},(_,i)=><div key={`n${i}`} className="is-later" aria-hidden="true"><span className="qv-bar"/><small/></div>)}</div>
          <Road view={v} today={today} color={color} todos={state.planner?.todos??[]}/>
          {v.goals.length>0&&!saved&&daysBetween(today,v.end)<=7&&v.started&&<button type="button" className="desk-suggestion" onClick={()=>open({kind:"close",quarter})}><span>{v.finished?"지난 분기를 마감하고 남은 목표를 이어 가요":`분기가 ${daysBetween(today,v.end)}일 남았어요`}</span><b>분기 마감</b></button>}
          {saved&&<p className="qv-saved">이 분기는 마감했어요. 총 {hours(saved.totalMinutes)}, 마일스톤 {saved.goals.reduce((n,g)=>n+g.milestonesDone,0)}개를 이뤘어요.</p>}
        </section>
      </div>
      {growthOf(state).results.length>1&&<section className="qv-past" aria-label="지난 분기"><h2>지난 분기와 나란히</h2><table><thead><tr><th>분기</th><th>쌓은 시간</th><th>마일스톤</th></tr></thead><tbody>{[...growthOf(state).results].sort((a,b)=>b.quarter.localeCompare(a.quarter)).slice(0,6).map(r=><tr key={r.quarter}><td>{quarterLabel(r.quarter)}</td><td>{hours(r.totalMinutes)}</td><td>{r.goals.reduce((n,g)=>n+g.milestonesDone,0)}/{r.goals.reduce((n,g)=>n+g.milestones,0)}</td></tr>)}</tbody></table></section>}
    </div>
  </div>;
}
function Meter({label,value,text,color,note}:{label:string;value:number;text:string;color:string;note?:string}){
  return <div className="qv-meter"><span>{label}{note&&<small> {note}</small>}</span><div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(Math.min(1,value)*100)} aria-valuetext={text}><i style={{width:`${Math.min(1,value)*100}%`,background:color}}/></div><b>{text}</b></div>;
}
/** The quarter as one road: today's place and every milestone on it. */
function Road({view,today,color,todos}:{todos:PlannerTodo[];view:View;today:string;color:(id:string)=>string}){
  const marks=view.goals.flatMap(g=>g.goal.milestones.map(m=>({...m,goal:g.goal.id}))).sort((a,b)=>a.due.localeCompare(b.due));if(!marks.length)return null;
  const {start}=quarterRange(view.quarter),at=(date:string)=>Math.max(0,Math.min(100,daysBetween(start,date)/(view.totalDays-1)*100));
  return <div className="qv-road"><h3><Flag size={14}/>마일스톤</h3><div className="qv-track" aria-hidden="true">{view.started&&<i className="qv-past-track" style={{width:`${at(view.until)}%`}}/>}{marks.map(m=><span key={m.id} className={m.doneAt?"is-done":""} style={{left:`${at(m.due)}%`,borderColor:color(m.goal),...(m.doneAt?{background:color(m.goal)}:{})}}/>)}</div>
    <ul>{marks.map(m=><li key={m.id} className={m.doneAt?"is-done":""}><i style={{background:color(m.goal)}}/><span>{m.title}{todos.some(t=>t.milestoneId===m.id)&&<small> 할 일 {todos.filter(t=>t.milestoneId===m.id&&t.status==="done").length}/{todos.filter(t=>t.milestoneId===m.id).length}</small>}</span><small>{m.doneAt?`${day(m.doneAt)}에 이뤘어요`:`${day(m.due)}, ${dday(m.due,today)}`}</small></li>)}</ul></div>;
}
