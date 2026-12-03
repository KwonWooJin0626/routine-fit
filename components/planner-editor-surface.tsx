"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { X } from "lucide-react";
import { Dialog } from "./forms";

export function PlannerEditorSurface({inline,title,subtitle,onClose,children,footer}:{inline:boolean;title:string;subtitle:string;onClose:()=>void;children:ReactNode;footer:ReactNode}){
  const heading=useRef<HTMLHeadingElement>(null);
  useLayoutEffect(()=>{if(inline)heading.current?.focus({preventScroll:true});},[inline]);
  if(!inline)return <Dialog title={title} subtitle={subtitle} onClose={onClose} wide className="sp-block-editor save-footer-dialog" footer={footer}>{children}</Dialog>;
  return <section className="sp-side-panel sp-inline-editor" aria-label={title} onKeyDown={e=>{if(e.key==="Escape"&&!document.querySelector("dialog[open]")){e.stopPropagation();onClose();}}}>
    <header className="sp-editor-heading"><div><h2 ref={heading} tabIndex={-1}>{title}</h2><p>{subtitle}</p></div><button type="button" className="icon-button" aria-label="일정 편집 닫기" onClick={onClose}><X size={18}/></button></header>
    <div className="sp-editor-content">{children}</div><footer className="sp-editor-footer">{footer}</footer>
  </section>;
}
