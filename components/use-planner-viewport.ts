"use client";
import {useEffect,type RefObject} from "react";

/** Allocate the visible space to the existing scroll surface; time coordinates stay unchanged. */
export function usePlannerViewport(scroll:RefObject<HTMLDivElement|null>,workspace:RefObject<HTMLDivElement|null>,context:string){
 useEffect(()=>{
  const node=scroll.current,root=workspace.current;if(!node||!root)return;
  let raf=0;
  const measure=()=>{
   const top=Math.max(52,node.getBoundingClientRect().top);
   const footer=node.closest('.sp-calendar')?.querySelector('.sp-calendar-foot')?.getBoundingClientRect().height??30;
   const dock=root.querySelector('.sp-workspace-dock')?.getBoundingClientRect().height??48;
   const bottomNav=document.querySelector('.space-bottom-nav')?.getBoundingClientRect().height??0;
   const height=Math.max(120,Math.floor(window.innerHeight-top-footer-dock-bottomNav-20));
   const value=`${height}px`;if(node.style.getPropertyValue('--sp-visible-height')!==value)node.style.setProperty('--sp-visible-height',value);
  };
  const schedule=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(measure);};
  const observer=new ResizeObserver(schedule);
  root.querySelectorAll('.sp-toolbar,.sp-calendar-actions,.sp-record-help,.sp-calendar-foot,.sp-workspace-dock,.sp-undo,.first-schedule-guide').forEach(el=>observer.observe(el));
  window.addEventListener('resize',schedule);schedule();
  return()=>{cancelAnimationFrame(raf);observer.disconnect();window.removeEventListener('resize',schedule);};
 },[scroll,workspace,context]);
}
