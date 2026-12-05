import type { AppState } from "./model";
import { localDate,toTime } from "./model";
import { occursOn } from "./planner";
import type { SleepRecord } from "./sleep";
import { calculatePet,compactPet,newPetDocument } from "./pet-engine";
import { PetError,sourceKey,type PetDocument,type PetExecution,type PetRequest,type PetSource } from "./pet-model";
import { executionMinutes,executionsOverlap,validExecutionBreaks } from "./pet-execution";
import { applyCareCommand } from "./pet-care";
import { captureExecutionPlans } from "./execution-plan";

export function relatedSources(app:AppState,source:PetSource):PetSource[]{
  if(source.kind==="todo"){
    if(source.sessionId)return [source];
    const blocks=app.planner?.blocks.filter(b=>b.todoId===source.id&&occursOn(b,source.date))??[];
    return blocks.length===1?[source,...relatedSources(app,{kind:"planner",id:blocks[0].id,date:source.date})]:[source];
  }
  if(source.kind==="planner")return [source,...(app.days.find(d=>d.date===source.date)?.routines.filter(r=>r.activity?.linkedEvent===`plan-${source.id}-${source.date}`).map(r=>({kind:"routine" as const,id:r.id,date:source.date}))??[])];
  if(source.kind!=="routine")return [source];
  const routine=app.days.find(d=>d.date===source.date)?.routines.find(r=>r.id===source.id);
  const block=app.planner?.blocks.find(b=>routine?.activity?.linkedEvent===`plan-${b.id}-${source.date}`);
  return [source,...(block?[{kind:"planner" as const,id:block.id,date:source.date}]:[])];
}
function validateSource(app:AppState,source:PetSource,type:string,sleep:SleepRecord[]){
  if(source.kind==="routine"){
    const routine=app.days.find(d=>d.date===source.date)?.routines.find(r=>r.id===source.id);
    if(!routine)throw new PetError("루틴을 다시 불러와주세요.",409);
    if(routine.held)throw new PetError("보류 중인 운동은 실행 보상에 연결하지 않아요.");
    if(routine.activity?.id==="prepare"&&type!=="none")throw new PetError("운동 준비 활동은 준비·생활 기록으로 남겨주세요.");
  }else if(source.kind==="planner"){
    const block=app.planner?.blocks.find(b=>b.id===source.id);
    if(!block||!occursOn(block,source.date))throw new PetError("해당 날짜의 일정을 다시 확인해주세요.",409);
  }else if(source.kind==="todo"){
    if(!app.planner?.todos?.some(todo=>todo.id===source.id))throw new PetError("해당 To-do를 다시 확인해주세요.",409);
  }else if(source.kind==="sleep"){
    if(type!=="sleep"||!sleep.some(r=>r.sessionDate===source.date&&r.kind==="bed"&&r.actualAt)||!sleep.some(r=>r.sessionDate===source.date&&r.kind==="wake"&&r.actualAt))throw new PetError("취침·기상 실제 시각을 먼저 확인해주세요.");
  }
}
export function projectPetRecords(app:AppState,doc:PetDocument,cancelledIds:string[]=[],changedIds:string[]=[]):AppState{
  const next=structuredClone(app);
  const independentTodos=new Set(doc.records.flatMap(r=>r.sources.filter(s=>s.kind==="todo"&&s.sessionId).map(s=>s.id)));
  for(const record of doc.records.filter(r=>!r.cancelled||cancelledIds.includes(r.id)))for(const source of record.sources){
    if(source.kind==="todo"&&next.planner?.todos){
      const todo=next.planner.todos.find(t=>t.id===source.id);
      if(todo){
        if(independentTodos.has(todo.id)||todo.completionMode==="explicit"){
          if(source.sessionId&&changedIds.includes(record.id)&&!record.cancelled&&record.todoComplete!==undefined){todo.status=record.todoComplete?"done":"open";todo.completedAt=record.todoComplete?record.end:undefined;todo.completionMode="explicit";}
          continue;
        }
        const completed=doc.records.filter(r=>!r.cancelled&&r.status==="done"&&r.sources.some(s=>s.kind==="todo"&&s.id===source.id)).sort((a,b)=>b.end.localeCompare(a.end))[0];
        todo.status=completed?"done":"open";todo.completedAt=completed?.end;
      }
    }
    if(source.kind==="routine"){
      const day=next.days.find(d=>d.date===source.date);
      if(day?.routines.some(r=>r.id===source.id)){
        if(record.cancelled){if(record.cancelledStatus)day.statuses[source.id]=record.cancelledStatus;else delete day.statuses[source.id];if(day.activityFeedback?.[source.id])day.activityFeedback[source.id]={...day.activityFeedback[source.id],actualMinutes:null,recordedAt:record.updatedAt};}
        else{day.statuses[source.id]=record.status;day.activityFeedback={...day.activityFeedback,[source.id]:{...day.activityFeedback?.[source.id],actualMinutes:Math.round(executionMinutes(record)),recordedAt:record.updatedAt}};}
      }
    }
    if(source.kind==="planner"&&next.planner){
      const old=next.planner.records?.find(r=>r.blockId===source.id&&r.date===source.date),block=next.planner.blocks.find(b=>b.id===source.id);
      next.planner.records=(next.planner.records??[]).filter(r=>r.blockId!==source.id||r.date!==source.date);
      if((!record.cancelled||record.cancelledStatus)&&(old||block))next.planner.records.push({blockId:source.id,date:source.date,status:record.cancelledStatus??record.status,title:old?.title??block?.title??record.title,start:old?.start??block?.start??toTime(0),end:old?.end??block?.end??toTime(1),recordedAt:record.updatedAt});
    }
  }
  return next;
}
export function protectsPetRecords(old:AppState,next:AppState,doc:PetDocument|null){
  if(!doc)return true;
  for(const r of doc.records.filter(r=>!r.cancelled))for(const source of r.sources){
    if(source.kind==="routine"){
      const before=old.days.find(d=>d.date===source.date),after=next.days.find(d=>d.date===source.date);
      if(before?.routines.some(r=>r.id===source.id)&&after?.routines.some(r=>r.id===source.id)&&after.statuses[source.id]!==r.status)return false;
      if(before?.routines.some(r=>r.id===source.id)&&after?.routines.some(r=>r.id===source.id)&&after.activityFeedback?.[source.id]?.actualMinutes!==before.activityFeedback?.[source.id]?.actualMinutes)return false;
    }
    if(source.kind==="planner"){
      const a=old.planner?.records?.find(v=>v.blockId===source.id&&v.date===source.date),b=next.planner?.records?.find(v=>v.blockId===source.id&&v.date===source.date);
      if(a&&b?.status!==r.status)return false;
    }
  }
  return true;
}
export function commandAlreadyApplied(doc:PetDocument|null,input:PetRequest){
  const receipt=doc?.receipts.find(r=>r.key===input.key);
  if(receipt&&receipt.hash!==JSON.stringify(input.command))throw new PetError("이미 사용한 요청 ID예요. 내용을 다시 확인해주세요.",409);
  return !!receipt;
}
export function applyPetCommand(old:PetDocument|null,app:AppState,input:PetRequest,now=new Date(),sleep:SleepRecord[]=[]):{document:PetDocument;app:AppState;reactionId?:string}{
  app=structuredClone(app);
  const cmd=input.command,at=now.toISOString();let doc=old?compactPet(structuredClone(old),now):null,changedId:string|undefined;
  if(cmd.action==="adopt"){
    if(doc)throw new PetError("이미 함께하는 강아지가 있어요.",409);
    doc=newPetDocument(cmd.name,input.key,now);
  }else{
    if(!doc)throw new PetError("먼저 강아지와 함께 시작해주세요.",409);
    if(["bathe","buy","care_start","care_complete","care_cancel"].includes(cmd.action))applyCareCommand(doc,cmd,input.key,now);
    if(cmd.action==="settings"){doc.name=cmd.name;doc.visible=cmd.visible;doc.reducedMotion=cmd.reducedMotion;}
    if(cmd.action==="reset"){const care=doc.care,lastBathedAt=doc.lastBathedAt;doc=newPetDocument(doc.name,input.key,now);if(care)doc.care={...care,pending:null};doc.lastBathedAt=lastBathedAt;}
    if(cmd.action==="record"||cmd.action==="edit"){
      const v=cmd.record,start=Date.parse(v.start),end=Date.parse(v.end),earliest=Date.parse(doc.seed.at);
      if(end>now.getTime()||end<earliest||start>end||end-start>24*3600000||(v.type!=="meal"&&start===end)||(v.type==="meal"&&(start!==end||!v.fullness)))throw new PetError("실제 시각·분량을 확인해주세요. 최근 90일의 기록만 정정할 수 있어요.");
      if(!validExecutionBreaks(v)||(v.type==="meal"&&v.breaks?.length))throw new PetError("쉬는 시간은 실제 수행 구간 안에 겹치지 않게 입력해주세요.");
      if(v.source.date>localDate(now))throw new PetError("미래 계획은 실제 수행으로 반영할 수 없어요.");
      const oldRecord=cmd.action==="edit"?doc.records.find(r=>r.id===cmd.id&&!r.cancelled):undefined;
      if(cmd.action==="edit"&&!oldRecord)throw new PetError("수정할 기록이 없거나 보관 기간이 지났어요.",404);
      if(oldRecord&&!oldRecord.sources.some(s=>sourceKey(s)===sourceKey(v.source)))throw new PetError("원본 기록의 연결을 확인해주세요.",409);
      if((v.newTodo||v.todoComplete!==undefined)&&(!v.source.sessionId||v.source.kind!=="todo"))throw new PetError("To-do 실천 연결을 확인해주세요.");
      if(v.newTodo){
        if(oldRecord||v.linkTo||app.planner?.todos?.some(t=>t.id===v.source.id))throw new PetError("새 To-do 연결을 다시 확인해주세요.",409);
        if((app.planner?.todos?.length??0)>=200)throw new PetError("To-do는 최대 200개까지 저장할 수 있어요.");
        app.planner??={setupComplete:false,blocks:[],templates:[]};
        app.planner.todos=[...(app.planner.todos??[]),{id:v.source.id,title:v.newTodo.title,category:v.newTodo.category,status:"open",todayDate:v.source.date,location:"",notes:"",checklist:[]}];
      }
      if(v.linkTo&&v.source.sessionId)throw new PetError("추가 실천은 새 시간으로 기록하거나 기존 실천을 수정해주세요.");
      // A saved fact stays editable after its plan is moved or removed. Sleep still
      // requires its independently verified bed/wake records; new sources always validate.
      if(!oldRecord||v.source.kind==="sleep")validateSource(app,v.source,v.type,sleep);
      if(v.source.kind==="sleep"){
        const bed=sleep.find(r=>r.sessionDate===v.source.date&&r.kind==="bed"),wake=sleep.find(r=>r.sessionDate===v.source.date&&r.kind==="wake");
        if(v.start!==bed?.actualAt||v.end!==wake?.actualAt)throw new PetError("수면 실제 시각을 새로 불러와주세요.",409);
      }
      const sources=oldRecord?.sources??relatedSources(app,v.source);
      const linked=v.linkTo?doc.records.find(r=>r.id===v.linkTo&&!r.cancelled):undefined;
      if(v.linkTo&&!linked)throw new PetError("연결할 수행 기록을 다시 확인해주세요.",409);
      const occupied=doc.records.find(r=>!r.cancelled&&r.id!==oldRecord?.id&&r.id!==linked?.id&&r.sources.some(s=>sources.some(p=>sourceKey(p)===sourceKey(s))));
      if(occupied)throw new PetError("이 활동은 이미 반영했어요. 기존 기록을 수정하거나 연결해주세요.",409);
      if(linked){
        if(cmd.action!=="record"||linked.type!==v.type)throw new PetError("같은 종류의 실제 활동만 연결할 수 있어요.");
        linked.sources=[...linked.sources,...sources.filter(s=>!linked.sources.some(p=>sourceKey(p)===sourceKey(s)))];linked.updatedAt=at;
        linked.plans=captureExecutionPlans(app,linked.sources,now,linked.plans);
      }else{
        if(v.type!=="meal"&&doc.records.some(r=>!r.cancelled&&r.type!=="meal"&&r.id!==oldRecord?.id&&executionsOverlap(r,v)))throw new PetError("실제 수행 시간이 겹쳐요. 시간을 나누거나 같은 활동으로 연결해주세요.",409);
        const plannerSource=sources.find(s=>s.kind==="planner");
        const block=app.planner?.blocks.find(b=>b.id===plannerSource?.id);
        const todo=app.planner?.todos?.find(t=>t.id===(v.source.kind==="todo"?v.source.id:block?.todoId));
        const mental=block&&(block.mentalSource==="user"||block.mentalSource==="template")?block.mental:todo?.mental;
        const physical=block&&(block.physicalSource==="user"||block.physicalSource==="template")?block.physical:todo?.physical;
        const planned=oldRecord?oldRecord.burden?.planned:mental!==undefined||physical!==undefined?{mental,physical}:undefined;
        const actual=v.burden?.actual??oldRecord?.burden?.actual;
        const burden=planned||actual?{planned,actual}:undefined;
        const routineSource=sources.find(s=>s.kind==="routine");
        const routine=app.days.find(d=>d.date===routineSource?.date)?.routines.find(r=>r.id===routineSource?.id);
        const growthKind:PetExecution["growthKind"]=v.type==="study"&&(block?.category==="task"||todo?.category==="task")?"task":
          (v.type==="leisure"||v.type==="growth"||v.type==="study")&&routine?.activity?.domain==="reading"?"reading":v.type==="exercise"&&/산책|걷기|walk/i.test(v.title)?"walk":
          v.type==="exercise"&&/유산소|달리기|러닝|자전거|수영|cardio|running/i.test(v.title)?"cardio":undefined;
        if(todo&&v.title.length<=60){const previous=todo.title;todo.title=v.title;for(const linkedBlock of app.planner?.blocks??[])if(linkedBlock.todoId===todo.id&&linkedBlock.title===previous)linkedBlock.title=v.title;for(const entry of app.planner?.records??[])if(app.planner?.blocks.some(b=>b.id===entry.blockId&&b.todoId===todo.id)&&entry.title===previous)entry.title=v.title;}
        const record:PetExecution={growthKind:oldRecord&&oldRecord.type===v.type?oldRecord.growthKind:growthKind,id:oldRecord?.id??input.key,title:v.title,type:v.type,start:v.start,end:v.end,intensity:v.intensity,burden,fullness:v.type==="meal"?v.fullness:undefined,mealMinutes:v.type==="meal"?v.mealMinutes:undefined,breaks:v.breaks,status:v.status,...(v.todoComplete!==undefined?{todoComplete:v.todoComplete}:oldRecord?.todoComplete!==undefined?{todoComplete:oldRecord.todoComplete}:{}),sources:oldRecord?.sources??sources,cancelled:false,feeling:oldRecord?.feeling??"same",updatedAt:at};
        record.plans=oldRecord?oldRecord.plans:captureExecutionPlans(app,sources,now);
        doc.records=doc.records.filter(r=>r.id!==record.id);doc.records.push(record);changedId=record.id;
      }
    }
    if(cmd.action==="cancel"||cmd.action==="feeling"){
      const record=doc.records.find(r=>r.id===cmd.id&&!r.cancelled);
      if(!record)throw new PetError("해당 기록을 찾을 수 없어요.",404);
      if(cmd.action==="cancel"){record.cancelled=true;record.cancelledStatus=cmd.replacementStatus;}else record.feeling=cmd.feeling;
      record.updatedAt=at;
    }
  }
  // Every newly confirmed activity deserves recognition, including work and chores.
  // Edits, linking and idempotent retries never replay an earned reaction.
  const reactionId=cmd.action==="record"&&changedId?input.key:undefined;
  doc.receipts=[...doc.receipts.filter(r=>r.key!==input.key),{key:input.key,hash:JSON.stringify(cmd)}].slice(-100);
  return {document:doc,app:projectPetRecords(app,doc,cmd.action==="cancel"?[cmd.id]:[],changedId&&(cmd.action==="record"||cmd.action==="edit")&&cmd.record.todoComplete!==undefined?[changedId]:[]),reactionId};
}
