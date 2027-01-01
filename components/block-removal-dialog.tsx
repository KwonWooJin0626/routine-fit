"use client";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { RemovalPlan,RemovalRequest,RemovalTarget } from "@/lib/planner-removal";
import { Dialog } from "./forms";

const dayTitle=(date:string)=>new Intl.DateTimeFormat("ko-KR",{month:"long",day:"numeric",weekday:"short",timeZone:"UTC"}).format(new Date(`${date}T12:00Z`));

export function BlockRemovalDialog({target,plan,busy,onClose,onConfirm}:{target:RemovalTarget;plan:RemovalPlan;busy:boolean;onClose:()=>void;onConfirm:(r:RemovalRequest)=>Promise<void>}){
  const fromLibrary=target.kind==="template",{one,all,onlyDate}=plan;
  const [scope,setScope]=useState<"one"|"all">("one"),[error,setError]=useState("");
  // Starting from the library means that block is the one being removed, so its switch starts on.
  const [removeLibrary,setRemoveLibrary]=useState(fromLibrary);
  const removingAll=!!all&&scope==="all";
  // The only remaining block counts as all of them, so the library question still applies.
  const showLibrary=(removingAll||!all)&&one.templateIds.length>0;
  const oneHint=fromLibrary?"보관함에서만 빼고 시간표는 그대로 둬요":onlyDate?`${dayTitle(onlyDate)} 일정만 지워요`:"";
  const submit=async()=>{
    setError("");
    const request=removingAll?{...all,removeLibrary}:all?one:{...one,removeLibrary};
    try{await onConfirm(request);}catch(e){setError((e as Error).message);}
  };
  const choice=(value:"one"|"all",label:string,hint:string)=><label><input type="radio" name="block-removal-scope" value={value} checked={scope===value} disabled={busy} onChange={()=>setScope(value)}/><span><b>{label}</b>{hint&&<small>{hint}</small>}</span></label>;
  return <Dialog title={`‘${target.item.title}’ 블록 제거`} subtitle={all?undefined:oneHint} onClose={()=>{if(!busy)onClose();}}><form onSubmit={e=>{e.preventDefault();void submit();}}>
    {all&&<fieldset className="sp-removal-scopes" aria-label="제거할 범위">{choice("one","이 블록만 제거",oneHint)}{choice("all","같은 블록 모두 제거","지난 기록은 남아요")}</fieldset>}
    {showLibrary&&<button type="button" role="switch" className="sp-removal-library" aria-checked={removeLibrary} disabled={busy} onClick={()=>setRemoveLibrary(v=>!v)}>보관함에서도 삭제하기<span className="month-switch-track" aria-hidden="true"><i/></span></button>}
    {error&&<p className="form-error" role="alert">{error}</p>}
    <div className="dialog-actions"><button className="button secondary" type="button" disabled={busy} onClick={onClose}>취소</button><button className="button danger" disabled={busy}><Trash2 size={16}/>{busy?"제거 중…":"제거"}</button></div>
  </form></Dialog>;
}
