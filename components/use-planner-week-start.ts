"use client";
import {useLayoutEffect,type RefObject} from "react";

/** Open the current week on the chosen day (today by default) when the week is wider than the screen. */
export function usePlannerWeekStart(scroll:RefObject<HTMLDivElement|null>,date:string|null,context:string){
 useLayoutEffect(()=>{
  const node=scroll.current;if(!node||!date)return;
  const column=node.querySelector<HTMLElement>(`.sp-day-column[data-date="${date}"]`),hours=node.querySelector<HTMLElement>(".sp-hours");
  if(!column||!hours)return;
  const left=column.getBoundingClientRect().left-node.getBoundingClientRect().left+node.scrollLeft;
  // On wide screens leave Monday first unless the chosen day would be cut off.
  if(node.clientWidth>=640&&left+column.offsetWidth<=node.clientWidth)node.scrollLeft=0;
  else node.scrollLeft=left-hours.offsetWidth;
 },[scroll,date,context]);
}
