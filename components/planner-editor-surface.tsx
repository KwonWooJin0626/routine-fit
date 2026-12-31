"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Dialog } from "./forms";

const shownWarnings=2;
/** Sits with the save button, so the reason is visible wherever the form is scrolled. */
export function PlannerSaveFeedback({error,warnings=[]}:{error?:string;warnings?:string[]}){
  return <>
    {warnings.length>0&&<div className="sp-save-warning" role="status"><b>시간이 겹치는 일정이 있어요. 그래도 저장할 수 있어요.</b><ul>{warnings.slice(0,shownWarnings).map((w,i)=><li key={i}>{w}</li>)}</ul>{warnings.length>shownWarnings&&<small>외 {warnings.length-shownWarnings}개</small>}</div>}
    {error&&<p className="form-error sp-save-error" role="alert">{error}</p>}
  </>;
}

export function PlannerEditorSurface({inline,title,subtitle,onClose,children,footer}:{inline:boolean;title:string;subtitle:string;onClose:()=>void;children:ReactNode;footer:ReactNode}){
  const heading=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{if(inline)heading.current?.focus({preventScroll:true});},[inline]);
  if(!inline)return <Dialog title={title} subtitle={subtitle} onClose={onClose} wide className="sp-block-editor save-footer-dialog" footer={footer}>{children}</Dialog>;
  return <section className="sp-side-panel sp-inline-editor" aria-label={title} onKeyDown={e=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]")){e.stopPropagation();onClose();}}}>
    <header className="sp-editor-heading"><div><h2 ref={heading} tabIndex={-1}>{title}</h2><p>{subtitle}</p></div><button type="button" className="icon-button" aria-label="일정 편집 닫기" onClick={onClose}><X size={18}/></button></header>
    <div className="sp-editor-content">{children}</div><footer className="sp-editor-footer">{footer}</footer>
  </section>;
}
