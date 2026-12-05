"use client";
import { useEffect,useLayoutEffect,useRef,type RefObject } from "react";
import { toTime } from "@/lib/model";

export type ActualRange={date:string;start:string;end:string;blockId?:string};
type Gesture={column:HTMLElement;pointerId:number;x:number;y:number;from:number;to:number;active:boolean;blockId?:string};
/** Capture only in record mode; ordinary touch movement remains native scrolling. */
export function useActualRange(root:RefObject<HTMLDivElement|null>,enabled:boolean,context:string,onRange:(range:ActualRange)=>void){
 const callback=useRef(onRange);useLayoutEffect(()=>{callback.current=onRange;});
 const suppressed=useRef(0);
 useEffect(()=>{
  const element=root.current;if(!element||!enabled)return;
  let gesture:Gesture|null=null,timer:ReturnType<typeof setTimeout>|undefined;
  const clear=()=>{clearTimeout(timer);const old=gesture;gesture=null;if(old){old.column.querySelector(".sp-actual-selection")?.remove();try{if(old.column.hasPointerCapture(old.pointerId))old.column.releasePointerCapture(old.pointerId);}catch{}}};
  const minute=(column:HTMLElement,y:number)=>Math.max(0,Math.min(1440,Math.round((y-column.getBoundingClientRect().top)/.8/5)*5));
  const paint=()=>{const g=gesture;if(!g?.active)return;let box=g.column.querySelector<HTMLDivElement>(".sp-actual-selection");if(!box){box=document.createElement("div");box.className="sp-actual-selection";box.setAttribute("aria-hidden","true");g.column.append(box);}const start=Math.min(g.from,g.to),end=Math.max(start+5,Math.max(g.from,g.to));box.style.top=start*.8+"px";box.style.height=(end-start)*.8+"px";box.textContent=`${toTime(start)}–${end===1440?"24:00":toTime(end)} · ${end-start}분`;};
  const down=(e:PointerEvent)=>{suppressed.current=0;const target=e.target as HTMLElement,column=target.closest<HTMLElement>(".sp-day-column");if(e.button!==0||!column||!element.contains(column)||target.closest(".sp-actual-block,.sp-event-complete,.sp-event-confirm,.sp-time-resize"))return;clear();e.stopPropagation();const from=Math.min(1435,minute(column,e.clientY));gesture={column,pointerId:e.pointerId,x:e.clientX,y:e.clientY,from,to:from,active:e.pointerType!=="touch",blockId:target.closest<HTMLElement>("[data-block-id]")?.dataset.blockId};
   const activate=()=>{if(!gesture)return;gesture.active=true;try{column.setPointerCapture(e.pointerId);}catch{}paint();};if(gesture.active){e.preventDefault();activate();}else timer=setTimeout(activate,420);
  };
  const move=(e:PointerEvent)=>{const g=gesture;if(!g||g.pointerId!==e.pointerId)return;if(!g.active){if(Math.hypot(e.clientX-g.x,e.clientY-g.y)>9)clear();return;}e.preventDefault();e.stopPropagation();g.to=minute(g.column,e.clientY);paint();};
  const up=(e:PointerEvent)=>{const g=gesture;if(!g||g.pointerId!==e.pointerId)return;const active=g.active,start=Math.min(g.from,g.to),end=Math.max(g.from,g.to)===start?Math.min(1440,start+30):Math.max(g.from,g.to),date=g.column.dataset.date!;clear();if(!active)return;e.preventDefault();e.stopPropagation();suppressed.current=Date.now()+600;callback.current({date,start:toTime(start),end:toTime(end),blockId:g.blockId});};
  const click=(e:MouseEvent)=>{const target=e.target as HTMLElement;if(Date.now()<suppressed.current&&target.closest(".sp-day-column")){e.preventDefault();e.stopPropagation();}};
  const touch=(e:TouchEvent)=>{if(gesture?.active&&e.cancelable)e.preventDefault();};
  const escape=(e:KeyboardEvent)=>{if(e.key==="Escape")clear();};
  element.addEventListener("pointerdown",down,true);element.addEventListener("pointermove",move,true);element.addEventListener("pointerup",up,true);element.addEventListener("pointercancel",clear,true);element.addEventListener("lostpointercapture",clear,true);element.addEventListener("click",click,true);element.addEventListener("touchmove",touch,{passive:false,capture:true});window.addEventListener("keydown",escape);
  return()=>{clear();element.removeEventListener("pointerdown",down,true);element.removeEventListener("pointermove",move,true);element.removeEventListener("pointerup",up,true);element.removeEventListener("pointercancel",clear,true);element.removeEventListener("lostpointercapture",clear,true);element.removeEventListener("click",click,true);element.removeEventListener("touchmove",touch,true);window.removeEventListener("keydown",escape);};
 },[root,enabled,context]);
 return ()=>Date.now()<suppressed.current;
}
