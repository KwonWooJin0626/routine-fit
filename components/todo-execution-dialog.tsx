"use client";
import { useState } from "react";
import { Dialog,Input,Select } from "./forms";
import { localDate,toMinutes,toTime,type AppState } from "@/lib/model";
import { addDate } from "@/lib/planner";
import { plannerCategories,type PlannerBlock } from "@/lib/planner-model";
import { blockEffect,koreanInput,inputISO } from "@/lib/pet-guidance";
import type { PetCommand,PetExecution,PetSource } from "@/lib/pet-model";

export type TodoExecutionDraft={date:string;start?:string;end?:string;todoId?:string;record?:PetExecution;quick?:boolean};
export function TodoExecutionDialog({app,draft,busy,onSave,onClose}:{app:AppState;draft:TodoExecutionDraft;busy:boolean;onSave:(command:PetCommand)=>Promise<void>;onClose:()=>void}){
 const old=draft.record,source=old?.sources.find(s=>s.kind==="todo"&&s.sessionId),todos=app.planner?.todos??[];
 const [todoId,setTodoId]=useState(source?.id??draft.todoId??todos[0]?.id??"new"),[newId]=useState(()=>crypto.randomUUID()),[sessionId]=useState(()=>crypto.randomUUID());
 const initialEnd=old?koreanInput(old.end):`${draft.date}T${draft.end??(draft.date===localDate()?koreanInput(new Date().toISOString()).slice(11):"18:00")}`;
 const [date,setDate]=useState(old?koreanInput(old.type==="meal"&&old.mealMinutes?new Date(Date.parse(old.end)-old.mealMinutes*60000).toISOString():old.start).slice(0,10):draft.date);
 const [start,setStart]=useState(old?koreanInput(old.type==="meal"&&old.mealMinutes?new Date(Date.parse(old.end)-old.mealMinutes*60000).toISOString():old.start).slice(11):draft.start??"14:00");
 const [end,setEnd]=useState(initialEnd.slice(11)),[anchor,setAnchor]=useState<"start"|"end">("end"),[duration,setDuration]=useState(30),[anchorTime,setAnchorTime]=useState(initialEnd.slice(11));
 const [title,setTitle]=useState(""),[category,setCategory]=useState<PlannerBlock["category"]>("task"),[complete,setComplete]=useState(todos.find(t=>t.id===(source?.id??draft.todoId??todos[0]?.id))?.status==="done");
 const [fullness,setFullness]=useState<30|60|80|undefined>(old?.fullness),[error,setError]=useState("");
 const todo=todos.find(t=>t.id===todoId),type=old?.type??blockEffect({category:todo?.category??category} as PlannerBlock);
 const range=()=>{
  if(draft.quick){const at=Date.parse(inputISO(`${date}T${anchorTime}`));return {start:new Date(anchor==="end"?at-duration*60000:at).toISOString(),end:new Date(anchor==="end"?at:at+duration*60000).toISOString()};}
  return {start:inputISO(`${date}T${start}`),end:inputISO(`${end<start?addDate(date,1):date}T${end}`)};
 };
 let preview="시각을 선택해주세요",elapsed=0;try{const r=range();elapsed=Math.round((Date.parse(r.end)-Date.parse(r.start))/60000);if(elapsed>0)preview=`${koreanInput(r.start).slice(11)}–${koreanInput(r.end).slice(11)}${localDate(new Date(r.start))!==localDate(new Date(r.end))?" · 날짜 넘김":""}`;}catch{}
 const save=async()=>{try{setError("");const r=range();if(elapsed<=0||elapsed>1440)throw Error("시작과 종료 시각을 확인해주세요. 최대 24시간까지 기록할 수 있어요.");if(Date.parse(r.end)>Date.now())throw Error("아직 지나지 않은 시간이에요. 실제로 끝낸 시간으로 선택해주세요.");if(todoId==="new"&&title.trim().length>60)throw Error("To-do 이름은 60자 이내로 입력해주세요.");if(todoId==="new"&&!title.trim())throw Error("새 To-do 이름을 입력해주세요.");if(type==="meal"&&elapsed>180)throw Error("식사 시간은 최대 3시간까지 기록할 수 있어요.");if(type==="meal"&&!fullness)throw Error("식사량을 선택해주세요.");
   const actualSource:PetSource=source??{kind:"todo",id:todoId==="new"?newId:todoId,date:localDate(new Date(r.start)),sessionId};
   const record={title:old?.title??todo?.title??title.trim(),type,...(type==="meal"?{start:r.end,end:r.end,mealMinutes:elapsed,fullness}:r),intensity:old?.intensity??"moderate" as const,source:actualSource,status:"done" as const,todoComplete:complete,...(todoId==="new"?{newTodo:{title:title.trim(),category}}:{}),...(old?.burden?{burden:old.burden}:{}),...(old?.breaks&&old.start===r.start&&old.end===r.end?{breaks:old.breaks}:{})};
   if(old?.breaks?.length&&(old.start!==r.start||old.end!==r.end))throw Error("쉬는 시간이 포함된 기록은 기존 실제 시간 수정 화면에서 조정해주세요.");
   await onSave(old?{action:"edit",id:old.id,record}:{action:"record",record});onClose();
  }catch(e){setError((e as Error).message);}};
 const nudge=(which:"start"|"end",delta:number)=>{if(which==="start")setStart(toTime(toMinutes(start)+delta+1440));else setEnd(toTime(toMinutes(end)+delta+1440));};
 const footer=<div className="dialog-actions">{old&&<button type="button" className="button danger" disabled={busy} onClick={async()=>{try{await onSave({action:"cancel",id:old.id});onClose();}catch(e){setError((e as Error).message);}}}>실천 기록 삭제</button>}<button type="button" className="button secondary" disabled={busy} onClick={onClose}>취소</button><button type="button" className="button primary" disabled={busy} onClick={()=>void save()}>{busy?"저장 중…":old?"변경사항 저장":"실천 기록 저장"}</button></div>;
 return <Dialog title={old?"To-do 실천 기록 수정":"To-do 실천 기록"} subtitle="실제로 한 시간을 확인하고 저장해요." className="save-footer-dialog todo-session-dialog" footer={footer} onClose={()=>{if(!busy)onClose();}}><div className="todo-session-form">
  <Select label="To-do" value={todoId} options={{...Object.fromEntries(todos.map(t=>[t.id,t.title])),...(source&&!todo?{[source.id]:old!.title+" (삭제된 To-do)"}:{}),...(!old?{new:"＋ 새 To-do 작성"}:{})}} onChange={id=>{if(old)return;setTodoId(id);setComplete(todos.find(t=>t.id===id)?.status==="done");}}/>
  {todoId==="new"&&<div className="todo-session-new"><Input label="새 To-do 이름" value={title} onChange={setTitle}/><Select label="카테고리" value={category} options={plannerCategories} onChange={v=>setCategory(v as PlannerBlock["category"])}/></div>}
  <Input label="기록 날짜" type="date" value={date} onChange={setDate}/>
  {draft.quick?<><div className="todo-session-anchor" role="group" aria-label="기준 시각">{([['end','끝난 시각'],['start','시작 시각']] as const).map(([id,label])=><button type="button" key={id} aria-pressed={anchor===id} onClick={()=>setAnchor(id)}>{label}</button>)}</div><Input label={anchor==="end"?"끝난 시각":"시작 시각"} type="time" value={anchorTime} onChange={setAnchorTime}/><div className="todo-session-presets" role="group" aria-label="수행 시간">{[10,30,60].map(n=><button type="button" key={n} aria-pressed={duration===n} onClick={()=>setDuration(n)}>{n===60?"1시간":n+"분"}</button>)}</div></>:<div className="todo-session-times">{([['start','시작 시각',start,setStart],['end','종료 시각',end,setEnd]] as const).map(([id,label,value,setValue])=><div key={id}><Input label={label} type="time" value={value} onChange={setValue}/><div className="todo-session-nudges"><button type="button" aria-label={`${label} 5분 앞당기기`} onClick={()=>nudge(id,-5)}>−5분</button><button type="button" aria-label={`${label} 5분 늦추기`} onClick={()=>nudge(id,5)}>+5분</button></div></div>)}</div>}
  <div className="todo-session-duration" aria-live="polite"><span>{preview}</span><b>실제 {Math.max(0,elapsed)}분</b></div>
  {type==="meal"&&<div className="todo-session-presets" role="group" aria-label="식사량">{([[30,"가볍게"],[60,"보통"],[80,"든든하게"]] as const).map(([n,label])=><button type="button" key={n} aria-pressed={fullness===n} onClick={()=>setFullness(n)}>{label}</button>)}</div>}
  <label className="check-choice"><input type="checkbox" checked={complete} onChange={e=>setComplete(e.target.checked)}/>이 To-do를 모두 끝냈어요</label>
  {error&&<p className="form-error" role="alert">{error}</p>}
 </div></Dialog>;
}
