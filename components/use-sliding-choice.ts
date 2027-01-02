"use client";
import { useEffect } from "react";

/** Segmented controls whose white pill slides to the chosen button. touch-motion.css draws the pill on ::before. */
export const SLIDING_CHOICES=".tg-switch,.lc-toggle,.sp-view-switch,.nw-segment,.space-tabs";

/** Starts the pill of a newly chosen button where the previous one was. One observer covers every segmented control. */
export function useSlidingChoice(){
  useEffect(()=>{
    const calm=window.matchMedia("(prefers-reduced-motion: reduce)");
    const observer=new MutationObserver(changes=>{
      if(calm.matches)return;
      const left=new Map<Element,HTMLElement>(),chosen=new Map<Element,HTMLElement>();
      for(const {target} of changes){
        const button=target as HTMLElement,group=button.parentElement;
        if(!group?.matches(SLIDING_CHOICES))continue;
        (button.getAttribute("aria-pressed")==="true"?chosen:left).set(group,button);
      }
      for(const [group,button] of chosen){
        const previous=left.get(group);if(!previous)continue;
        const from=previous.getBoundingClientRect(),to=button.getBoundingClientRect();
        // Hidden, or wrapped onto another row: just switch.
        if(!from.width||!to.width||Math.abs(from.top-to.top)>2)continue;
        button.animate([{transform:`translateX(${from.left-to.left}px)`,width:`${from.width}px`},{transform:"none",width:`${to.width}px`}],
          {duration:200,easing:"cubic-bezier(.23,1,.32,1)",pseudoElement:"::before"});
      }
    });
    observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:["aria-pressed"]});
    return()=>observer.disconnect();
  },[]);
}
