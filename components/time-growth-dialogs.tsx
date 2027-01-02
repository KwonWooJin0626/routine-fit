"use client";
import { useMemo,useState,type FormEvent,type ReactNode } from "react";
import { Check,Plus,Trash2 } from "lucide-react";
import { initialCheckin,localDate,type AppState,type Routine } from "@/lib/model";
import type { PetDocument } from "@/lib/pet-model";
import { humanDocument } from "@/lib/activity-journal";
import { emptyPlanner,MAX_TODO_MINUTES,plannerCategories,plannerTodoSchema,type Planner,type PlannerBlock } from "@/lib/planner-model";
import { upsertTodo } from "@/lib/planner-todos";
import { addDate,weekday,weekdayNames } from "@/lib/planner";
import { recordOccurrence } from "@/lib/planner-progress";
import { timeLabel } from "@/lib/lifestyle-charts";
import { type HabitStack,type QuarterGoal,type TimeGrowth } from "@/lib/time-growth-model";
import { activeGoals,closeQuarter,daysBetween,dday,growthOf,moveQuarter,quarterLabel,quarterOf,quarterRange,quarterView,recordMetric,removeGoal,saveGoal,unlinkGoal } from "@/lib/time-growth";
import { applyBackplan,backplan,clearBackplan,deadlinePressure,personalFactor,planStatusLabel,type Deadline } from "@/lib/backplan";
import { activeStacks,anchorLabel,anchorOptions,endStack,saveStack,stackStats,stackSuggestions } from "@/lib/habit-stack";
import { closeWeek,reviewPeriod,reviewSummary } from "@/lib/weekly-review";
import type { PlannerChange } from "@/lib/planner-removal";
import { Dialog,Input,Select } from "./forms";
import { DeadlineList } from "./today-growth";
import type { GrowthFlow } from "./time-growth-context";

type Category=PlannerBlock["category"];
type Props={flow:GrowthFlow;state:AppState;pet?:PetDocument|null;today:string;minute:number;busy:boolean;deadlines:Deadline[];
  onFlow:(flow:GrowthFlow|null)=>void;onSaveGrowth:(growth:TimeGrowth,message:string,planner?:Planner)=>Promise<void>;onSavePlanner:(planner:Planner,change?:PlannerChange)=>Promise<void>;onPlan:(date:string)=>void};
const shortDay=(date:string)=>`${Number(date.slice(5,7))}월 ${Number(date.slice(8))}일(${weekdayNames[weekday(date)]})`;
const categories=Object.fromEntries(Object.entries(plannerCategories).filter(([k])=>k!=="commute")) as Record<string,string>;

function useSaving(){
  const [error,setError]=useState("");
  return {error,run:async(action:()=>Promise<void>)=>{setError("");try{await action();}catch(e){setError((e as Error).message);}}};
}
const Foot=({children,error}:{children:ReactNode;error:string})=><>{error&&<p className="form-error" role="alert">{error}</p>}<div className="dialog-actions">{children}</div></>;

export function TimeGrowthDialogs(props:Props){
  const {flow}=props;
  switch(flow.kind){
    case "goal":return <GoalDialog key={flow.id??"new"} {...props} id={flow.id} quarter={flow.quarter??quarterOf(props.today)}/>;
    case "metric":return <MetricDialog {...props} id={flow.id}/>;
    case "deadline":return <DeadlineDialog {...props}/>;
    case "backplan":return <BackplanDialog key={flow.todoId} {...props} todoId={flow.todoId}/>;
    case "stacks":return <StacksDialog {...props}/>;
    case "stack":return <StackDialog key={flow.id??flow.routine?.id??"new"} {...props} id={flow.id} routine={flow.routine} goalId={flow.goalId}/>;
    case "review":return <ReviewDialog {...props}/>;
    case "close":return <CloseDialog {...props} quarter={flow.quarter}/>;
  }
}

function GoalDialog({state,today,busy,onFlow,onSaveGrowth,id,quarter}:Props&{id?:string;quarter:string}){
  const tg=growthOf(state),old=tg.goals.find(g=>g.id===id),range=quarterRange(old?.quarter??quarter),{error,run}=useSaving();
  const [v,set]=useState(()=>({title:old?.title??"",category:old?.category??"study" as Category,hours:old?.weeklyMinutes?String(old.weeklyMinutes/60):"",measure:!!old?.metric,label:old?.metric?.label??"",unit:old?.metric?.unit??"",start:String(old?.metric?.start??""),target:String(old?.metric?.target??""),milestones:old?.milestones??[]}));
  const [step,setStep]=useState({title:"",due:""}),[removing,setRemoving]=useState(false);
  const withStep=()=>step.title.trim()&&step.due?[...v.milestones,{id:crypto.randomUUID(),title:step.title.trim(),due:step.due}]:v.milestones;
  const submit=(e:FormEvent)=>{e.preventDefault();void run(async()=>{
    if(v.measure&&(v.start===""||v.target===""))throw new Error("시작 값과 목표 값을 모두 적어주세요.");
    if(step.title.trim()&&!step.due)throw new Error("마일스톤 날짜를 골라주세요.");
    const goal:QuarterGoal={id:old?.id??crypto.randomUUID(),quarter:old?.quarter??quarter,title:v.title,category:v.category,createdAt:old?.createdAt??new Date().toISOString(),closedAt:old?.closedAt,
      weeklyMinutes:Number(v.hours)>0?Math.round(Number(v.hours)*60):undefined,milestones:withStep(),metric:v.measure?{label:v.label,unit:v.unit,start:Number(v.start),target:Number(v.target),values:old?.metric?.values??[]}:undefined};
    await onSaveGrowth(saveGoal(tg,goal),old?"목표를 고쳤어요.":"목표를 정했어요. 할 일과 일정에 연결하면 시간이 쌓여요.");onFlow(null);
  });};
  return <Dialog title={old?"목표 고치기":"분기 목표 정하기"} subtitle={`${quarterLabel(old?.quarter??quarter)}, ${shortDay(range.end)}까지`} className="save-footer-dialog tg-dialog" onClose={()=>!busy&&onFlow(null)}
    footer={<Foot error={error}>{old&&<button type="button" className="button danger" disabled={busy} onClick={()=>setRemoving(true)}>삭제</button>}<button type="button" className="button secondary" disabled={busy} onClick={()=>onFlow(null)}>취소</button><button type="submit" form="tg-goal" className="button primary" disabled={busy||!v.title.trim()}>{busy?"저장 중…":"저장"}</button></Foot>}>
    <form id="tg-goal" className="tg-form" onSubmit={submit}>
      <Input label="무엇을 키우고 싶나요" required value={v.title} placeholder="예: 영어로 발표하기" onChange={x=>set({...v,title:x.slice(0,60)})}/>
      <div className="form-grid"><Select label="종류" value={v.category} options={categories} onChange={x=>set({...v,category:x as Category})}/><Input label="일주일에 쓸 시간 (선택)" hint="시간 단위로 적어요." type="number" min={.5} max={100} value={v.hours} placeholder="예: 5" onChange={hours=>set({...v,hours})}/></div>
      <section className="tg-section"><h3>마일스톤 (선택)</h3><p>석 달 안에 지나갈 지점이에요. 날짜를 정하면 마감 목록에 함께 나와요.</p>
        {v.milestones.map(m=><div className="tg-line" key={m.id}><label><input type="checkbox" checked={!!m.doneAt} onChange={e=>set({...v,milestones:v.milestones.map(x=>x.id===m.id?{...x,doneAt:e.target.checked?today:undefined}:x)})}/><span>{m.title}</span></label><small>{shortDay(m.due)}</small><button type="button" className="icon-button" aria-label={`${m.title} 마일스톤 지우기`} onClick={()=>set({...v,milestones:v.milestones.filter(x=>x.id!==m.id)})}><Trash2 size={15}/></button></div>)}
        {v.milestones.length<12&&<div className="tg-add"><Input label="마일스톤 이름" value={step.title} placeholder="예: 5분 발표 녹음" onChange={title=>setStep({...step,title:title.slice(0,60)})}/><Input label="날짜" type="date" value={step.due} onChange={due=>setStep({...step,due})}/><button type="button" className="button secondary" disabled={!step.title.trim()||!step.due} onClick={()=>{set({...v,milestones:withStep()});setStep({title:"",due:""});}}><Plus size={15}/>추가</button></div>}</section>
      <section className="tg-section"><label className="check-choice"><input type="checkbox" checked={v.measure} onChange={e=>set({...v,measure:e.target.checked})}/>점수나 기록처럼 잴 수 있는 것도 함께 볼래요</label>
        {v.measure&&<div className="form-grid"><Input label="무엇을 재나요" value={v.label} placeholder="예: 모의 점수" onChange={label=>set({...v,label:label.slice(0,30)})}/><Input label="단위" value={v.unit} placeholder="예: 점" onChange={unit=>set({...v,unit:unit.slice(0,10)})}/><Input label="지금" type="number" value={v.start} onChange={start=>set({...v,start})}/><Input label="목표" type="number" value={v.target} onChange={target=>set({...v,target})}/></div>}</section>
    </form>
    {removing&&old&&<Dialog title="이 목표를 지울까요?" onClose={()=>setRemoving(false)}><p><b>{old.title}</b></p><p>목표와 마일스톤만 사라져요. 이미 남긴 기록과 일정은 그대로 있고, 쌓인 시간은 목표 밖 시간으로 보여요.</p><div className="dialog-actions"><button type="button" className="button secondary" onClick={()=>setRemoving(false)}>그대로 두기</button><button type="button" className="button danger" disabled={busy} onClick={()=>void run(async()=>{await onSaveGrowth(removeGoal(tg,old.id),"목표를 지웠어요. 기록은 그대로예요.",state.planner?unlinkGoal(state.planner,old.id):undefined);onFlow(null);})}>목표 지우기</button></div></Dialog>}
  </Dialog>;
}

function MetricDialog({state,today,busy,onFlow,onSaveGrowth,id}:Props&{id:string}){
  const tg=growthOf(state),goal=tg.goals.find(g=>g.id===id),m=goal?.metric,{error,run}=useSaving(),[value,setValue]=useState(""),[date,setDate]=useState(today);
  if(!goal||!m)return null;
  return <Dialog title={`${m.label} 적기`} subtitle={goal.title} className="save-footer-dialog tg-dialog" onClose={()=>!busy&&onFlow(null)} footer={<Foot error={error}><button type="button" className="button secondary" disabled={busy} onClick={()=>onFlow(null)}>취소</button><button type="submit" form="tg-metric" className="button primary" disabled={busy||value===""}>저장</button></Foot>}>
    <form id="tg-metric" className="tg-form" onSubmit={e=>{e.preventDefault();void run(async()=>{if(date>today)throw new Error("오늘까지의 날짜만 고를 수 있어요.");await onSaveGrowth(saveGoal(tg,recordMetric(goal,date,Number(value))),"수치를 기록했어요.");onFlow(null);});}}>
      <div className="form-grid"><Input label={`값${m.unit?` (${m.unit})`:""}`} required type="number" value={value} onChange={setValue}/><Input label="잰 날" type="date" value={date} onChange={setDate}/></div>
      <ol className="tg-history"><li><span>처음</span><b>{m.start}{m.unit}</b></li>{m.values.slice(-6).map(x=><li key={x.date}><span>{shortDay(x.date)}</span><b>{x.value}{m.unit}</b></li>)}<li><span>목표</span><b>{m.target}{m.unit}</b></li></ol>
    </form></Dialog>;
}

/** Title, date and a guess at the time it takes; the next step shows when to do it. */
function DeadlineDialog({state,today,busy,deadlines,onFlow,onSavePlanner}:Props){
  const goals=activeGoals(growthOf(state),today),{error,run}=useSaving(),[v,set]=useState({title:"",due:"",time:"",hours:"",goalId:""});
  const submit=(e:FormEvent)=>{e.preventDefault();void run(async()=>{
    if(v.due<today)throw new Error("오늘이나 앞으로의 날짜를 골라주세요.");
    const minutes=v.hours?Math.round(Number(v.hours)*60):undefined;if(minutes!==undefined&&(minutes<5||minutes>MAX_TODO_MINUTES))throw new Error("걸릴 시간은 5분부터 100시간까지 적을 수 있어요. 더 큰 일은 마일스톤으로 나눠 주세요.");
    const todo=plannerTodoSchema.parse({id:crypto.randomUUID(),title:v.title,dueDate:v.due,dueTime:v.time||undefined,estimate:minutes,category:goals.find(g=>g.id===v.goalId)?.category??"task",goalId:v.goalId||undefined});
    await onSavePlanner(upsertTodo(state.planner??emptyPlanner(),todo),{message:"마감을 저장했어요."});onFlow({kind:"backplan",todoId:todo.id});
  });};
  return <Dialog title="마감 있는 일" subtitle="마감에서 거꾸로 세어 언제 하면 되는지 보여 드려요." className="save-footer-dialog tg-dialog" onClose={()=>!busy&&onFlow(null)} footer={<Foot error={error}><button type="button" className="button secondary" disabled={busy} onClick={()=>onFlow(null)}>닫기</button><button type="submit" form="tg-deadline" className="button primary" disabled={busy||!v.title.trim()||!v.due}>저장하고 나눠 보기</button></Foot>}>
    {deadlines.length>0&&<section className="tg-section"><h3>다가오는 마감</h3><DeadlineList rows={deadlines}/></section>}
    <form id="tg-deadline" className="tg-form" onSubmit={submit}>{deadlines.length>0&&<h3>새로 적기</h3>}
      <Input label="무엇을 끝내야 하나요" required value={v.title} placeholder="예: 웹서비스 보고서" onChange={title=>set({...v,title:title.slice(0,60)})}/>
      <div className="form-grid"><Input label="마감 날짜" required type="date" value={v.due} onChange={due=>set({...v,due})}/><Input label="마감 시각 (선택)" type="time" value={v.time} onChange={time=>set({...v,time})}/><Input label="걸릴 것 같은 시간" hint="시간 단위, 대충 적어도 괜찮아요." type="number" min={.1} max={MAX_TODO_MINUTES/60} value={v.hours} placeholder="예: 4" onChange={hours=>set({...v,hours})}/>
        {goals.length>0&&<Select label="분기 목표 (선택)" value={v.goalId} options={{"":"연결하지 않음",...Object.fromEntries(goals.map(g=>[g.id,g.title]))}} onChange={goalId=>set({...v,goalId})}/>}</div>
    </form></Dialog>;
}

function BackplanDialog({state,pet,today,minute,busy,onFlow,onSavePlanner,onPlan,todoId}:Props&{todoId:string}){
  const planner=state.planner??emptyPlanner(),todo=planner.todos?.find(t=>t.id===todoId),mine=useMemo(()=>personalFactor(state,pet),[state,pet]);
  const [hours,setHours]=useState(todo?.estimate?String(Math.round(todo.estimate/6)/10):""),[factor,setFactor]=useState(mine.value),{error,run}=useSaving();
  const typed=Math.round(Number(hours)*60),unchanged=!!todo?.estimate&&hours===String(Math.round(todo.estimate/6)/10),estimate=unchanged?todo!.estimate:typed>=5&&typed<=MAX_TODO_MINUTES?typed:undefined;
  const plan=useMemo(()=>todo?backplan(state,{...todo,estimate},today,minute,factor,pet):null,[state,todo,estimate,today,minute,factor,pet]);
  if(!todo)return null;
  if(!todo.dueDate)return <Dialog title={todo.title} onClose={()=>onFlow(null)}><p>마감일을 먼저 정해 주세요. To-do의 세부 설정에서 고를 수 있어요.</p></Dialog>;
  const late=todo.dueDate<today,groups=[...new Set(plan?.sessions.map(s=>s.date))],base=()=>estimate!==todo.estimate?upsertTodo(planner,{...todo,estimate}):planner;
  const save=()=>run(async()=>{await onSavePlanner(applyBackplan(base(),{...todo,estimate},plan!,()=>crypto.randomUUID()),{message:`${plan!.sessions.length}번에 나눠 계획에 넣었어요: ${todo.title}${plan!.unplaced?`. ${timeLabel(plan!.unplaced)}은 아직 모자라요`:""}`});onFlow(null);});
  const clear=()=>run(async()=>{await onSavePlanner(clearBackplan(planner,plan!),{message:"나눠 담은 시간을 모두 뺐어요. 이미 기록한 시간은 그대로예요."});});
  return <Dialog title={todo.title} subtitle={`마감 ${shortDay(todo.dueDate)}${todo.dueTime?` ${todo.dueTime}`:""}, ${dday(todo.dueDate,today)}`} className="save-footer-dialog tg-dialog" onClose={()=>!busy&&onFlow(null)}
    footer={<Foot error={error}>{!!plan?.replaceable.length&&<button type="button" className="button secondary" disabled={busy} onClick={()=>void clear()}>담은 시간 모두 빼기</button>}<button type="button" className="button secondary" disabled={busy} onClick={()=>onFlow(null)}>닫기</button><button type="button" className="button primary" disabled={busy||!plan?.sessions.length} onClick={()=>void save()}>{plan?.replaceable.length?"이대로 다시 담기":"계획에 넣기"}</button></Foot>}>
    <div className="tg-form"><div className="form-grid"><Input label="전체에 걸릴 시간" hint="시간 단위로 적어요." type="number" min={.1} max={MAX_TODO_MINUTES/60} value={hours} placeholder="예: 4" onChange={setHours}/>
      <Input label="여유 배수" hint={mine.personal?`내 기록 ${mine.samples}개로 셈했어요.`:"기록이 5개 쌓이면 내 속도로 바꿔 드려요."} type="number" min={.8} max={3} value={factor} onChange={x=>{const n=Number(x);if(n>=.5&&n<=3)setFactor(n);}}/></div>
      {late?<p className="tg-status is-short">마감이 지났어요. 날짜를 새로 정하면 다시 나눠 드려요.</p>:!estimate?<p className="desk-quiet">{typed>MAX_TODO_MINUTES?"100시간이 넘는 일은 마일스톤으로 나누고, 작은 일마다 마감을 정해 보세요.":"걸릴 시간을 대충이라도 적어 주세요."}</p>:plan&&<>
        <dl className="desk-facts"><div><dt>남은 일</dt><dd>{timeLabel(plan.needed)}{plan.done>0?`, 이미 ${timeLabel(plan.done)} 했어요`:""}{plan.scheduled>0?`, 직접 넣은 ${timeLabel(plan.scheduled)} 제외`:""}</dd></div><div><dt>끝낼 날</dt><dd>{shortDay(plan.finishBy)}{plan.finishBy<todo.dueDate?`, 마감 ${daysBetween(plan.finishBy,todo.dueDate)}일 전`:""}</dd></div><div><dt>늦어도 시작할 날</dt><dd>{plan.latestStart?shortDay(plan.latestStart):plan.needed?"지금 바로":"다 넣었어요"}</dd></div></dl>
        {plan.status!=="done"&&<p className={`tg-status is-${plan.status}`}><b>{planStatusLabel[plan.status]}</b>{plan.status==="short"?` 마감 전 빈 시간으로는 ${timeLabel(plan.unplaced||Math.max(0,plan.needed-plan.capacity))}이 모자라요. 범위를 줄이거나 마감을 옮기거나, 다른 일정을 비워 보세요.`:plan.status==="tight"?" 낼 수 있는 시간을 거의 다 써요. 오늘부터 시작하는 편이 좋아요.":` 낼 수 있는 시간의 ${Math.round(plan.load*100)}%만 쓰면 돼요.`}</p>}
        {groups.length>0&&<section className="tg-section"><h3>이렇게 나눠 담을게요</h3><ul className="tg-sessions">{groups.map(d=><li key={d}><b>{shortDay(d)}</b><span>{plan.sessions.filter(s=>s.date===d).map(s=><em key={s.start}>{s.start}–{s.end==="00:00"?"24:00":s.end}<small>{timeLabel(s.minutes)}</small></em>)}</span></li>)}</ul><p className="desk-quiet">빈 시간의 60%, 하루 2시간까지만 써요. 다른 일정은 옮기지 않아요.{plan.replaceable.length?" 전에 담아 둔 시간은 이 배치로 바뀌어요.":""}</p></section>}
      </>}
      {!!plan?.replaceable.length&&<button type="button" className="text-link" onClick={()=>{onFlow(null);onPlan(plan.sessions[0]?.date??today);}}>계획표에서 보기</button>}
    </div></Dialog>;
}

function StacksDialog({state,today,busy,onFlow,onSaveGrowth}:Props){
  const tg=growthOf(state),rows=activeStacks(tg),{error,run}=useSaving();
  return <Dialog title="이어 하는 습관" subtitle="이미 하는 일 바로 뒤에 작은 실천을 붙여요." className="save-footer-dialog tg-dialog" onClose={()=>!busy&&onFlow(null)} footer={<Foot error={error}><button type="button" className="button secondary" onClick={()=>onFlow(null)}>닫기</button><button type="button" className="button primary" disabled={busy} onClick={()=>onFlow({kind:"stack"})}><Plus size={15}/>새로 이어 붙이기</button></Foot>}>
    {!rows.length&&<p className="desk-quiet">아직 이어 둔 습관이 없어요.</p>}
    <div className="tg-manage">{rows.map(s=>{const stats=stackStats(state,s,today),gone=s.anchor.kind==="block"&&!state.planner?.blocks.some(b=>b.id===(s.anchor as {id:string}).id);return <article key={s.id}><div><strong>{s.title}</strong><small>{anchorLabel(s.anchor,state)}, {s.minutes}분</small><small>{gone?"기준이 된 일정이 없어졌어요. 다른 것에 이어 주세요.":stats.days?`최근 ${stats.days}번 중 ${stats.done}번 했어요`:"오늘부터 세어요"}</small></div>
      {stats.settled&&!gone&&<p>자리를 잡았어요. 이 뒤에 하나 더 이어 볼 수 있어요.</p>}{stats.struggling&&<p>요즘은 어려웠나 봐요. 더 짧게 하거나 다른 일 뒤로 옮겨 보세요.</p>}
      <div>{stats.struggling&&s.minutes>1&&<button type="button" className="text-link" disabled={busy} onClick={()=>void run(()=>onSaveGrowth(saveStack(tg,{...s,minutes:Math.max(1,Math.floor(s.minutes/2)),changedAt:today}),"절반으로 줄였어요. 오늘부터 다시 세어요."))}>절반으로 줄이기</button>}<button type="button" className="text-link" disabled={busy} onClick={()=>onFlow({kind:"stack",id:s.id})}>고치기</button><button type="button" className="text-link" disabled={busy} onClick={()=>void run(()=>onSaveGrowth(endStack(tg,s.id,today),"그만 이어 하기로 했어요. 지난 기록은 남아 있어요."))}>그만하기</button></div></article>;})}</div>
  </Dialog>;
}

const routineCategory=(r:Routine):Category=>r.category==="move"?"exercise":r.category==="food"?"meal":r.category==="sleep"?"rest":"growth";
function StackDialog({state,today,busy,deadlines,onFlow,onSaveGrowth,id,routine,goalId}:Props&{id?:string;routine?:Routine;goalId?:string}){
  const tg=growthOf(state),old=tg.stacks.find(s=>s.id===id),goals=activeGoals(tg,today),records=humanDocument(state).records;
  const anchors=anchorOptions(state,records,today).filter(o=>!(o.anchor.kind==="stack"&&o.anchor.id===id)),{error,run}=useSaving();
  const oldKey=old&&(old.anchor.kind==="block"||old.anchor.kind==="stack"?`${old.anchor.kind}:${old.anchor.id}`:old.anchor.kind);
  const [v,set]=useState({title:old?.title??routine?.title??"",minutes:String(old?.minutes??Math.max(1,Math.min(60,routine?.minutes??3))),category:old?.category??(routine?routineCategory(routine):"growth") as Category,goalId:old?.goalId??goalId??"",routineId:old?.routineId??routine?.id,anchor:oldKey??anchors[0].key});
  const goal=goals.find(g=>g.id===v.goalId),pressed=deadlinePressure(deadlines),ideas=useMemo(()=>stackSuggestions(state,initialCheckin(state.answers),goal),[state,goal]);
  const submit=(e:FormEvent)=>{e.preventDefault();void run(async()=>{
    const anchor=anchors.find(o=>o.key===v.anchor)?.anchor??old?.anchor;if(!anchor)throw new Error("무엇 다음에 할지 골라주세요.");
    const next:HabitStack={id:old?.id??crypto.randomUUID(),title:v.title,minutes:Number(v.minutes),category:v.category,goalId:v.goalId||undefined,routineId:v.routineId,anchor,createdAt:old?.createdAt??today,done:old?.done??[],changedAt:old&&(v.anchor!==oldKey||Number(v.minutes)!==old.minutes)?today:old?.changedAt};
    await onSaveGrowth(saveStack(tg,next),old?"습관을 고쳤어요.":"습관을 이어 붙였어요. 앞일을 마치면 알려 드려요.");onFlow(null);
  });};
  return <Dialog title={old?"이어 하는 습관 고치기":"습관 이어 붙이기"} subtitle="작을수록 오래 이어져요." className="save-footer-dialog tg-dialog" onClose={()=>!busy&&onFlow(null)} footer={<Foot error={error}><button type="button" className="button secondary" disabled={busy} onClick={()=>onFlow(null)}>취소</button><button type="submit" form="tg-stack" className="button primary" disabled={busy||!v.title.trim()}>{old?"저장":"이어 붙이기"}</button></Foot>}>
    <form id="tg-stack" className="tg-form" onSubmit={submit}>
      <fieldset className="tg-anchors"><legend>무엇 다음에 할까요</legend>{anchors.map(o=><label key={o.key}><input type="radio" name="tg-anchor" checked={v.anchor===o.key} onChange={()=>set({...v,anchor:o.key})}/><span><b>{o.label}</b><small>{o.hint}</small></span></label>)}</fieldset>
      {goals.length>0&&<Select label="분기 목표 (선택)" value={v.goalId} options={{"":"연결하지 않음",...Object.fromEntries(goals.map(g=>[g.id,g.title]))}} onChange={goalId=>{const next=goals.find(g=>g.id===goalId);set({...v,goalId,...(next?{category:next.category}:{})});}}/>}
      {!old&&!routine&&(pressed?<p className="tg-status is-short">마감이 빠듯한 일이 있어서 지금은 새 습관을 권하지 않아요. 직접 적어서 이을 수는 있어요.</p>:ideas.length>0&&<section className="tg-section"><h3>{goal?`‘${goal.title}’에 도움이 되는 추천 루틴`:"가볍게 시작하기 좋은 추천 루틴"}</h3><div className="tg-ideas">{ideas.map(r=><button type="button" key={r.id} aria-pressed={v.routineId===r.id} onClick={()=>set({...v,title:r.title.slice(0,60),minutes:String(Math.max(1,r.minutes)),routineId:r.id,category:goal?.category??routineCategory(r)})}>{r.title}<small>{r.minutes}분</small></button>)}</div></section>)}
      <div className="form-grid"><Input label="이어 할 일" required value={v.title} placeholder="예: 단어 5개 보기" onChange={title=>set({...v,title:title.slice(0,60),routineId:routine?.title===title?routine.id:undefined})}/><Input label="걸리는 시간 (분)" required type="number" min={1} max={60} value={v.minutes} onChange={minutes=>set({...v,minutes})}/></div>
      {!old&&<p className="desk-quiet">{anchors.find(o=>o.key===v.anchor)?.label}에 <b>{v.title||"작은 실천"}</b>, {v.minutes||"?"}분.</p>}
    </form></Dialog>;
}

const steps=["한 주 보기","빈 기록","목표","한 줄","다음 주"];
function ReviewDialog({state,pet,today,minute,busy,deadlines,onFlow,onSaveGrowth,onSavePlanner,onPlan}:Props){
  const tg=growthOf(state),[period]=useState(()=>reviewPeriod(tg,today,minute)),again=period.reviewedToday?period.last:undefined,from=again?.from??period.from;
  const s=useMemo(()=>reviewSummary(state,from,today,today,pet,minute),[state,from,today,pet,minute]),{error,run}=useSaving();
  const [step,setStep]=useState(0),[note,setNote]=useState(again?.note??""),[focus,setFocus]=useState(again?.focus??"");
  const max=Math.max(60,...s.days.map(d=>d.minutes)),next=deadlines.filter(d=>d.due>today&&d.due<=addDate(today,7)),last=step===steps.length-1;
  const mark=(block:PlannerBlock,date:string,status:"done"|"skipped")=>run(()=>onSavePlanner(recordOccurrence(state.planner!,block,date,status,today),{message:status==="done"?"했다고 표시했어요. 시간은 더하지 않았어요.":"못 한 일정으로 표시했어요."}));
  const finish=()=>run(async()=>{await onSaveGrowth(closeWeek(tg,s,note,focus,new Date(),crypto.randomUUID()),"한 주를 마무리했어요. 수고했어요.");onFlow(null);});
  const body=[
    <section key="0" className="tg-section"><p className="tg-lead">{s.actual?<>{timeLabel(s.actual)}을 기록했어요.</>:"이번 주에는 시간을 적은 기록이 없어요."}</p><dl className="desk-facts"><div><dt>계획한 시간</dt><dd>{timeLabel(s.planned)}</dd></div><div><dt>기록한 날</dt><dd>{s.recordedDays}일</dd></div><div><dt>끝낸 할 일</dt><dd>{s.doneTodos}개</dd></div></dl>
      <div className="tg-week" aria-hidden="true">{s.days.map(d=><span key={d.date}><i style={{height:`${d.minutes/max*100}%`}}/><small>{weekdayNames[weekday(d.date)]}</small></span>)}</div>{s.best?.minutes>0&&<p className="desk-quiet">가장 많이 채운 날은 {shortDay(s.best.date)}, {timeLabel(s.best.minutes)}이에요.</p>}</section>,
    <section key="1" className="tg-section">{s.open.length?<><p>아직 표시하지 않은 일정이 {s.open.length}개 있어요. 기억나는 것만 골라도 괜찮아요.</p><ul className="tg-open">{s.open.slice(0,20).map(({block,date})=><li key={`${block.id}:${date}`}><span><b>{block.title}</b><small>{shortDay(date)} {block.start}–{block.end}</small></span><button type="button" className="text-link" disabled={busy} aria-label={`${block.title} ${shortDay(date)} 했어요`} onClick={()=>void mark(block,date,"done")}>했어요</button><button type="button" className="text-link" disabled={busy} aria-label={`${block.title} ${shortDay(date)} 못 했어요`} onClick={()=>void mark(block,date,"skipped")}>못 했어요</button></li>)}</ul></>:<p className="tg-lead">빈 기록이 없어요.</p>}</section>,
    <section key="2" className="tg-section">{s.goals.length?<ul className="tg-open">{s.goals.map(({goal,minutes})=><li key={goal.id}><span><b>{goal.title}</b><small>이번 주 {timeLabel(minutes)}{goal.weeklyMinutes?`, 정한 시간 ${timeLabel(goal.weeklyMinutes)}`:""}</small></span>{goal.metric&&!goal.closedAt&&<MetricQuick goal={goal} busy={busy} onSave={n=>run(()=>onSaveGrowth(saveGoal(tg,recordMetric(goal,today,n)),"수치를 기록했어요."))}/>}{goal.milestones.filter(m=>!m.doneAt&&m.due<=addDate(today,7)).map(m=><label key={m.id} className="check-choice"><input type="checkbox" disabled={busy} checked={false} onChange={()=>void run(()=>onSaveGrowth(saveGoal(tg,{...goal,milestones:goal.milestones.map(x=>x.id===m.id?{...x,doneAt:today}:x)}),"마일스톤을 이뤘어요!"))}/>{m.title}, {dday(m.due,today)}</label>)}</li>)}</ul>:<><p>아직 분기 목표가 없어요. 목표를 정하면 들인 시간을 모아 볼 수 있어요.</p><button type="button" className="text-link" onClick={()=>onFlow({kind:"goal"})}>목표 정하기</button></>}
      {s.stacks.length>0&&<><h3>이어 한 습관</h3><dl className="desk-facts">{s.stacks.map(x=><div key={x.stack.id}><dt>{x.stack.title}</dt><dd>{x.due}번 중 {x.done}번</dd></div>)}</dl></>}</section>,
    <section key="3" className="tg-section"><div className="field"><label htmlFor="tg-note">이번 주를 한 줄로 남긴다면 (선택)</label><textarea id="tg-note" rows={3} maxLength={300} value={note} placeholder="예: 아침에 시작한 날이 잘 풀렸다" onChange={e=>setNote(e.target.value)}/></div></section>,
    <section key="4" className="tg-section"><Input label="다음 주에 가장 챙기고 싶은 것 (선택)" value={focus} placeholder="예: 발표 자료 끝내기" onChange={x=>setFocus(x.slice(0,100))}/>{next.length>0?<><h3>다음 주 마감</h3><ul className="tg-open">{next.map(d=><li key={d.id}><span><b>{d.title}</b><small>{shortDay(d.due)}, {d.kind==="milestone"?"마일스톤":d.ready?"계획에 담았어요":"아직 시간을 정하지 않았어요"}</small></span></li>)}</ul>{next.some(d=>d.kind==="todo"&&!d.ready)&&<p className="desk-quiet">마무리한 뒤 마감 목록에서 시간을 나눠 담을 수 있어요.</p>}</>:<p className="desk-quiet">다음 주에 정해진 마감은 없어요.</p>}<button type="button" className="text-link" disabled={busy} onClick={()=>void run(async()=>{await finish();onPlan(addDate(today,1));})}>마무리하고 다음 주 계획표 열기</button></section>,
  ][step];
  return <Dialog title={steps[step]} subtitle={`한 주 마무리 ${step+1}/${steps.length}, ${shortDay(from)}부터 오늘까지`} resetKey={step} className="save-footer-dialog tg-dialog" onClose={()=>!busy&&onFlow(null)} footer={<Foot error={error}>{step>0&&<button type="button" className="button secondary" disabled={busy} onClick={()=>setStep(step-1)}>이전</button>}{!last&&<button type="button" className="text-link" disabled={busy} onClick={()=>void finish()}>여기서 마무리</button>}<button type="button" className="button primary" disabled={busy} onClick={()=>last?void finish():setStep(step+1)}>{last?<>한 주 마무리<Check size={15}/></>:"다음"}</button></Foot>}>
    <div className="tg-steps" aria-hidden="true">{steps.map((x,i)=><i key={x} className={i<=step?"is-on":""}/>)}</div>{body}
    {step===0&&<details className="tg-settings"><summary>리뷰하는 날 바꾸기</summary><ReviewSettings state={state} busy={busy} onSaveGrowth={onSaveGrowth}/></details>}
    {step===0&&tg.reviews.length>0&&<details className="tg-settings"><summary>지난 리뷰 {tg.reviews.length}개</summary><ul className="tg-open">{[...tg.reviews].reverse().slice(0,12).map(r=><li key={r.id}><span><b>{shortDay(r.from)}부터 {shortDay(r.until)}</b><small>{timeLabel(r.actualMinutes)}, 할 일 {r.doneTodos}개{r.note?`. ${r.note}`:""}{r.focus?`. 다음 주: ${r.focus}`:""}</small></span></li>)}</ul></details>}
  </Dialog>;
}
function MetricQuick({goal,busy,onSave}:{goal:QuarterGoal;busy:boolean;onSave:(n:number)=>void}){
  const [value,setValue]=useState("");
  return <form className="tg-quick" onSubmit={e=>{e.preventDefault();if(value!==""){onSave(Number(value));setValue("");}}}><input type="number" step="any" aria-label={`${goal.title} ${goal.metric!.label}`} placeholder={`${goal.metric!.label} ${goal.metric!.values.at(-1)?.value??goal.metric!.start}`} value={value} onChange={e=>setValue(e.target.value)}/><button className="text-link" disabled={busy||value===""}>적기</button></form>;
}
export function ReviewSettings({state,busy,onSaveGrowth}:Pick<Props,"state"|"busy"|"onSaveGrowth">){
  const tg=growthOf(state),{error,run}=useSaving();
  return <div className="form-grid"><Select label="한 주를 마무리할 요일" value={String(tg.review.weekday)} options={Object.fromEntries([1,2,3,4,5,6,0].map(n=>[n,`${weekdayNames[n]}요일`]))} onChange={x=>{if(!busy)void run(()=>onSaveGrowth({...tg,review:{...tg.review,weekday:Number(x)}},"리뷰하는 날을 바꿨어요."));}}/><Select label="이 시각부터 보여 주기" value={tg.review.time} options={Object.fromEntries([...new Set([tg.review.time,"09:00","12:00","18:00","20:00","21:00","22:00"])].sort().map(t=>[t,t]))} onChange={time=>{if(!busy)void run(()=>onSaveGrowth({...tg,review:{...tg.review,time}},"리뷰 시각을 바꿨어요."));}}/>{error&&<p className="form-error" role="alert">{error}</p>}</div>;
}

function CloseDialog({state,pet,today,busy,onFlow,onSaveGrowth,quarter}:Props&{quarter:string}){
  const v=useMemo(()=>quarterView(state,quarter,today,pet),[state,quarter,today,pet]),{error,run}=useSaving(),[carry,setCarry]=useState(()=>v.goals.filter(g=>g.milestonesDone<g.goal.milestones.length||g.metric&&g.metric.progress<1).map(g=>g.goal.id));
  return <Dialog title={`${quarterLabel(quarter)} 마감`} subtitle="결과를 남기고, 더 하고 싶은 목표만 다음 분기로 가져가요." className="save-footer-dialog tg-dialog" onClose={()=>!busy&&onFlow(null)} footer={<Foot error={error}><button type="button" className="button secondary" disabled={busy} onClick={()=>onFlow(null)}>취소</button><button type="button" className="button primary" disabled={busy} onClick={()=>void run(async()=>{await onSaveGrowth(closeQuarter(state,v,carry,new Date(),()=>crypto.randomUUID()),"분기를 마감했어요.");onFlow(null);})}>마감하기</button></Foot>}>
    <p className="tg-lead">{timeLabel(v.minutes)}을 들였고, 마일스톤 {v.milestonesDone}개를 이뤘어요.</p>
    <div className="tg-form">{v.goals.map(g=><label className="check-choice" key={g.goal.id}><input type="checkbox" checked={carry.includes(g.goal.id)} onChange={e=>setCarry(e.target.checked?[...carry,g.goal.id]:carry.filter(x=>x!==g.goal.id))}/><span><b>{g.goal.title}</b><br/><small>{timeLabel(g.minutes)}{g.metric?`, ${g.metric.label} ${g.metric.start}에서 ${g.metric.latest}${g.metric.unit}`:""}. {quarterLabel(moveQuarter(quarter,1))}에도 이어 갈래요</small></span></label>)}</div>
  </Dialog>;
}
