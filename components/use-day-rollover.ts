"use client";
import { useEffect,useRef } from "react";

/** When the Korean date changes while the page stays open, `move` gets a function that carries the old today to the new one.
 *  Any other date was chosen on purpose and stays. While `hold` is true the change waits. */
export function useDayRollover(today:string,move:(follow:(date:string)=>string)=>void,hold=false){
  const last=useRef(today),latest=useRef(move);
  useEffect(()=>{latest.current=move;});
  useEffect(()=>{
    const from=last.current;if(hold||from===today)return;
    last.current=today;latest.current(date=>date===from?today:date);
  },[today,hold]);
}
