"use client";
import { useSyncExternalStore } from "react";

/** The one-screen layout needs three columns side by side. Keep in step with app/desk.css. */
export const DESK_QUERY="(min-width:1000px)";
const subscribe=(query:string)=>(notify:()=>void)=>{const media=window.matchMedia(query);media.addEventListener("change",notify);return()=>media.removeEventListener("change",notify);};
const width=subscribe(DESK_QUERY),ROOMY_QUERY="(min-height:770px)",height=subscribe(ROOMY_QUERY);
export function useDeskLayout(){return useSyncExternalStore(width,()=>window.matchMedia(DESK_QUERY).matches,()=>false);}
export function useRoomyWindow(){return useSyncExternalStore(height,()=>window.matchMedia(ROOMY_QUERY).matches,()=>true);}
