"use client";
import { useEffect,useRef,useState } from "react";
import { CalendarDays,Check,ClipboardList,ListChecks,Palette,Plus,Settings2,Star,Trash2 } from "lucide-react";
import { todoExecutionTotals } from "@/lib/planner-actual";
import type { PetExecution } from "@/lib/pet-model";
import { plannerSwatch } from "@/lib/planner-colors";
import { MAX_TODO_MINUTES,plannerCategories,plannerTodoSchema,type Planner,type PlannerTodo,type PlannerBlock } from "@/lib/planner-model";
import { upsertTodo,toggleTodo,removeTodo,todosForDate } from "@/lib/planner-todos";
import { createPlannerDragPreview } from "@/lib/planner-drag-preview";
import { Dialog,Input,Select } from "./forms";
import type { PlannerChange } from "@/lib/planner-removal";
import { activeGoals } from "@/lib/time-growth";
import { useTimeGrowth } from "./time-growth-context";

type Props={executionRecords?:PetExecution[];planner:Planner;date:string;busy:boolean;compact?:boolean;onTodoChecked?:()=>void;onRecordTodo?:(todo:PlannerTodo,date:string)=>void;onSave:(p:Planner,change?:PlannerChange)=>Promise<void>;onPlace?:(t:PlannerTodo)=>void;onDrag?:(id:string|null,x?:number,y?:number)=>void;onPointerStart?:(id:string,x:number,y:number)=>void;onOpenSchedule?:(b:PlannerBlock)=>void;onPlan?:()=>void};
export function PlannerTodos({executionRecords=[],planner,date,busy,compact=false,onTodoChecked,onRecordTodo,onSave,onPlace,onDrag,onPointerStart,onOpenSchedule,onPlan}:Props){
  const [title,setTitle]=useState(""),[editing,setEditing]=useState<PlannerTodo|null>(null),[filter,setFilter]=useState("day"),[error,setError]=useState(""),[showDone,setShowDone]=useState(false);
  const totals=todoExecutionTotals(executionRecords,planner);
  const all=planner.todos??[],day=todosForDate(planner,date);
  const filtered=(filter==="all"?all:filter==="unplaced"?all.filter(t=>!planner.blocks.some(b=>b.todoId===t.id)):day);
  const visible=filtered.filter(t=>showDone||t.status!=="done"),rows=compact?visible.slice(0,5):visible;
  const draft=()=>plannerTodoSchema.parse({id:crypto.randomUUID(),title:title.trim()||"새 To-do",todayDate:date});
  const perform=async(action:()=>Promise<void>)=>{try{setError("");await action();}catch(e){setError((e as Error).message);}};
  const add=async()=>{if(!title.trim())return;const todo=plannerTodoSchema.parse({...draft(),title:title.trim()});await onSave(upsertTodo(planner,todo));setTitle("");};
  return <section className={`planner-todos ${compact?"is-compact":""}`} aria-label="To-do 목록">
    <header><div><span className="eyebrow">TO-DO</span><h3>{compact?"오늘의 To-do":"To-do"}</h3></div><span>{day.filter(t=>t.status==="done").length}/{day.length} 완료</span></header>
    <form className="todo-quick-add" onSubmit={e=>{e.preventDefault();void perform(add);}}><label className="sr-only" htmlFor={compact?"home-todo-title":"planner-todo-title"}>새 To-do 제목</label><input id={compact?"home-todo-title":"planner-todo-title"} value={title} maxLength={60} disabled={busy} placeholder="To-do를 입력하고 Enter" onChange={e=>setTitle(e.target.value)}/><button type="submit" className="icon-button" disabled={busy||!title.trim()} aria-label="To-do 추가"><Plus size={18}/></button></form>
    <button type="button" className="text-link todo-new-details" disabled={busy} onClick={()=>setEditing(draft())}>새 To-do 세부 설정</button>
    {!compact&&<div className="todo-filters" role="group" aria-label="To-do 보기">{Object.entries({day:"선택한 날",unplaced:"시간 미정",all:"전체"}).map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}</div>}
    <div className="todo-list">{rows.map(t=><TodoRow summary={totals.get(t.id)} key={t.id} todo={t} busy={busy} onToggle={()=>{void perform(async()=>{await onSave(toggleTodo(planner,t.id));if(t.status!=="done")onTodoChecked?.();});}} onDetails={()=>setEditing(t)} onRecord={onRecordTodo?()=>onRecordTodo(t,date):undefined} onDrag={onDrag} onPointerStart={onPointerStart}/>)}</div>
    {!rows.length&&<p className="todo-empty">{all.length?"이 목록에 남은 To-do가 없어요.":"제목만 적어서 가볍게 시작해요."}</p>}
    <button className="text-link todo-show-done" type="button" onClick={()=>setShowDone(!showDone)}>{showDone?"완료한 To-do 접기":"완료한 To-do 보기"}</button>
    {onPlan&&<button className="text-link" type="button" onClick={onPlan}>계획표에서 To-do·시간 관리하기{visible.length>5?` · 나머지 ${visible.length-5}개`:""}</button>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    {editing&&<PlannerTodoEditor key={editing.id} todo={editing} planner={planner} date={date} busy={busy}
      onClose={()=>{if(!busy)setEditing(null);}} onSaved={()=>{setTitle("");setEditing(null);}}
      onSave={onSave} onPlace={onPlace}
      onOpenSchedule={onOpenSchedule?b=>{setEditing(null);onOpenSchedule(b);}:undefined} onPlan={onPlan}/>}
  </section>;
}

type EditorProps=Pick<Props,"planner"|"date"|"busy"|"onSave"|"onPlace"|"onOpenSchedule"|"onPlan">&{
  todo:PlannerTodo;onClose:()=>void;onSaved:()=>void;quick?:boolean;
};

export function PlannerTodoEditor({todo,planner,date,busy,onClose,onSaved,onSave,onPlace,onOpenSchedule,onPlan,quick}:EditorProps){
  const save=async(value:PlannerTodo,linked:string[])=>{
    const next=upsertTodo(planner,value);
    const blocks=next.blocks.map(block=>{
      if(linked.includes(block.id)&&(!block.todoId||block.todoId===value.id))return {...block,todoId:value.id};
      return block.todoId===value.id?{...block,todoId:undefined}:block;
    });
    await onSave({...next,blocks});
    onSaved();
  };
  const remove=async(removeSchedules:boolean)=>{
    const ids=planner.blocks.filter(block=>block.todoId===todo.id).map(block=>block.id);
    await onSave(removeTodo(planner,todo.id,removeSchedules),{removed:todo.title,message:"To-do를 삭제했어요.",...(removeSchedules?{remove:{scope:"all",date,blockIds:ids,templateIds:[],removeLibrary:false}}:{})});
    onSaved();
  };
  return <TodoDetails todo={todo} planner={planner} date={date} busy={busy} quick={quick} onClose={onClose} onSave={save} onDelete={remove}
    onPlace={onPlace?async(value,linked)=>{await save(value,linked);onPlace(value);}:undefined}
    onOpenSchedule={onOpenSchedule} onPlan={onPlan}/>;
}

function TodoRow({summary,todo:t,busy,onToggle,onDetails,onRecord,onDrag,onPointerStart}:{summary?:{minutes:number;count:number};todo:PlannerTodo;busy:boolean;onToggle:()=>void;onDetails:()=>void;onRecord?:()=>void;onDrag?: (id:string|null,x?:number,y?:number)=>void;onPointerStart?:(id:string,x:number,y:number)=>void}){
  const preview=useRef<HTMLElement|null>(null);
  useEffect(()=>()=>preview.current?.remove(),[]);
  return <article className={`todo-row ${t.status==="done"?"is-done":""}`} draggable={!busy&&!!onDrag} onPointerDown={e=>{if(e.button===0&&!busy&&!(e.target as HTMLElement).closest("button,input"))onPointerStart?.(t.id,e.clientX,e.clientY);}} onDragStart={e=>{if(!onDrag)return;preview.current?.remove();preview.current=createPlannerDragPreview(e.currentTarget,t.title);e.dataTransfer.setData("application/x-routinefit-todo",t.id);e.dataTransfer.effectAllowed="copy";e.dataTransfer.setDragImage(preview.current,40,12);onDrag(t.id);}} onDragEnd={e=>{preview.current?.remove();preview.current=null;onDrag?.(null,e.clientX,e.clientY);}}>
    <button className="todo-check" type="button" disabled={busy} aria-pressed={t.status==="done"} aria-label={`${t.title} To-do ${t.status==="done"?"완료 취소":"완료"}`} onClick={onToggle}><span>{t.status==="done"?<Check size={15}/>:null}</span></button><button type="button" className="todo-title" disabled={busy} aria-label={`${t.title} 수정`} onClick={onDetails}>{t.title}{summary&&<small className="todo-actual-total">실제 {Math.round(summary.minutes)}분 · {summary.count}회</small>}</button>{onRecord&&<button className="text-link" type="button" disabled={busy} aria-label={`${t.title} 실제 시간`} onClick={onRecord}>실제 시간</button>}<button className="text-link" type="button" disabled={busy} aria-label={`${t.title} 세부 설정`} onClick={onDetails}>세부 설정</button>
  </article>;
}

function TodoDetails({todo,planner,date,busy,quick,onClose,onSave,onDelete,onPlace,onOpenSchedule,onPlan}:{todo:PlannerTodo;planner:Planner;date:string;busy:boolean;quick?:boolean;onClose:()=>void;onSave:(t:PlannerTodo,ids:string[])=>Promise<void>;onDelete:(removeSchedules:boolean)=>Promise<void>;onPlace?:(t:PlannerTodo,ids:string[])=>Promise<void>;onOpenSchedule?:(b:PlannerBlock)=>void;onPlan?:()=>void}){
  const [v,set]=useState(todo),[linked,setLinked]=useState(planner.blocks.filter(b=>b.todoId===todo.id).map(b=>b.id)),[line,setLine]=useState(""),[error,setError]=useState(""),[deleting,setDeleting]=useState(false);
  const existing=planner.todos?.some(t=>t.id===todo.id),update=(patch:Partial<PlannerTodo>)=>set(old=>({...old,...patch}));
  const [discard,setDiscard]=useState(false),tools=useTimeGrowth(),goals=tools?activeGoals(tools.growth,tools.today):[],goal=goals.find(g=>g.id===v.goalId);
  const dirty=JSON.stringify(v)!==JSON.stringify(todo)||JSON.stringify(linked)!==JSON.stringify(planner.blocks.filter(b=>b.todoId===todo.id).map(b=>b.id));
  const close=()=>{if(busy)return;if(dirty)setDiscard(true);else onClose();};
  const perform=async(action:(t:PlannerTodo)=>Promise<void>)=>{const parsed=plannerTodoSchema.safeParse(v);if(!parsed.success){setError(parsed.error.issues[0].message);return;}try{setError("");await action(parsed.data);}catch(e){setError((e as Error).message);}};
  const addLine=()=>{if(line.trim()&&v.checklist.length<30){update({checklist:[...v.checklist,{id:crypto.randomUUID(),text:line.trim(),done:false}]});setLine("");}};
  const [panel,setPanel]=useState<"dates"|"category"|"notes"|"checklist"|"settings"|null>(null);
  const show=(id:typeof panel)=>!quick||panel===id;
  const choose=(id:NonNullable<typeof panel>)=>setPanel(active=>active===id?null:id);
  const dateLabel=v.period?`${v.period.start.slice(5)} ~ ${v.period.end.slice(5)}`:v.todayDate?.slice(5)??"날짜 미정";
  const footer=<div className="dialog-actions">{existing&&<button type="button" className="button danger" disabled={busy} aria-haspopup="dialog" aria-expanded={deleting} onClick={()=>setDeleting(true)}>삭제</button>}<button type="button" className="button secondary" disabled={busy} onClick={close}>취소</button><button type="submit" form="todo-save-form" className="button primary" disabled={busy||!v.title.trim()||(existing&&!dirty)}>{busy?"저장 중…":quick?"추가":"To-do 저장"}</button></div>;
  return <Dialog title={quick?"To-do 추가":"To-do 세부 설정"} onClose={close} className="todo-editor-dialog save-footer-dialog" footer={footer}><form id="todo-save-form" className="todo-editor" onSubmit={e=>{e.preventDefault();void perform(t=>onSave(t,linked));}}>
    <Input label="To-do 제목" placeholder="To-do를 입력하세요" required value={v.title} onChange={title=>update({title:title.slice(0,60)})}/>
    {quick&&<div className="todo-editor-tools" role="group" aria-label="To-do 선택 설정">
      <button type="button" aria-expanded={panel==="dates"} onClick={()=>choose("dates")}><CalendarDays size={15}/>{dateLabel}</button>
      <button type="button" aria-expanded={panel==="category"} onClick={()=>choose("category")}><Palette size={15}/>{v.category?plannerCategories[v.category]:"카테고리"}</button>
      <button type="button" aria-expanded={panel==="notes"} onClick={()=>choose("notes")}><ClipboardList size={15}/>메모</button>
      <button type="button" aria-expanded={panel==="checklist"} onClick={()=>choose("checklist")}><ListChecks size={15}/>체크리스트</button>
      <button type="button" aria-expanded={panel==="settings"} onClick={()=>choose("settings")}><Settings2 size={15}/>세부 설정</button>
    </div>}
    {show("dates")&&<div className="form-grid todo-editor-fields">
      <Select label="날짜 방식" value={v.period?"period":v.todayDate?"day":"none"} options={{day:"하루",period:"기간",none:"날짜 미정"}} onChange={kind=>{
        const start=v.period?.start??v.todayDate??date;
        update({todayDate:kind==="day"?start:undefined,period:kind==="period"?{start,end:v.period?.end??start}:undefined});
      }}/>
      {v.period?<><Input label="시작일" type="date" value={v.period.start} onChange={start=>update({period:{start,end:v.period!.end}})}/><Input label="마지막 날" type="date" value={v.period.end} onChange={end=>update({period:{start:v.period!.start,end}})}/></>:v.todayDate!==undefined&&<Input label="To-do 날짜" type="date" value={v.todayDate} onChange={todayDate=>update({todayDate})}/>}
    </div>}
    {show("category")&&<div className="todo-editor-fields">
      <span className="todo-field-title">카테고리</span>
      <div className="todo-category-options" role="group" aria-label="To-do 카테고리">
        {Object.entries(plannerCategories).map(([id,label])=>{const category=id as keyof typeof plannerCategories;return <button key={id} type="button" style={plannerSwatch(category,1,planner.categoryColors)} aria-pressed={v.category===category} onClick={()=>update({category:v.category===category?undefined:category})}><i/>{label}</button>;})}
      </div>
      <label className="todo-important"><input type="checkbox" checked={v.important??false} onChange={e=>update({important:e.target.checked})}/><Star size={15}/>중요한 To-do</label>
    </div>}
    {show("settings")&&<div className="form-grid todo-editor-fields">
      <Input label="마감일 (선택)" type="date" value={v.dueDate??""} onChange={dueDate=>update({dueDate:dueDate||undefined,...(dueDate?{}:{dueTime:undefined})})}/>
      {v.dueDate&&<Input label="마감 시각 (선택)" type="time" value={v.dueTime??""} onChange={dueTime=>update({dueTime:dueTime||undefined})}/>}
      {goals.length>0&&<Select label="분기 목표 (선택)" value={goal?.id??""} options={{"":"연결하지 않음",...Object.fromEntries(goals.map(g=>[g.id,g.title]))}} onChange={goalId=>update({goalId:goalId||undefined,milestoneId:undefined})}/>}
      {goal&&goal.milestones.length>0&&<Select label="마일스톤 (선택)" value={v.milestoneId??""} options={{"":"고르지 않음",...Object.fromEntries(goal.milestones.map(m=>[m.id,m.title]))}} onChange={milestoneId=>update({milestoneId:milestoneId||undefined})}/>}
      <Select label="예상 정신적 부담 (선택)" value={String(v.mental??"")} options={{"":"미입력",1:"1",2:"2",3:"3",4:"4",5:"5"}} onChange={value=>update({mental:value?Number(value):undefined})}/>
      <Select label="예상 육체적 피로 (선택)" value={String(v.physical??"")} options={{"":"미입력",1:"1",2:"2",3:"3",4:"4",5:"5"}} onChange={value=>update({physical:value?Number(value):undefined})}/>
      <Input label="예상 소요 시간 (분, 선택)" type="number" min={5} max={MAX_TODO_MINUTES} value={v.estimate??""} hint="실제 수행 시간과 별도로 보관해요." onChange={n=>update({estimate:n?Number(n):undefined})}/>
      <div className="form-span"><Input label="장소 (선택)" value={v.location} onChange={location=>update({location:location.slice(0,100)})}/></div>
    </div>}
    {show("notes")&&<div className="field todo-editor-fields"><label>메모 (선택)<textarea rows={3} maxLength={1000} value={v.notes} onChange={e=>update({notes:e.target.value})}/></label></div>}
    {show("checklist")&&<section className="todo-detail-section"><h3>체크리스트</h3>{v.checklist.map(item=><div className="todo-checklist-row" key={item.id}><label><input type="checkbox" checked={item.done} onChange={e=>update({checklist:v.checklist.map(x=>x.id===item.id?{...x,done:e.target.checked}:x)})}/>{item.text}</label><button type="button" className="icon-button" aria-label={`${item.text} 체크리스트 항목 삭제`} onClick={()=>update({checklist:v.checklist.filter(x=>x.id!==item.id)})}><Trash2 size={14}/></button></div>)}<div className="todo-checklist-add" onKeyDown={e=>{if(e.key==="Enter"&&!e.nativeEvent.isComposing&&e.target instanceof HTMLInputElement){e.preventDefault();addLine();}}}><Input label="체크리스트 항목" value={line} onChange={x=>setLine(x.slice(0,100))}/><button type="button" className="button secondary" disabled={!line.trim()||v.checklist.length>=30} onClick={addLine}>추가</button></div></section>}
    {show("settings")&&<section className="todo-detail-section"><h3>일정에 배치하기</h3><p>한 To-do를 여러 시간대로 나눠서 배치할 수 있어요.</p>{tools&&existing&&todo.dueDate&&todo.status!=="done"&&<button type="button" className="button secondary" disabled={busy||dirty} title={dirty?"바꾼 내용을 먼저 저장해주세요":undefined} onClick={()=>{onClose();tools.open({kind:"backplan",todoId:todo.id});}}>마감 전까지 나눠 담기</button>}{onPlace?<button type="button" className="button secondary" disabled={busy||!v.title.trim()} onClick={()=>void perform(t=>onPlace(t,linked))}>저장하고 시간 정하기</button>:onPlan?<button type="button" className="button secondary" onClick={()=>{onClose();onPlan();}}>계획표에서 시간 정하기</button>:null}
      {planner.blocks.filter(b=>b.todoId===todo.id).map(b=><div className="todo-linked-row" key={b.id}><span>{b.title} · {b.start}–{b.end} · {b.kind==="fixed"?"매주 반복":b.date}</span>{onOpenSchedule&&<button type="button" className="text-link" disabled={busy} onClick={()=>onOpenSchedule(b)}>일정 열기</button>}</div>)}
      <details><summary>기존 일정 연결·해제</summary>{planner.blocks.length?planner.blocks.map(b=><label className="check-choice todo-link-choice" key={b.id}><input type="checkbox" checked={linked.includes(b.id)} disabled={!!b.todoId&&b.todoId!==todo.id} onChange={e=>setLinked(old=>e.target.checked?[...old,b.id]:old.filter(id=>id!==b.id))}/>{b.title} · {b.start}–{b.end}{b.todoId&&b.todoId!==todo.id?" · 다른 To-do에 연결됨":""}</label>):<p>등록된 일정이 없어요.</p>}</details>
    </section>}
    {deleting&&<TodoDeleteDialog title={todo.title} linkedCount={planner.blocks.filter(b=>b.todoId===todo.id).length} busy={busy} onClose={()=>setDeleting(false)} onDelete={onDelete}/>}
    {error&&<p className="form-error" role="alert">{error}</p>}{discard&&<p role="alert">변경사항을 버릴까요? <button type="button" className="text-link" onClick={()=>setDiscard(false)}>계속 수정</button> <button type="button" className="text-link" onClick={onClose}>변경사항 버리기</button></p>}
  </form></Dialog>;
}

export function TodoDeleteDialog({title,linkedCount,busy,onClose,onDelete}:{title:string;linkedCount:number;busy:boolean;onClose:()=>void;onDelete:(removeSchedules:boolean)=>Promise<void>}){
  const [removeSchedules,setRemoveSchedules]=useState(false),[removing,setRemoving]=useState(false),[error,setError]=useState("");
  const pending=busy||removing;
  const confirm=async()=>{if(pending)return;setRemoving(true);setError("");try{await onDelete(linkedCount>0&&removeSchedules);}catch(e){setError((e as Error).message);}finally{setRemoving(false);}};
  const close=()=>{if(!pending)onClose();};
  return <Dialog title="To-do를 삭제할까요?" subtitle="삭제할 항목과 연결된 일정을 확인해주세요." className="todo-delete-confirm save-footer-dialog" onClose={close} footer={<div className="dialog-actions"><button type="button" className="button secondary" disabled={pending} onClick={close}>취소</button><button type="button" className="button danger" disabled={pending} onClick={()=>void confirm()}>{pending?"삭제 중…":removeSchedules&&linkedCount>0?"To-do와 연결 일정 삭제":linkedCount>0?"To-do만 삭제":"To-do 삭제"}</button></div>}>
    <p><strong>{title}</strong></p><p>삭제한 To-do는 목록에서 사라져요. 이미 남긴 실제 수행·성장 기록은 보존해요.</p>
    {linkedCount>0?<><label className="check-choice"><input type="checkbox" checked={removeSchedules} disabled={pending} onChange={e=>setRemoveSchedules(e.target.checked)}/>연결된 예정 일정 {linkedCount}개도 함께 삭제</label><p className="muted">선택하지 않으면 To-do만 삭제하고, 연결된 일정은 계획표에 그대로 남겨요.</p></>:<p className="muted">연결된 일정이 없어 이 To-do만 삭제해요.</p>}
    {error&&<p className="form-error" role="alert">{error}</p>}
  </Dialog>;
}
