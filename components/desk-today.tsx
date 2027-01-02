"use client";
import { useEffect,useRef,useState,type CSSProperties,type FormEvent,type ReactNode } from "react";
import { CalendarDays,ChevronLeft,ChevronRight,X } from "lucide-react";
import { localDate,toTime,type AppState,type Day,type Routine } from "@/lib/model";
import { addDate,mondayOf,weekday,weekdayNames } from "@/lib/planner";
import { emptyPlanner,plannerCategories,type Planner,type PlannerBlock,type PlannerTodo } from "@/lib/planner-model";
import { todosForDate,toggleTodo,upsertTodo } from "@/lib/planner-todos";
import { todoExecutionTotals } from "@/lib/planner-actual";
import { plannerSwatch } from "@/lib/planner-colors";
import { timeLabel } from "@/lib/lifestyle-charts";
import { deskAgenda,sleptMinutes,weekPractice,type DeskEvent } from "@/lib/desk-day";
import { scheduleNutrition } from "@/lib/schedule-nutrition";
import { supplementOccurrences } from "@/lib/supplement-journal";
import { morningProposals } from "@/lib/morning-proposals";
import { petHygiene } from "@/lib/pet-hygiene";
import type { PetExecution,PetResult } from "@/lib/pet-model";
import type { PlannerMark } from "./schedule-workspace";
import type { SupplementStore } from "./use-supplement-journal";
import { SupplementChecks } from "./supplement-workspace";
import { PlannerTodoEditor } from "./planner-todos";
import { PetAnimator } from "./pet-animator";
import { FeaturePanel } from "./feature-panel";
import { useVisibleMinute } from "./use-visible-minute";
import { useRoomyWindow } from "./use-desk-layout";
import { DayCircle } from "./day-circle";
import { DeadlineList,ReviewCard,StackList } from "./today-growth";
import { useTimeGrowth } from "./time-growth-context";
import { dday } from "@/lib/time-growth";
import { activeStacks,stackRows,type StackRow } from "@/lib/habit-stack";
import type { Deadline } from "@/lib/backplan";

export type DeskPanel={kind:"event";id:string;date:string}|{kind:"todo";id:string}|{kind:"routine";id:string}|{kind:"energy"|"sleep"|"supplement"|"practice"|"deadlines"};
type Props={
  minute:number;deadlines:Deadline[];onHabit:(id:string)=>void;onHabitTime:(row:StackRow)=>void;
  app:AppState;date:string;day?:Day;records:PetExecution[];store:SupplementStore;pet:PetResult|null;busy:boolean;unavailable:boolean;checkReaction?:string;openCare:boolean;
  onDate:(date:string)=>void;onPlan:()=>void;onPet:()=>void;onGrowth:()=>void;onManage:()=>void;onCheckin:()=>void;onCustom:()=>void;onBasic:()=>void;onManual:()=>void;onChecked:()=>void;
  onEvent:(block:PlannerBlock,date:string,mark:PlannerMark)=>void;onRoutine:(id:string)=>void;onEnergy:(energy:number)=>void;
  onSavePlanner:(planner:Planner)=>Promise<void>;onRecordTodo:(todo:PlannerTodo,date:string)=>void;
  routineDetail:(routine:Routine)=>ReactNode;routineTracker:(routine:Routine,index:number)=>ReactNode;
  sleep:ReactNode;practice:ReactNode;morning:ReactNode;history:ReactNode;tools:ReactNode;
};
const energyLabels:Record<number,string>={5:"상쾌해요",4:"괜찮아요",3:"보통이에요",2:"많이 피곤해요",1:"매우 지쳐요"};
const statusLabels={done:"완료",partial:"일부 했어요",skipped:"못 했어요"};
const clock=(minute:number)=>toTime((minute+1440)%1440);

/** "솜이와", "봄과": the particle follows the last sound of the name. */
const together=(name:string)=>{const code=name.charCodeAt(name.length-1)-0xac00;return `${name}${code>=0&&code<11172&&code%28?"과":"와"}`;};

/** A list that takes the room it is given. When rows are cut off it says how many, so nothing is hidden silently. */
function RowList({label,rows,children}:{label:string;rows:number;children:ReactNode}){
  const list=useRef<HTMLDivElement>(null),[below,setBelow]=useState(0);
  useEffect(()=>{
    const el=list.current;if(!el)return;
    const measure=()=>{const cut=el.scrollHeight-el.scrollTop-el.clientHeight>4,edge=el.scrollTop+el.clientHeight-(cut?28:0);setBelow(!cut?0:[...el.querySelectorAll<HTMLElement>("[data-row]")].filter(row=>row.offsetTop+row.offsetHeight*.6>edge).length);};
    measure();el.addEventListener("scroll",measure,{passive:true});
    const size=new ResizeObserver(measure);size.observe(el);for(const row of el.children)size.observe(row);
    return()=>{el.removeEventListener("scroll",measure);size.disconnect();};
  });
  const more=()=>{const el=list.current;if(!el)return;const reduced=window.matchMedia("(prefers-reduced-motion: reduce)").matches;el.scrollBy({top:el.clientHeight*.75,behavior:reduced?"auto":"smooth"});};
  return <div className="desk-list" style={{"--rows":`${rows*46}px`} as CSSProperties}><div ref={list} className="desk-list-rows" role="group" aria-label={label}>{children}</div>{below>0&&<button type="button" className="desk-more" onClick={more}>{below}개 더 보기</button>}</div>;
}

export function DeskToday(props:Props){
  const {app,date,day,records,store,pet,busy,unavailable,checkReaction,openCare,onDate,onPlan,onPet,onGrowth,onManage,onCheckin,onCustom,onBasic,onManual,onChecked,onEvent,onRoutine,onEnergy,onSavePlanner,onRecordTodo}=props;
  const now=useVisibleMinute(),roomy=useRoomyWindow(),today=localDate(),isToday=date===today,future=date>today,planner=app.planner??emptyPlanner();
  const [panel,setPanel]=useState<DeskPanel|null>(openCare?{kind:"sleep"}:null),[pastOpen,setPastOpen]=useState<boolean|null>(null);
  const [circle,setCircle]=useState(false),tools=useTimeGrowth();
  // One line on the first screen: the deadline that still lacks time, otherwise the nearest.
  const nearest=props.deadlines.find(d=>d.plan?.placed&&d.plan.missing)??props.deadlines[0];
  const [title,setTitle]=useState(""),[error,setError]=useState(""),[editing,setEditing]=useState<PlannerTodo|null>(null);
  const trigger=useRef<HTMLElement|null>(null),heading=useRef<HTMLHeadingElement>(null),picker=useRef<HTMLInputElement>(null);
  const panelKey=panel?`${panel.kind}:${"id" in panel?panel.id:""}`:"";
  useEffect(()=>{setPanel(current=>openCare?{kind:"sleep"}:current&&"id" in current?null:current);setPastOpen(null);setError("");},[date,openCare]);
  useEffect(()=>{if(panelKey)heading.current?.focus({preventScroll:true});},[panelKey]);
  const open=(next:DeskPanel)=>{trigger.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setPanel(next);};
  const close=()=>{setPanel(null);const back=trigger.current;requestAnimationFrame(()=>back?.isConnected&&back.focus({preventScroll:true}));};

  const minute=isToday&&now?(now.getUTCHours()*60+now.getUTCMinutes()+540)%1440:null;
  const agenda=deskAgenda(planner,date,minute);
  const pastShown=pastOpen??(roomy&&agenda.events.length<=6);
  const recordedPast=agenda.past.filter(e=>e.status).length;

  const completed=(planner.todos??[]).filter(t=>t.status==="done"&&t.completedAt&&localDate(new Date(t.completedAt))===date);
  const waiting=todosForDate(planner,date).filter(t=>t.status!=="done"),late=(t:PlannerTodo)=>isToday&&!!t.dueDate&&t.dueDate<date;
  const openTodos=[...waiting.filter(late),...waiting.filter(t=>!late(t))],todos=[...openTodos,...completed.filter(t=>!openTodos.some(o=>o.id===t.id))];
  const totals=todoExecutionTotals(app.activityJournal?.records??pet?.document?.records??[],planner);
  const habits=stackRows(app,date,isToday?props.minute:future?null:1440,records),stacked=new Set(tools?activeStacks(tools.growth).map(s=>s.routineId):[]);
  const routines=(day?.routines??[]).filter(r=>!stacked.has(r.id)||day?.statuses[r.id]==="done"),finished=(r:Routine)=>day?.statuses[r.id]==="done",activeRoutines=routines.filter(r=>!r.held||finished(r));
  const total=agenda.events.length+todos.length+activeRoutines.length+habits.length;
  const done=agenda.events.filter(e=>e.status==="done").length+completed.length+routines.filter(finished).length+habits.filter(h=>h.done).length;

  const energyRow=app.morningRecords?.find(r=>r.date===date),energy=energyRow?.energy??(day?.checkin.energyKnown&&day.checkin.reported?day.checkin.energy:null);
  const proposals=isToday&&energyRow?morningProposals(app,energyRow).length:0;
  const slept=sleptMinutes(records,date),doses=supplementOccurrences(store.journal,date,app),taken=doses.filter(d=>d.record?.status==="taken").length;
  const nutrition=app.answers.supplementOptIn?scheduleNutrition(app,date).guides[0]:undefined;
  const week=weekPractice(app,date,pet?.document),weekTotal=week.reduce((n,d)=>n+d.minutes,0),weekMax=Math.max(60,...week.map(d=>d.minutes));

  const addTodo=async(e:FormEvent)=>{e.preventDefault();if(!title.trim()||busy||!isToday)return;try{setError("");await onSavePlanner(upsertTodo(planner,{id:crypto.randomUUID(),title:title.trim(),status:"open",todayDate:date,location:"",notes:"",checklist:[]}));setTitle("");}catch(e){setError((e as Error).message);}};
  const toggle=async(t:PlannerTodo)=>{try{setError("");await onSavePlanner(toggleTodo(planner,t.id));if(t.status!=="done")onChecked();}catch(e){setError((e as Error).message);}};

  const doc=pet?.document,view=pet?.view,showDog=doc?.visible!==false,dirt=doc&&view?view.hygiene??petHygiene(doc,new Date(view.evaluatedAt)):null;
  const dogTitle=checkReaction?"해냈어요!":!doc?"강아지와 함께해 볼까요?":dirt?.dirty?`${doc.name}, 목욕하고 싶대요`:view?.baseState==="tired"?`${doc.name}, 지금은 쉬고 있어요`:total>0&&done===total?`${doc.name}, 신이 났어요`:`${together(doc.name)} ${done?`${done}걸음 걸었어요`:"첫걸음을 준비해요"}`;
  const dogText=checkReaction?"하나를 마치고 함께 기뻐해요.":!doc?"기록한 만큼 함께 자라요.":!total?"할 일을 하나 적어 보세요.":done===total?"이날 할 일을 다 했어요.":isToday?`${total-done}개가 남았어요. 천천히 해요.`:`${total}개 중 ${done}개를 했어요.`;

  const eventRow=(e:DeskEvent,over:boolean)=><div className={`desk-row ${e.status?"is-done":""}`} data-row key={`${e.block.id}-${e.date}`} style={plannerSwatch(e.block.category,e.block.shade,planner.categoryColors)}>
    <button type="button" className="desk-row-main" onClick={()=>open({kind:"event",id:e.block.id,date:e.date})}><time>{e.date<date?"어제":e.block.start}</time><i aria-hidden="true"/><span>{e.block.title}</span>{e.status?<small>{statusLabels[e.status]}</small>:!over&&<small>{timeLabel(e.until-e.from)}</small>}</button>
    {over&&!e.status&&<button type="button" className="desk-link" disabled={busy} aria-label={`${e.block.title} 끝냈어요`} onClick={()=>onEvent(e.block,e.date,"done")}>끝냈어요</button>}
  </div>;
  const [first,...alsoNow]=agenda.current.filter(e=>e.status!=="done");
  const nowDone=agenda.current.filter(e=>e.status==="done");
  const monday=mondayOf(date),heads=new Intl.DateTimeFormat("ko-KR",{month:"long",day:"numeric",weekday:"long",timeZone:"UTC"}).format(new Date(`${date}T12:00:00Z`));

  const detail=():{title:string;body:ReactNode}|null=>{
    if(!panel)return null;
    if(panel.kind==="event"){
      const e=agenda.events.find(e=>e.block.id===panel.id&&e.date===panel.date);if(!e)return null;const b=e.block,locked=busy||e.date>today;
      return {title:b.title,body:<><dl className="desk-facts"><div><dt>시간</dt><dd>{b.start}부터 {b.end}까지</dd></div><div><dt>종류</dt><dd>{plannerCategories[b.category]}{b.kind==="fixed"?", 매주 반복":""}</dd></div>{b.location&&<div><dt>장소</dt><dd>{b.location}</dd></div>}<div><dt>상태</dt><dd>{e.status?statusLabels[e.status]:e.date>today?"예정":"아직 기록 전"}</dd></div></dl>{b.task&&<p>{b.task}</p>}
        {e.date>today?<p className="desk-quiet">그날이 되면 여기에서 기록할 수 있어요.</p>:e.status?<div className="desk-actions"><button type="button" className="button secondary" disabled={locked} onClick={()=>onEvent(b,e.date,"edit")}>실제 시간 고치기</button><button type="button" className="desk-link" disabled={locked} onClick={()=>onEvent(b,e.date,"clear")}>기록 되돌리기</button></div>:<div className="desk-actions"><button type="button" className="button primary" disabled={locked} onClick={()=>onEvent(b,e.date,"done")}>끝냈어요</button><button type="button" className="button secondary" disabled={locked} onClick={()=>onEvent(b,e.date,"partial")}>일부만 했어요</button><button type="button" className="desk-link" disabled={locked} onClick={()=>onEvent(b,e.date,"skipped")}>못 했어요</button></div>}
        <button type="button" className="desk-link" onClick={onPlan}>계획에서 수정하기</button></>};
    }
    if(panel.kind==="todo"){
      const t=planner.todos?.find(t=>t.id===panel.id);if(!t)return null;const spent=totals.get(t.id);
      return {title:t.title,body:<><dl className="desk-facts"><div><dt>상태</dt><dd>{t.status==="done"?"완료":"남아 있어요"}</dd></div>{t.dueDate&&<div><dt>기한</dt><dd>{t.dueDate}{t.dueTime?` ${t.dueTime}`:""}, {dday(t.dueDate,today)}</dd></div>}{tools?.growth.goals.some(g=>g.id===t.goalId)&&<div><dt>분기 목표</dt><dd>{tools.growth.goals.find(g=>g.id===t.goalId)!.title}</dd></div>}{t.location&&<div><dt>장소</dt><dd>{t.location}</dd></div>}{spent&&<div><dt>쓴 시간</dt><dd>{timeLabel(spent.minutes)}, {spent.count}번</dd></div>}</dl>{t.notes&&<p>{t.notes}</p>}
        <div className="desk-actions"><button type="button" className="button primary" disabled={busy||future} onClick={()=>onRecordTodo(t,date)}>쓴 시간 기록하기</button>{tools&&t.dueDate&&t.status!=="done"&&<button type="button" className="button secondary" disabled={busy} onClick={()=>tools.open({kind:"backplan",todoId:t.id})}>마감 전까지 나눠 담기</button>}<button type="button" className="button secondary" disabled={busy} onClick={()=>setEditing(t)}>내용 고치기</button></div></>};
    }
    if(panel.kind==="routine"){const r=routines.find(r=>r.id===panel.id);return r?{title:r.title,body:<div className="desk-routine-detail"><p>{r.detail}</p>{props.routineDetail(r)}</div>}:null;}
    if(panel.kind==="energy")return {title:"일어났을 때 컨디션",body:<><p>가장 가까운 느낌을 누르면 바로 저장하고, 작은 실천의 양을 맞춰요.</p><div className="desk-choices" role="group" aria-label="컨디션">{[5,4,3,2,1].map(n=><button type="button" key={n} aria-pressed={energy===n} disabled={busy} onClick={()=>onEnergy(n)}>{energyLabels[n]}</button>)}</div><button type="button" className="desk-link" disabled={busy} onClick={onCheckin}>수면과 분량까지 자세히 적기</button>{energyRow&&props.morning}</>};
    if(panel.kind==="deadlines")return {title:"다가오는 마감",body:<><DeadlineList rows={props.deadlines}/><button type="button" className="button secondary" onClick={()=>tools?.open({kind:"deadline"})}>마감 있는 일 추가</button></>};
    if(panel.kind==="sleep")return {title:"어젯밤 수면",body:<div className="desk-embed">{props.sleep}</div>};
    if(panel.kind==="supplement")return {title:"영양제",body:<div className="desk-embed"><SupplementChecks store={store} app={app} date={date} compact onManage={onManage}/>{nutrition&&<p><b>{nutrition.title}</b><br/>{nutrition.reason}</p>}</div>};
    return {title:"작은 실천 고르기",body:<div className="desk-embed"><button type="button" className="button secondary" disabled={busy} onClick={onCustom}>직접 적어서 추가하기</button>{props.practice}</div>};
  };
  const shown=detail();

  return <div className="desk-today">
    <header className="desk-head">
      <div className="desk-title"><h1>{heads}</h1><p>{total?`${isToday?"오늘 ":""}${total}개 중 ${done}개를 했어요`:"아직 적어 둔 일이 없어요"}</p></div>
      <div className="desk-dates">
        {!isToday&&<button type="button" className="desk-link" onClick={()=>onDate(today)}>오늘로</button>}
        <button type="button" className="icon-button" aria-label="지난주" onClick={()=>onDate(addDate(date,-7))}><ChevronLeft size={18}/></button>
        <div className="desk-week" role="group" aria-label="날짜 선택">{Array.from({length:7},(_,i)=>addDate(monday,i)).map(d=><button type="button" key={d} aria-pressed={d===date} aria-current={d===today?"date":undefined} aria-label={`${Number(d.slice(5,7))}월 ${Number(d.slice(8))}일 ${weekdayNames[weekday(d)]}요일`} onClick={()=>onDate(d)}><span>{weekdayNames[weekday(d)]}</span><b>{Number(d.slice(8))}</b></button>)}</div>
        <button type="button" className="icon-button" aria-label="다음 주" onClick={()=>onDate(addDate(date,7))}><ChevronRight size={18}/></button>
        <span className="desk-date-jump"><button type="button" className="icon-button" aria-label="달력에서 날짜 고르기" onClick={()=>{try{picker.current?.showPicker();}catch{picker.current?.focus();}}}><CalendarDays size={18}/></button><input ref={picker} id="check-date" type="date" tabIndex={-1} aria-label="확인할 날짜" value={date} onChange={e=>onDate(e.currentTarget.value)}/></span>
        {props.tools}
      </div>
    </header>
    <div className="desk-sheet">
      <section className="desk-column desk-agenda" aria-labelledby="desk-agenda-title">
        <div className="desk-column-head"><span className="desk-pair tg-agenda-title"><h2 id="desk-agenda-title">일정</h2><span className="tg-switch" role="group" aria-label="일정 보기 방식"><button type="button" aria-pressed={!circle} onClick={()=>setCircle(false)}>목록</button><button type="button" aria-pressed={circle} onClick={()=>setCircle(true)}>하루 원</button></span></span><button type="button" className="desk-link" onClick={onPlan}>일정 추가</button></div>
        {circle?<DayCircle state={app} date={date} minute={minute} pet={doc} onEvent={(id,d)=>open({kind:"event",id,date:d})} onEmpty={onPlan}/>:!agenda.events.length?<div className="desk-empty"><h3>{isToday?"오늘 정해진 일이 있나요?":"이날은 비어 있어요"}</h3><p>수업이나 약속처럼 시간이 정해진 일 하나만 적어 보세요. 나머지는 비워 두어도 괜찮아요.</p><button type="button" className="button primary" onClick={onPlan}>일정 등록하기</button></div>
        :<RowList key={date} label="일정 목록" rows={agenda.events.length}>
          {agenda.past.length>0&&!pastShown&&<button type="button" className="desk-fold" aria-expanded={false} onClick={()=>setPastOpen(true)}><span>{recordedPast===agenda.past.length?`지난 일정 ${agenda.past.length}개를 모두 기록했어요`:recordedPast?`지난 일정 ${agenda.past.length}개 중 ${agenda.past.length-recordedPast}개를 아직 기록하지 않았어요`:`지난 일정 ${agenda.past.length}개를 아직 기록하지 않았어요`}</span><b>보기</b></button>}
          {pastShown&&agenda.past.map(e=>eventRow(e,true))}
          {pastShown&&agenda.past.length>0&&agenda.events.length>6&&<button type="button" className="desk-fold" aria-expanded onClick={()=>setPastOpen(false)}><b>지난 일정 접기</b></button>}
          {nowDone.map(e=>eventRow(e,false))}
          {first&&<div className="desk-now" data-row><span className="desk-now-label">지금 하는 일, {timeLabel(Math.max(1,first.until-(minute??0)))} 남았어요</span><button type="button" className="desk-now-title" onClick={()=>open({kind:"event",id:first.block.id,date:first.date})}>{first.block.title}</button><div><span>{first.block.start}부터 {first.block.end}까지{first.block.location?`, ${first.block.location}`:""}</span><button type="button" className="button primary" disabled={busy} onClick={()=>onEvent(first.block,first.date,"done")}>끝냈어요</button></div></div>}
          {alsoNow.map(e=>eventRow(e,true))}
          {isToday&&agenda.gap&&<p className="desk-gap">{agenda.current.length?`${clock(agenda.gap.from)}부터`:"지금부터"} {timeLabel(agenda.gap.minutes)} 비어 있어요</p>}
          {agenda.next.map(e=>eventRow(e,date<today))}
          {isToday&&!agenda.current.length&&!agenda.next.length&&<p className="desk-gap">남은 일정이 없어요. 편하게 마무리해요.</p>}
        </RowList>}
        {!future&&<div className="desk-column-foot"><button type="button" className="desk-link" onClick={onManual}>계획에 없던 일 기록</button><FeaturePanel title="기록 모아 보기" caption={`${heads}에 남긴 기록`} unavailable={unavailable}>{completed.map(t=><div className="home-todo" key={t.id}><span>{t.title}</span>{isToday&&<button type="button" className="text-link" disabled={busy} onClick={()=>void toggle(t)}>되돌리기</button>}</div>)}{props.history}</FeaturePanel></div>}
      </section>

      <section className="desk-column desk-tasks" aria-labelledby="desk-tasks-title">
        <div className="desk-column-head"><h2 id="desk-tasks-title">할 일</h2>{isToday&&!roomy&&tools?<span className="desk-pair"><ReviewCard state={app} minute={props.minute} compact/><button type="button" className="desk-link tg-due" onClick={()=>props.deadlines.length?open({kind:"deadlines"}):tools.open({kind:"deadline"})}>{props.deadlines.length?`마감 ${dday(props.deadlines[0].due,today)}`:"마감 추가"}</button></span>:todos.length>0&&<span>{todos.length}개 중 {completed.length}개 완료</span>}</div>
        {isToday?<form className="desk-add" onSubmit={e=>void addTodo(e)}><input aria-label="할 일 제목" maxLength={60} placeholder="할 일 적기" value={title} onChange={e=>setTitle(e.target.value)}/><button className="button secondary" disabled={busy||!title.trim()}>추가</button></form>:<p className="desk-quiet">할 일은 끝낸 날에 체크해요. 이 날짜에는 적어 둔 내용만 보여요.</p>}
        {error&&<p className="form-error" role="alert">{error}</p>}
        {todos.length>0&&<RowList label="할 일 목록" rows={todos.length}>{todos.map(t=><div className={`desk-row ${t.status==="done"?"is-done":""}`} data-row key={t.id}><input type="checkbox" aria-label={`${t.title} 완료`} checked={t.status==="done"} disabled={busy||!isToday} onChange={()=>void toggle(t)}/><button type="button" className="desk-row-main" onClick={()=>open({kind:"todo",id:t.id})}><span>{t.title}</span>{late(t)?<small className="is-late">기한 지남</small>:t.dueDate===date&&t.status!=="done"?<small>{isToday?"오늘까지":"이날까지"}</small>:t.dueDate&&t.status!=="done"?<small>{dday(t.dueDate,today)}</small>:t.important&&t.status!=="done"?<small>중요</small>:null}</button></div>)}</RowList>}
        {isToday&&roomy&&tools&&<button type="button" className="desk-fold tg-due" onClick={()=>props.deadlines.length?open({kind:"deadlines"}):tools.open({kind:"deadline"})}><span>{props.deadlines.length?<>다가오는 마감 {props.deadlines.length}개, {nearest.title} <b>{dday(nearest.due,today)}</b></>:"마감 있는 일을 거꾸로 나눠 담기"}</span><b>{!nearest?"추가":nearest.plan?.placed&&nearest.plan.missing?`${timeLabel(nearest.plan.missing)} 부족`:"보기"}</b></button>}
        {isToday&&roomy&&<ReviewCard state={app} minute={props.minute}/>}
        <div className="desk-column-head is-second"><h2>작은 실천</h2>{isToday&&<span className="desk-pair">{tools&&<button type="button" className="desk-link" onClick={()=>tools.open({kind:tools.growth.stacks.some(s=>!s.endedAt)?"stacks":"stack"})}>습관 잇기</button>}<button type="button" className="desk-link" disabled={busy} onClick={onCheckin}>분량 조절</button><button type="button" className="desk-link" onClick={()=>open({kind:"practice"})}>더 고르기</button></span>}</div>
        {proposals>0&&<button type="button" className="desk-suggestion" onClick={()=>open({kind:"energy"})}><span>오늘 컨디션에 맞춘 제안이 {proposals}개 있어요</span><b>보기</b></button>}
        {routines.length||habits.length?<RowList label="작은 실천 목록" rows={routines.length+habits.length}>{habits.length>0&&<StackList rows={habits} busy={busy} canCheck={!future} onToggle={props.onHabit} onTime={props.onHabitTime}/>}{[...routines.filter(r=>!finished(r)),...routines.filter(finished)].map((r,i)=><div className={`desk-row ${finished(r)?"is-done":""}`} data-row key={r.id}>{!finished(r)&&props.routineTracker(r,i)}<input type="checkbox" aria-label={`${r.title} 완료`} checked={finished(r)} disabled={busy||future||(!!r.held&&!finished(r))} onChange={()=>onRoutine(r.id)}/><button type="button" className="desk-row-main" onClick={()=>open({kind:"routine",id:r.id})}><span>{r.title}</span><small>{r.held?"오늘은 쉬어요":day?.statuses[r.id]==="partial"?"조금 했어요":day?.statuses[r.id]==="skipped"?"못 했어요":r.minutes>0?`${r.minutes}분`:""}</small></button></div>)}{!routines.length&&isToday&&<button type="button" className="desk-link" disabled={busy} onClick={onBasic}>추천받기</button>}</RowList>
        :<div className="desk-empty is-small"><p>{isToday?"짧게 해 볼 만한 일을 골라 드려요.":"이날 담아 둔 작은 실천이 없어요."}</p>{isToday&&<button type="button" className="button secondary" disabled={busy} onClick={onBasic}>추천받기</button>}</div>}
      </section>

      <aside className="desk-column desk-side" aria-label={shown?shown.title:"오늘의 상태"} onKeyDown={e=>{if(e.key==="Escape"&&shown){e.stopPropagation();close();}}}>
        {shown?<div className="desk-panel" key={panelKey}><div className="desk-column-head"><h2 ref={heading} tabIndex={-1}>{shown.title}</h2><button type="button" className="icon-button" aria-label="닫기" onClick={close}><X size={18}/></button></div><div className="desk-panel-body">{shown.body}</div></div>:<>
          <button type="button" className="desk-dog" onClick={onPet}>{showDog&&<PetAnimator baseState={view?.baseState??"idle"} dirtLevel={dirt?.dirtLevel??0} reducedMotion={doc?.reducedMotion??false} reactionId={checkReaction??pet?.reactionId} name={doc?.name??"새 친구"}/>}<span><b>{dogTitle}</b><small>{dogText}</small></span></button>
          <div className="desk-progress" role="progressbar" aria-label="이날 마친 일" aria-valuemin={0} aria-valuemax={Math.max(1,total)} aria-valuenow={done}><i style={{transform:`scaleX(${total?done/total:0})`}}/></div>
          <div className="desk-health"><h2>건강</h2>
            <button type="button" className="desk-state" disabled={!isToday} onClick={()=>open({kind:"energy"})}><b>컨디션</b><span>{energy?energyLabels[energy]:"아직 안 적었어요"}</span><ChevronRight size={16}/></button>
            <button type="button" className="desk-state" disabled={future} onClick={()=>open({kind:"sleep"})}><b>수면</b><span>{slept===null?"아직 안 적었어요":timeLabel(slept)}</span><ChevronRight size={16}/></button>
            <button type="button" className="desk-state" onClick={()=>doses.length?open({kind:"supplement"}):onManage()}><b>영양제</b><span>{store.loading?"불러오고 있어요":doses.length?`${doses.length}개 중 ${taken}개 먹었어요`:"먹는 제품 등록하기"}</span><ChevronRight size={16}/></button>
            {nutrition&&<p className="desk-tip">{nutrition.title}</p>}
          </div>
          <button type="button" className="desk-chart" onClick={onGrowth} aria-label={`이번 주 실천 시간 ${timeLabel(weekTotal)}. 성장 기록 열기`}><span><b>{date>=mondayOf(today)&&date<=addDate(mondayOf(today),6)?"이번 주":"이 주"} 실천 시간</b><strong>{weekTotal>0&&timeLabel(weekTotal)}</strong></span>{weekTotal?<span className="desk-bars" aria-hidden="true">{week.map(d=><span key={d.date} title={`${weekdayNames[weekday(d.date)]}요일 ${d.minutes?timeLabel(d.minutes):"기록 없음"}`} className={d.date===date?"is-day":""}><i style={{height:`${d.minutes/weekMax*100}%`}}/><small>{weekdayNames[weekday(d.date)]}</small></span>)}</span>:<small className="desk-quiet">일을 마치고 시간을 기록하면 여기에 쌓여요.</small>}</button>
        </>}
      </aside>
    </div>
    {editing&&<PlannerTodoEditor key={editing.id} todo={editing} planner={planner} date={date} busy={busy} onClose={()=>setEditing(null)} onSaved={()=>setEditing(null)} onSave={onSavePlanner} onPlan={onPlan}/>}
  </div>;
}
