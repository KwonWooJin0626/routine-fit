"use client";
import { useEffect,useRef } from "react";
import { historyView,VIEW_KEY,viewUrl } from "@/lib/view-history";

/** Back closes what is open on top first (`onBack` returns true), then returns to the previous menu. */
export function useViewHistory(view:string,active:boolean,onView:(view:string)=>void,onBack:()=>boolean){
  const started=useRef(false),latest=useRef({view,active,onView,onBack});
  useEffect(()=>{latest.current={view,active,onView,onBack};});
  useEffect(()=>{
    if(!active){started.current=false;return;}
    const first=!started.current;started.current=true;
    if(!first&&historyView(window.history.state)===view)return;
    window.history[first?"replaceState":"pushState"]({[VIEW_KEY]:view},"",viewUrl(window.location.href,view));
  },[view,active]);
  useEffect(()=>{
    const pop=(e:PopStateEvent)=>{
      const now=latest.current,target=historyView(e.state);if(!now.active||!target)return;
      if(now.onBack()){window.history.pushState({[VIEW_KEY]:now.view},"",viewUrl(window.location.href,now.view));return;}
      now.onView(target);
    };
    window.addEventListener("popstate",pop);return()=>window.removeEventListener("popstate",pop);
  },[]);
}
