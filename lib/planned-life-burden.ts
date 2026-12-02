import type { AppState } from "./model";
import { occurrencesInWindow,activeOccurrenceSpans } from "./planner";
import { blockEffect } from "./pet-guidance";
import { burdenWindow } from "./life-burden";
import type { PetExecution } from "./pet-model";

/** A preview only. Never writes activity, XP, feelings or personalization evidence. */
export function plannedLifeBurden(app:AppState,date:string){
  const dayStart=Date.parse(date+"T00:00:00+09:00");
  const records:PetExecution[]=occurrencesInWindow(app.planner,date).filter(o=>!app.planner?.records?.some(r=>r.blockId===o.block.id&&r.date===o.date&&r.status==="skipped")).flatMap(o=>activeOccurrenceSpans(o,date).map(span=>{
    const type=blockEffect(o.block),end=new Date(dayStart+span.until*60000).toISOString(),start=new Date(dayStart+span.from*60000).toISOString();
    return {id:`preview-${o.block.id}-${o.date}-${span.from}`,title:o.block.title,type,start:type==="meal"?end:start,end,mealMinutes:type==="meal"?span.until-span.from:undefined,
      intensity:"moderate",burden:{planned:{mental:["user","template"].includes(o.block.mentalSource??"")?o.block.mental:undefined}},sources:[],cancelled:false,feeling:"same",status:"done",updatedAt:end};
  }));
  return burdenWindow(records,new Date(dayStart+86400000));
}
