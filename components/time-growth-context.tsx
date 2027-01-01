"use client";
import { createContext,useContext } from "react";
import type { Routine } from "@/lib/model";
import type { TimeGrowth } from "@/lib/time-growth-model";
import type { Deadline } from "@/lib/backplan";

/** One window at a time, opened from wherever the person already is. */
export type GrowthFlow={kind:"goal";id?:string;quarter?:string}|{kind:"metric";id:string}|{kind:"deadline"}|{kind:"backplan";todoId:string}|{kind:"stacks"}|{kind:"stack";id?:string;routine?:Routine;goalId?:string}|{kind:"review"}|{kind:"close";quarter:string};
export type GrowthContext={growth:TimeGrowth;today:string;deadlines:Deadline[];open:(flow:GrowthFlow)=>void};
const Context=createContext<GrowthContext|null>(null);
export const TimeGrowthProvider=Context.Provider;
/** Null where the feature is not mounted, so shared editors still work on their own. */
export const useTimeGrowth=()=>useContext(Context);
