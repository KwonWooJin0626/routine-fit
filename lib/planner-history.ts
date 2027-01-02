import { plannerSchema,type Planner } from "./planner-model";
import type { Day } from "./model";

const lists=["blocks","templates","todos"] as const;
type ListKey=typeof lists[number];
type Item={id:string};
/** One saved plan change, kept as the items it touched so later records and edits elsewhere survive an undo. */
export type PlannerStep={
  label:string;
  items:{list:ListKey;id:string;before?:Item;after?:Item}[];
  order:Record<ListKey,{before:string[];after:string[]}>;
  colors?:{before:Planner["categoryColors"];after:Planner["categoryColors"]};
  /** Saved day plans to put back when this step is applied next. */
  plans?:Day[];
};
export type PlannerHistory={past:PlannerStep[];future:PlannerStep[]};
export type HistoryDirection="undo"|"redo";
export const emptyPlannerHistory:PlannerHistory={past:[],future:[]};
export const plannerHistoryLimit=30;
export class PlannerHistoryConflict extends Error{}

const canonical=(value:unknown):unknown=>Array.isArray(value)?value.map(canonical):value&&typeof value==="object"
  ?Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a<b?-1:1).map(([k,v])=>[k,canonical(v)])):value;
const same=(a:unknown,b:unknown)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const itemsOf=(p:Planner,list:ListKey):Item[]=>p[list]??[];

export function plannerStep(before:Planner,after:Planner,label:string,plans?:Day[]):PlannerStep|null{
  const items:PlannerStep["items"]=[];
  const order={} as PlannerStep["order"];
  for(const list of lists){
    const old=new Map(itemsOf(before,list).map(x=>[x.id,x])),next=new Map(itemsOf(after,list).map(x=>[x.id,x]));
    order[list]={before:[...old.keys()],after:[...next.keys()]};
    for(const id of new Set([...old.keys(),...next.keys()]))if(!same(old.get(id),next.get(id)))items.push({list,id,before:old.get(id),after:next.get(id)});
  }
  const colors=same(before.categoryColors,after.categoryColors)?undefined:{before:before.categoryColors,after:after.categoryColors};
  return items.length||colors?{label,items,order,...(colors?{colors}:{}),...(plans?{plans}:{})}:null;
}

export function pushPlannerStep(history:PlannerHistory,step:PlannerStep|null):PlannerHistory{
  return step?{past:[...history.past,step].slice(-plannerHistoryLimit),future:[]}:history;
}

/** Applies one step to the latest planner. Refuses when anything it touched has changed since. */
export function applyPlannerStep(current:Planner,step:PlannerStep,direction:HistoryDirection,recordedBlockIds:ReadonlySet<string>=new Set()):Planner{
  const from=direction==="undo"?"after":"before",to=direction==="undo"?"before":"after";
  const next:Planner={...current};
  for(const list of lists){
    const changes=step.items.filter(x=>x.list===list);if(!changes.length)continue;
    const items=new Map(itemsOf(current,list).map(x=>[x.id,x]));
    for(const change of changes){
      if(!same(items.get(change.id),change[from]))throw new PlannerHistoryConflict("그 뒤에 내용이 바뀐 항목이 있어");
      if(direction==="undo"&&list==="blocks"&&!change.before&&recordedBlockIds.has(change.id))throw new PlannerHistoryConflict("이미 실천을 기록한 일정이라");
    }
    let result=[...items.values()];
    for(const change of changes){
      const value=change[to];
      if(!value)result=result.filter(x=>x.id!==change.id);
      else if(items.has(change.id))result=result.map(x=>x.id===change.id?value:x);
    }
    // Put removed items back beside their old neighbours.
    const order=step.order[list][to];
    order.forEach((id,index)=>{
      const value=changes.find(x=>x.id===id)?.[to];
      if(!value||items.has(id))return;
      const previous=order.slice(0,index).reverse().find(x=>result.some(r=>r.id===x));
      result.splice(previous===undefined?0:result.findIndex(r=>r.id===previous)+1,0,value);
    });
    Object.assign(next,{[list]:result});
  }
  if(step.colors){
    if(!same(current.categoryColors,step.colors[from]))throw new PlannerHistoryConflict("그 뒤에 카테고리 색상이 바뀌어");
    next.categoryColors=step.colors[to];
  }
  const parsed=plannerSchema.safeParse(next);
  if(!parsed.success)throw new PlannerHistoryConflict("다른 계획과 연결이 달라져");
  return parsed.data;
}

/** Moves the top step across. `plans` is the day plan being replaced, so the opposite direction can restore it. */
export function movePlannerStep(history:PlannerHistory,direction:HistoryDirection,plans:Day[]):PlannerHistory{
  const step=(direction==="undo"?history.past:history.future).at(-1);if(!step)return history;
  const moved=step.plans?{...step,plans}:step;
  return direction==="undo"?{past:history.past.slice(0,-1),future:[...history.future,moved]}:{past:[...history.past,moved],future:history.future.slice(0,-1)};
}
export function dropPlannerStep(history:PlannerHistory,direction:HistoryDirection):PlannerHistory{
  return direction==="undo"?{...history,past:history.past.slice(0,-1)}:{...history,future:history.future.slice(0,-1)};
}

export function todoStepLabel(before:Planner,after:Planner){
  const old=before.todos??[],next=after.todos??[];
  const added=next.find(t=>!old.some(o=>o.id===t.id)),removed=old.find(o=>!next.some(t=>t.id===o.id));
  const edited=next.find(t=>{const o=old.find(o=>o.id===t.id);return o&&!same(o,t);});
  const status=edited&&old.find(o=>o.id===edited.id)?.status!==edited.status;
  return added?`‘${added.title}’ To-do 추가`:removed?`‘${removed.title}’ To-do 삭제`:edited?`‘${edited.title}’ To-do ${status?edited.status==="done"?"완료":"완료 취소":"수정"}`:"To-do 변경";
}
