import assert from "node:assert/strict";
import test from "node:test";
import { plannerSchema,type Planner } from "../lib/planner-model";
import { applyPlannerStep,dropPlannerStep,emptyPlannerHistory,movePlannerStep,plannerHistoryLimit,plannerStep,PlannerHistoryConflict,pushPlannerStep,todoStepLabel } from "../lib/planner-history";

const block=(id:string,v={})=>({id,title:id,category:"study",kind:"once",date:"2027-01-01",weekdays:[],excludedDates:[],start:"10:00",end:"11:00",mental:3,physical:2,shade:1,location:"",task:"",...v});
const planner=(v={}):Planner=>plannerSchema.parse({setupComplete:true,templates:[],blocks:[block("a"),block("b",{start:"12:00",end:"13:00"}),block("c",{start:"14:00",end:"15:00"})],todos:[{id:"t",title:"과제"}],...v});
const record={blockId:"a",date:"2027-01-01",status:"done" as const,title:"a",start:"10:00",end:"11:00",recordedAt:"2027-01-01T03:00:00Z"};

test("제거를 되돌리면 원래 순서로 돌아오고 다시 실행할 수 있다",()=>{
  const before=planner(),after={...before,blocks:before.blocks.filter(b=>b.id==="c")},step=plannerStep(before,after,"제거")!;
  const undone=applyPlannerStep(after,step,"undo");assert.deepEqual(undone,before);
  assert.deepEqual(applyPlannerStep(undone,step,"redo"),after);
});
test("되돌려도 그 사이 남긴 실천 기록과 다른 To-do 변경은 유지한다",()=>{
  const before=planner(),after={...before,blocks:before.blocks.map(b=>b.id==="b"?{...b,start:"16:00",end:"17:00"}:b)};
  const later=planner({blocks:after.blocks,records:[record],todos:[{id:"t",title:"과제",status:"done"}]});
  const undone=applyPlannerStep(later,plannerStep(before,after,"시간")!,"undo",new Set(["a"]));
  assert.equal(undone.blocks[1].start,"12:00");assert.equal(undone.records?.length,1);assert.equal(undone.todos?.[0].status,"done");
});
test("그 뒤에 달라진 항목이나 실천을 기록한 새 일정은 덮어쓰지 않는다",()=>{
  const before=planner(),after=planner({blocks:[...before.blocks,block("d",{start:"18:00",end:"19:00"})]}),step=plannerStep(before,after,"추가")!;
  assert.throws(()=>applyPlannerStep(after,step,"undo",new Set(["d"])),PlannerHistoryConflict);
  assert.throws(()=>applyPlannerStep({...after,blocks:after.blocks.map(b=>b.id==="d"?{...b,title:"변경"}:b)},step,"undo"),PlannerHistoryConflict);
  assert.deepEqual(applyPlannerStep(after,step,"undo"),before);
});
test("색상도 되돌리고, 바뀐 것이 없으면 기록하지 않는다",()=>{
  const before=planner(),after=planner({categoryColors:{study:10}}),step=plannerStep(before,after,"색상")!;
  assert.equal(applyPlannerStep(after,step,"undo").categoryColors,undefined);assert.equal(applyPlannerStep(before,step,"redo").categoryColors?.study,10);
  assert.equal(plannerStep(before,planner(),"없음"),null);
});
test("새 변경은 다시 실행 목록을 비우고 최근 30개만 남긴다",()=>{
  const before=planner(),step=plannerStep(before,planner({blocks:[]}),"제거",[])!;
  let h=pushPlannerStep(emptyPlannerHistory,step);h=movePlannerStep(h,"undo",[]);
  assert.deepEqual([h.past.length,h.future.length],[0,1]);assert.equal(movePlannerStep(h,"redo",[]).past.length,1);assert.equal(dropPlannerStep(h,"redo").future.length,0);
  for(let n=0;n<40;n++)h=pushPlannerStep(h,step);
  assert.deepEqual([h.past.length,h.future.length],[plannerHistoryLimit,0]);
});
test("To-do 변경 이름을 구분한다",()=>{
  const p=planner();
  assert.equal(todoStepLabel(p,planner({todos:[]})),"‘과제’ To-do 삭제");assert.equal(todoStepLabel(p,planner({todos:[{id:"t",title:"과제",status:"done"}]})),"‘과제’ To-do 완료");
});
