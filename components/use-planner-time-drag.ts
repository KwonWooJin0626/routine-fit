"use client";
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { durationOf } from "@/lib/planner";
import { toMinutes, toTime } from "@/lib/model";
import { dragTimes, timeEditChanged, type TimeDragKind, type TimeEdit } from "@/lib/planner-time-edit";
import type { Planner, PlannerBlock } from "@/lib/planner-model";

export type TimeSelection={id:string;date:string};
export type TimeDragPreview=TimeEdit&{kind:TimeDragKind;minutes:number};
type Options={planner:Planner;compact:boolean;disabled:boolean;context:string;scroller:RefObject<HTMLDivElement|null>;
  onExpand:()=>void;onDrop:(e:TimeEdit)=>void;onNotice:(s:string)=>void};
type Session={pointerId:number;block:PlannerBlock;date:string;kind:TimeDragKind;target:HTMLElement;
  x:number;y:number;lastX:number;lastY:number;originMinute:number;start:number;end:number;active:boolean;valid:boolean;preview?:TimeDragPreview};

export function usePlannerTimeDrag(options:Options){
  const latest=useRef(options);
  useLayoutEffect(()=>{latest.current=options;});
  const [selected,setSelected]=useState<TimeSelection|null>(null);
  const [preview,setPreview]=useState<TimeDragPreview|null>(null);
  const session=useRef<Session|null>(null),timer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const frame=useRef<number|null>(null),suppressUntil=useRef(0),selection=useRef(selected);
  const anchor=useRef<{minute:number;screenY:number}|null>(null);
  const clearTimer=()=>{if(timer.current!==null){clearTimeout(timer.current);timer.current=null;}};
  const choose=(value:TimeSelection|null)=>{selection.current=value;setSelected(value);};
  const cleanup=()=>{
    clearTimer();if(frame.current!==null)cancelAnimationFrame(frame.current);frame.current=null;
    const s=session.current;session.current=null;
    if(s?.target.hasPointerCapture(s.pointerId))s.target.releasePointerCapture(s.pointerId);
    setPreview(null);
  };
  const cancel=()=>{cleanup();choose(null);anchor.current=null;};

  // Unfold around the held point instead of jumping to midnight. The time axis
  // stays unfolded and stable until the user finishes or cancels this edit.
  useLayoutEffect(()=>{
    const a=anchor.current,scroll=options.scroller.current;
    if(!a||options.compact||!scroll)return;
    const column=scroll.querySelector<HTMLElement>(".sp-day-column");
    if(column)scroll.scrollTop+=column.getBoundingClientRect().top+a.minute*.8-a.screenY;
    anchor.current=null;
  },[options.compact,options.scroller]);
  useLayoutEffect(()=>{
    const s=session.current;
    if(s?.active){const column=s.target.closest<HTMLElement>(".sp-day-column");
      if(column)s.originMinute=(s.y-column.getBoundingClientRect().top)/.8;
    }
  },[selected]);

  useEffect(()=>{
    const update=()=>{
      const s=session.current,scroll=latest.current.scroller.current;
      if(!s?.active||!scroll)return;
      const viewport=scroll.getBoundingClientRect();
      s.valid=s.lastX>=viewport.left&&s.lastX<=viewport.right&&s.lastY>=viewport.top&&s.lastY<=viewport.bottom;
      const columns=Array.from(scroll.querySelectorAll<HTMLElement>(".sp-day-column"));
      const column=s.kind==="move"?columns.find(el=>{const r=el.getBoundingClientRect();return s.lastX>=r.left&&s.lastX<r.right;}):columns.find(el=>el.dataset.date===s.date);
      if(!column)return;
      const times=dragTimes(s.start,s.end,(s.lastY-column.getBoundingClientRect().top)/.8-s.originMinute,s.kind);
      const next:TimeDragPreview={blockId:s.block.id,date:s.date,targetDate:s.kind==="move"?column.dataset.date!:s.date,
        start:toTime(times.start),end:toTime(times.end),kind:s.kind,minutes:times.end-times.start};
      if(!s.preview||JSON.stringify(s.preview)!==JSON.stringify(next)){s.preview=next;setPreview(next);}
    };
    const tick=()=>{
      const s=session.current,scroll=latest.current.scroller.current;
      if(!s?.active||!scroll){frame.current=null;return;}
      const r=scroll.getBoundingClientRect(),edge=42;
      if(s.valid){
        if(s.lastY<r.top+70)scroll.scrollTop-=Math.min(12,(r.top+70-s.lastY)/4);
        else if(s.lastY>r.bottom-edge)scroll.scrollTop+=Math.min(12,(s.lastY-r.bottom+edge)/4);
        if(s.kind==="move"){
          if(s.lastX<r.left+edge)scroll.scrollLeft-=6;
          else if(s.lastX>r.right-edge)scroll.scrollLeft+=6;
        }
      }
      update();frame.current=requestAnimationFrame(tick);
    };
    const move=(e:PointerEvent)=>{
      const s=session.current;if(!s||s.pointerId!==e.pointerId)return;
      s.lastX=e.clientX;s.lastY=e.clientY;
      if(!s.active){if(Math.hypot(e.clientX-s.x,e.clientY-s.y)>8){clearTimer();session.current=null;}return;}
      if(e.cancelable)e.preventDefault();update();
      if(frame.current===null)frame.current=requestAnimationFrame(tick);
    };
    const end=(e:PointerEvent)=>{
      const s=session.current;if(!s||s.pointerId!==e.pointerId)return;
      if(s.active){s.lastX=e.clientX;s.lastY=e.clientY;update();suppressUntil.current=Date.now()+600;}
      const next=s.preview,valid=s.valid;cleanup();
      if(s.active&&valid&&next&&timeEditChanged(s.block,next))latest.current.onDrop(next);
    };
    const abort=(e:PointerEvent)=>{if(session.current?.pointerId===e.pointerId)cancel();};
    const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){cancel();}};
    const touch=(e:TouchEvent)=>{if(session.current?.active&&e.cancelable)e.preventDefault();};
    const outside=(e:PointerEvent)=>{
      if(selection.current&&!(e.target as HTMLElement).closest(".sp-event,.sp-time-edit-bar,.dialog,.sp-time-drag-ghost"))cancel();
    };
    const hidden=()=>{if(document.hidden)cancel();};
    window.addEventListener("pointermove",move,{passive:false});window.addEventListener("pointerup",end);
    window.addEventListener("pointercancel",abort);window.addEventListener("keydown",key);
    window.addEventListener("touchmove",touch,{passive:false});window.addEventListener("pointerdown",outside);
    window.addEventListener("blur",cancel);document.addEventListener("visibilitychange",hidden);
    return()=>{clearTimer();if(frame.current!==null)cancelAnimationFrame(frame.current);
      window.removeEventListener("pointermove",move);window.removeEventListener("pointerup",end);
      window.removeEventListener("pointercancel",abort);window.removeEventListener("keydown",key);
      window.removeEventListener("touchmove",touch);window.removeEventListener("pointerdown",outside);
      window.removeEventListener("blur",cancel);document.removeEventListener("visibilitychange",hidden);};
  },[]);
  useEffect(()=>{cancel();},[options.context,options.disabled]);

  const start=(e:ReactPointerEvent<HTMLElement>,block:PlannerBlock,date:string,kind:TimeDragKind="move")=>{
    if(latest.current.disabled||e.button!==0||!e.isPrimary)return;
    e.stopPropagation();
    if(durationOf(block)+toMinutes(block.start)>1440){latest.current.onNotice("자정을 넘는 일정은 눌러서 세부 설정에서 변경해주세요.");return;}
    const column=e.currentTarget.closest<HTMLElement>(".sp-day-column");if(!column)return;
    clearTimer();
    const s:Session={pointerId:e.pointerId,block,date,kind,target:e.currentTarget,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,
      originMinute:(e.clientY-column.getBoundingClientRect().top)/.8,start:toMinutes(block.start),end:toMinutes(block.start)+durationOf(block),active:false,valid:true};
    session.current=s;
    const activate=()=>{
      if(session.current!==s)return;
      choose({id:block.id,date});suppressUntil.current=Date.now()+700;
      if(latest.current.compact){
        const rect=s.target.getBoundingClientRect();
        anchor.current={minute:toMinutes(block.start),screenY:rect.top};
        session.current=null;latest.current.onExpand();
        latest.current.onNotice("선택했어요. 블록을 끌어 이동하거나 위·아래 손잡이로 시간을 바꾸세요.");
        return;
      }
      s.active=true;s.target.setPointerCapture(s.pointerId);
      latest.current.onNotice("");
    };
    if(kind!=="move"||selection.current?.id===block.id&&selection.current.date===date){e.preventDefault();activate();}
    else timer.current=setTimeout(activate,450);
  };
  return {selected,preview,start,cancel,select:(b:PlannerBlock,date:string)=>{
    choose({id:b.id,date});if(options.compact){
      const column=options.scroller.current?.querySelector<HTMLElement>(`.sp-day-column[data-date="${date}"]`);
      const block=column?.querySelector<HTMLElement>(`[data-block-id="${CSS.escape(b.id)}"]`);
      if(column)anchor.current={minute:toMinutes(b.start),screenY:block?.getBoundingClientRect().top??column.getBoundingClientRect().top};
      options.onExpand();
    }
  },consumeClick:()=>Date.now()<suppressUntil.current};
}
