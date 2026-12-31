"use client";
import {useEffect,type RefObject} from "react";

const minCalendar=320,minTimeline=200;
/** Fill the available viewport, but never squeeze the calendar below a usable height: the page scrolls instead. */
export function usePlannerViewport(scroll:RefObject<HTMLDivElement|null>,workspace:RefObject<HTMLDivElement|null>,context:string){
 useEffect(()=>{
  const node=scroll.current,root=workspace.current;if(!root)return;
  let raf=0;
  const measure=()=>{
   const viewport=window.visualViewport;
   const viewportBottom=Math.min(window.innerHeight,viewport?viewport.offsetTop+viewport.height:window.innerHeight);
   const nav=document.querySelector('.space-bottom-nav')?.getBoundingClientRect();
   const bottom=nav&&nav.height>0?Math.min(viewportBottom,nav.top):viewportBottom;
   const rootTop=root.getBoundingClientRect().top,pageTop=rootTop+window.scrollY;
   const available=Math.max(0,Math.floor(bottom-Math.max(0,pageTop)-8));
   const footer=node?.closest('.sp-calendar')?.querySelector('.sp-calendar-foot')?.getBoundingClientRect().height??0;
   const split=root.querySelector('.sp-split')?.getBoundingClientRect();
   const timeline=node?.getBoundingClientRect();
   const needed=Math.ceil(Math.max(split?split.top-rootTop+minCalendar:0,timeline?.width?timeline.top-rootTop+minTimeline+footer:0));
   const value=`${Math.max(available,needed)}px`;
   const clearance=needed>available&&nav?.height?`${Math.ceil(nav.height)+8}px`:'';
   if(root.style.marginBottom!==clearance)root.style.marginBottom=clearance;
   // The side panel stays window-sized so its save button is reachable even when the calendar makes the page scroll.
   const panel=split?`${Math.max(minCalendar,available-Math.round(split.top-rootTop))}px`:'100%';
   if(root.style.getPropertyValue('--sp-panel-height')!==panel)root.style.setProperty('--sp-panel-height',panel);
   if(root.style.getPropertyValue('--sp-workspace-height')!==value)root.style.setProperty('--sp-workspace-height',value);
   if(node){
    const height=`${Math.max(0,Math.floor(bottom-node.getBoundingClientRect().top-footer-8))}px`;
    if(node.style.getPropertyValue('--sp-visible-height')!==height)node.style.setProperty('--sp-visible-height',height);
   }
  };
  const schedule=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(measure);};
  const observer=new ResizeObserver(schedule);
  observer.observe(root);
  if(root.parentElement)observer.observe(root.parentElement);
  root.querySelectorAll('.sp-topbar,.sp-toolbar,.sp-placement-panel,.sp-overlap-summary,.sp-calendar-foot,.sp-undo,.first-schedule-guide,.month-planner-header,.month-weekdays,.month-quick-actions').forEach(el=>observer.observe(el));
  window.addEventListener('resize',schedule);schedule();
  window.visualViewport?.addEventListener('resize',schedule);
  window.visualViewport?.addEventListener('scroll',schedule);
  return()=>{cancelAnimationFrame(raf);observer.disconnect();window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);};
 },[scroll,workspace,context]);
}
