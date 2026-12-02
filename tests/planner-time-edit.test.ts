import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyPlanner, type PlannerBlock } from "../lib/planner-model";
import { occursOn } from "../lib/planner";
import { applyTimeEdit, dragTimes, timeEditConflicts, plannerTimeRecord, plannerTimeExecution, type TimeEdit } from "../lib/planner-time-edit";
import type { PetExecution } from "../lib/pet-model";
import { PlannerTimeChangeDialog } from "../components/planner-time-change-dialog";
import { PlannerCalendarBlocks } from "../components/planner-calendar-blocks";
import { calendarRows } from "../lib/planner-grid";

const block=(v:Partial<PlannerBlock>={}):PlannerBlock=>({id:"lesson",title:"수업",kind:"fixed",date:"2026-12-01",until:"2026-12-31",weekdays:[2,4],excludedDates:[],start:"09:10",end:"10:00",category:"study",location:"",task:"",mental:3,physical:2,shade:1,...v});
const edit=(v:Partial<TimeEdit>={}):TimeEdit=>({blockId:"lesson",date:"2026-12-03",targetDate:"2026-12-04",start:"10:10",end:"11:00",...v});
const plan=(b=block())=>({...emptyPlanner(),blocks:[b],templates:[{id:"template",title:b.title,category:b.category,location:b.location,task:b.task,start:b.start,end:b.end,mental:b.mental,physical:b.physical,shade:b.shade}],records:[{blockId:b.id,date:"2026-12-01",status:"done" as const,title:b.title,start:b.start,end:b.end,recordedAt:"2026-12-01T01:00:00.000Z"}]});

test("15분 이동은 원래 분·정확한 소요 시간을 보존하고 하루 경계에서 멈춘다",()=>{
  assert.deepEqual(dragTimes(550,600,17,"move"),{start:565,end:615});
  assert.deepEqual(dragTimes(10,70,-100,"move"),{start:0,end:60});
  assert.deepEqual(dragTimes(1400,1430,100,"move"),{start:1410,end:1440});
  assert.deepEqual(dragTimes(550,600,500,"start"),{start:585,end:600});
  assert.deepEqual(dragTimes(550,600,-500,"end"),{start:550,end:565});
  assert.deepEqual(dragTimes(550,600,-30,"start"),{start:520,end:600});
});
test("이번 반복 일정만 이동하면 원래 날짜를 제외하고 예외 일정을 만든다",()=>{
  const p=plan(),snapshot=structuredClone(p),next=applyTimeEdit(p,edit(),"date",()=>"exception");
  assert.equal(occursOn(next.blocks[0],"2026-12-03"),false);
  assert.equal(occursOn(next.blocks[0],"2026-12-08"),true);
  assert.equal(next.blocks[1].date,"2026-12-04");assert.equal(next.blocks[1].kind,"once");
  assert.equal(next.blocks[1].start,"10:10");assert.equal(next.blocks[1].groupId,"lesson");
  assert.deepEqual(next.records,p.records);assert.deepEqual(next.templates,p.templates);assert.deepEqual(p,snapshot);
});
test("이번 이후 변경은 과거 계획과 수행 기록을 보존하고 반복 요일·종료일을 이동한다",()=>{
  const p=plan(block({excludedDates:["2026-12-10"]})),next=applyTimeEdit(p,edit(),"future",()=>"future");
  assert.equal(next.blocks[0].until,"2026-12-02");assert.equal(next.blocks[0].start,"09:10");
  const future=next.blocks[1];assert.equal(future.date,"2026-12-04");assert.equal(future.until,"2027-01-01");
  assert.deepEqual(future.weekdays,[3,5]);assert.deepEqual(future.excludedDates,["2026-12-11"]);
  assert.deepEqual(next.records,p.records);
});
test("전체 변경도 라이브러리와 실제 수행 기록을 수정하지 않는다",()=>{
  const p=plan(),next=applyTimeEdit(p,edit(),"all",()=>"new");
  assert.equal(next.blocks.length,1);assert.equal(next.blocks[0].id,"lesson");assert.equal(next.blocks[0].date,"2026-12-02");
  assert.deepEqual(next.records,p.records);assert.deepEqual(next.templates,p.templates);
});
test("단일 일정은 ID와 할 일 연결을 유지하며 날짜·시간만 변경한다",()=>{
  const p={...plan(block({kind:"once",date:"2026-12-03",weekdays:[],todoId:"todo"})),todos:[{id:"todo",title:"할 일",status:"open" as const,location:"",notes:"",checklist:[]}]};
  const next=applyTimeEdit(p,edit(),"date",()=>"unused");
  assert.equal(next.blocks[0].id,"lesson");assert.equal(next.blocks[0].todoId,"todo");assert.deepEqual(next.todos,p.todos);
});
test("24시 종료를 지원하며 잘못된 범위와 자정을 넘는 원본은 거부한다",()=>{
  assert.equal(applyTimeEdit(plan(),edit({start:"23:00",end:"00:00"}),"date",()=>"late").blocks[1].end,"00:00");
  assert.throws(()=>applyTimeEdit(plan(),edit({start:"10:00",end:"09:00"}),"date",()=>"bad"));
  assert.throws(()=>applyTimeEdit(plan(block({start:"23:00",end:"01:00"})),edit(),"date",()=>"night"),/자정/);
  assert.throws(()=>applyTimeEdit(plan(),edit({date:"2026-12-02"}),"date",()=>"invalid"),/다시 확인/);
});
test("이동은 쉬는 시간도 이동하지만 리사이즈는 쉬는 시각을 보존하고 잘림을 거부한다",()=>{
  const p=plan(block({start:"09:00",end:"12:00",breakStart:"10:00",breakEnd:"10:30"}));
  const moved=applyTimeEdit(p,edit({start:"10:00",end:"13:00"}),"date",()=>"move").blocks[1];
  assert.equal(moved.breakStart,"11:00");assert.equal(moved.breakEnd,"11:30");
  const resized=applyTimeEdit(p,edit({start:"09:30",end:"12:00"}),"date",()=>"resize").blocks[1];
  assert.equal(resized.breakStart,"10:00");assert.equal(resized.breakEnd,"10:30");
  assert.throws(()=>applyTimeEdit(p,edit({start:"10:15",end:"12:00"}),"date",()=>"bad"),/쉬는 시간/);
});
test("겹침은 확인 대상으로 반환하되 유효한 변경을 막거나 다른 블록을 밀지 않는다",()=>{
  const p=plan();p.blocks.push(block({id:"other",kind:"once",date:"2026-12-04",start:"10:00",end:"12:00"}));
  assert.ok(timeEditConflicts(p,edit(),"date").length>0);
  assert.deepEqual(applyTimeEdit(p,edit(),"date",()=>"exception").blocks.find(b=>b.id==="other"),p.blocks[1]);
  const html=renderToStaticMarkup(createElement(PlannerTimeChangeDialog,{planner:p,block:p.blocks[0],edit:edit(),busy:false,onClose:()=>{},onConfirm:async()=>{}}));
  assert.match(html,/이번 일정만/);assert.match(html,/이번 이후 반복 일정/);assert.match(html,/전체 반복 일정/);assert.match(html,/겹침을 유지하고 저장/);
});
test("선택된 블록은 겹침과 쉬는 구간이 있어도 독립적으로 렌더링하고 위아래 손잡이를 제공한다",()=>{
  const p=plan(block({start:"09:00",end:"12:00",breakStart:"10:00",breakEnd:"10:30"}));
  p.blocks.push(block({id:"overlap",start:"09:30",end:"11:00"}));
  const html=renderToStaticMarkup(createElement(PlannerCalendarBlocks,{planner:p,date:"2026-12-03",today:"2026-12-03",rows:calendarRows(p,"2026-12-03",false),busy:false,selecting:false,onEdit:()=>{},onMark:()=>{},onCompleteTodo:()=>{},timeControls:{selected:{id:"lesson",date:"2026-12-03"},dragging:false,onStart:()=>{},onSelect:()=>{},consumeClick:()=>false}}));
  assert.match(html,/수업 시작 시간 조절/);assert.match(html,/수업 종료 시간 조절/);assert.match(html,/is-time-selected/);
});
test("완료한 반복 일정을 이동해도 원래 수행 기록을 찾아 중복 수행으로 처리하지 않는다",()=>{
  const p=plan();p.records[0]={...p.records[0],date:"2026-12-03"};
  const actual={id:"actual",sources:[{kind:"planner",id:"lesson",date:"2026-12-03"}]} as PetExecution;
  const next=applyTimeEdit(p,edit(),"date",()=>"moved"),moved=next.blocks.find(b=>b.id==="moved")!;
  assert.equal(plannerTimeRecord(next,moved,"2026-12-04")?.status,"done");
  assert.equal(plannerTimeExecution([actual],moved,"2026-12-04"),actual);
  const twice=applyTimeEdit(next,edit({blockId:"moved",date:"2026-12-04",targetDate:"2026-12-05"}),"date",()=>"unused");
  assert.equal(plannerTimeExecution([actual],twice.blocks.find(b=>b.id==="moved")!,"2026-12-05"),actual);
  assert.deepEqual(twice.records,p.records);
});
