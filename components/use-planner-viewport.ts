"use client";
import {useEffect,type RefObject} from "react";

/** Fill the available viewport in every view without changing timeline coordinates. */
export function usePlannerViewport(scroll:RefObject<HTMLDivElement|null>,workspace:RefObject<HTMLDivElement|null>,context:string){
 useEffect(()=>{
  const node=scroll.current,root=workspace.current;if(!root)return;
  let raf=0;
  const measure=()=>{
   const viewport=window.visualViewport;
   const viewportBottom=Math.min(window.innerHeight,viewport?viewport.offsetTop+viewport.height:window.innerHeight);
   const nav=document.querySelector('.space-bottom-nav')?.getBoundingClientRect();
   const bottom=nav&&nav.height>0?Math.min(viewportBottom,nav.top):viewportBottom;
   const available=Math.max(0,Math.floor(bottom-Math.max(0,root.getBoundingClientRect().top)-8));
   const value=`${available}px`;
   if(root.style.getPropertyValue('--sp-workspace-height')!==value)root.style.setProperty('--sp-workspace-height',value);
   if(node){
    const footer=node.closest('.sp-calendar')?.querySelector('.sp-calendar-foot')?.getBoundingClientRect().height??0;
    const height=`${Math.max(0,Math.floor(bottom-node.getBoundingClientRect().top-footer-8))}px`;
    if(node.style.getPropertyValue('--sp-visible-height')!==height)node.style.setProperty('--sp-visible-height',height);
   }
  };
  const schedule=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(measure);};
  const observer=new ResizeObserver(schedule);
  observer.observe(root);
  if(root.parentElement)observer.observe(root.parentElement);
  root.querySelectorAll('.sp-topbar,.sp-toolbar,.sp-calendar-foot,.sp-undo,.first-schedule-guide,.month-planner-header,.month-weekdays,.month-quick-actions').forEach(el=>observer.observe(el));
  window.addEventListener('resize',schedule);schedule();
  window.visualViewport?.addEventListener('resize',schedule);
  window.visualViewport?.addEventListener('scroll',schedule);
  return()=>{cancelAnimationFrame(raf);observer.disconnect();window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);};
 },[scroll,workspace,context]);
}
