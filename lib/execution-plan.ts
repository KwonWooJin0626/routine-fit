import type { AppState } from "./model";
import { sourceKey,type PetSource,type ExecutionPlan } from "./pet-model";
import { plannerExecutionTimes,blockEffect,routineEffect } from "./pet-guidance";
import { executionMinutes } from "./pet-execution";
import { canonicalRoutineId,routineFamily } from "./routine-identity";

/** Server captures the plan at confirmation; later plan edits never rewrite it. */
export function captureExecutionPlans(app:AppState,sources:PetSource[],now:Date,prior:ExecutionPlan[]=[]):ExecutionPlan[]{
 const plans=[...prior],routine=sources.flatMap(s=>s.kind==="routine"?app.days.find(d=>d.date===s.date)?.routines.filter(r=>r.id===s.id)??[]:[])[0];
 const primary=sources.filter(s=>s.kind==="planner");
 const candidates=primary.length?primary:sources.filter(s=>s.kind==="routine").length?sources.filter(s=>s.kind==="routine"):sources.filter(s=>s.kind==="todo");
 for(const source of candidates){
  if(plans.some(p=>sourceKey(p.source)===sourceKey(source)))continue;
  let plan:ExecutionPlan|undefined;
  if(source.kind==="planner"){
   const b=app.planner?.blocks.find(b=>b.id===source.id);if(!b)continue;const times=plannerExecutionTimes(b,source.date);
   plan={source,effect:blockEffect(b),minutes:executionMinutes(times),start:times.start,end:times.end,capturedAt:now.toISOString(),mental:["user","template"].includes(b.mentalSource??"")?b.mental:undefined,physical:["user","template"].includes(b.physicalSource??"")?b.physical:undefined};
  }else if(source.kind==="routine"){
   const r=app.days.find(d=>d.date===source.date)?.routines.find(r=>r.id===source.id);if(r)plan={source,effect:routineEffect(r,app.answers),minutes:r.minutes,capturedAt:now.toISOString()};
  }else{const t=app.planner?.todos?.find(t=>t.id===source.id);if(t?.estimate&&t.estimate<=720)plan={source:{kind:source.kind,id:source.id,date:source.date},minutes:t.estimate,capturedAt:now.toISOString(),mental:t.mental,physical:t.physical};}
  if(plan)plans.push({...plan,canonicalId:routine?canonicalRoutineId(routine):undefined,family:routine?routineFamily(routine):undefined});
 }
 return plans.slice(0,100);
}
