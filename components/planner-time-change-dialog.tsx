"use client";
import { useState } from "react";
import type { Planner, PlannerBlock } from "@/lib/planner-model";
import { timeEditConflicts, type TimeEdit, type TimeEditScope } from "@/lib/planner-time-edit";
import { Dialog } from "./forms";

export function PlannerTimeChangeDialog({planner,block,edit,busy,onClose,onConfirm}:{planner:Planner;block:PlannerBlock;edit:TimeEdit;busy:boolean;onClose:()=>void;onConfirm:(scope:TimeEditScope)=>Promise<void>}){
  const [scope,setScope]=useState<TimeEditScope>("date"),[saving,setSaving]=useState(false),[error,setError]=useState("");
  let conflicts:string[]=[],problem="";
  try{conflicts=timeEditConflicts(planner,edit,scope);}catch(e){problem=(e as Error).message;}
  const locked=busy||saving;
  const submit=async()=>{if(locked)return;setSaving(true);setError("");try{await onConfirm(scope);}catch(e){setError((e as Error).message);}finally{setSaving(false);}};
  return <Dialog title="일정 시간 변경" subtitle={block.title} onClose={()=>{if(!locked)onClose();}}
    footer={<><button type="button" className="button secondary" disabled={locked} onClick={onClose}>취소</button><button type="button" className="button primary" disabled={locked||!!problem} aria-busy={saving} onClick={()=>void submit()}>{saving?"저장 중…":conflicts.length?"겹침을 유지하고 저장":"변경 저장"}</button></>}>
    <div className="sp-time-change-summary"><span>변경 전 <b>{edit.date} · {block.start}–{block.end==="00:00"?"24:00":block.end}</b></span><span>변경 후 <b>{edit.targetDate} · {edit.start}–{edit.end==="00:00"?"24:00":edit.end}</b></span></div>
    {block.kind==="fixed"&&<fieldset className="sp-time-scope"><legend>어디까지 변경할까요?</legend>{([
      ["date","이번 일정만","선택한 날짜의 일정만 바꿔요."],
      ["future","이번 이후 반복 일정","선택한 날짜 이전의 계획은 유지해요."],
      ["all","전체 반복 일정","이 블록의 전체 반복 시간·요일을 바꿔요."]
    ] as const).map(([value,label,hint])=><label key={value}><input type="radio" name="time-edit-scope" value={value} checked={scope===value} disabled={locked} onChange={()=>setScope(value)}/><span><b>{label}</b><small>{hint}</small></span></label>)}{edit.date!==edit.targetDate&&scope!=="date"&&<p>날짜를 옮긴 간격만큼 반복 요일·기간도 함께 이동해요.</p>}</fieldset>}
    {conflicts.length>0&&<div className="sp-time-conflicts" role="status"><b>다른 일정과 시간이 겹쳐요.</b>{conflicts.slice(0,4).map(c=><p key={c}>{c}</p>)}<p>기존 일정은 밀어내지 않아요. 이대로 유지하거나 취소할 수 있어요.</p></div>}
    <p className="sp-time-record-note">실제 수행 시간·강아지 반영 기록·블록 보관함은 변경하지 않아요.</p>
    {(error||problem)&&<p className="form-error" role="alert">{error||problem}</p>}
  </Dialog>;
}
