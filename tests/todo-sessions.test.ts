import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { defaultAnswers,defaultSchedule,stateSchema,type AppState } from "../lib/model";
import { emptyPlanner,plannerTodoSchema,plannerBlockSchema } from "../lib/planner-model";
import { newPetDocument } from "../lib/pet-engine";
import { applyJournalCommand,protectsActivityJournal } from "../lib/activity-journal";
import { petRequestSchema,sourceKey,type PetExecution,type PetRequest } from "../lib/pet-model";
import { projectPetRecords } from "../lib/pet-actions";
import { actualSegmentsForDate,separateActualSegmentsForDate,todoExecutionTotals } from "../lib/planner-actual";
import { buildRoutineEvidence } from "../lib/routine-evidence";
import { calendarRows } from "../lib/planner-grid";
import { toggleTodo } from "../lib/planner-todos";
const date="2026-12-05",now=new Date(date+"T20:00:00+09:00"),at=(s:string)=>new Date(date+"T"+s+":00+09:00").toISOString();
const app=():AppState=>({version:1,consentAt:now.toISOString(),consentVersion:"2026-10-growth-v1",answers:{...defaultAnswers,name:"실천 검증"},schedule:defaultSchedule,days:[],inbody:[],planner:{...emptyPlanner(),todos:[plannerTodoSchema.parse({id:"task",title:"과제",category:"task",todayDate:date})]}});
const request=(start="10:00",end="10:30",complete=false):PetRequest=>({key:randomUUID(),revision:0,appRevision:1,command:{action:"record",record:{title:"과제",type:"study",start:at(start),end:at(end),source:{kind:"todo",id:"task",date,sessionId:randomUUID()},intensity:"moderate",status:"done",todoComplete:complete}}});
const game=()=>newPetDocument("솜이",randomUUID(),new Date(date+"T08:00:00+09:00"));

test("한 To-do에 같은 날 여러 실제 시간을 기록하며 계획·보관함과 분리한다",()=>{
 const before=app(),first=applyJournalCommand(game(),before,request(),now),second=applyJournalCommand(first.document,first.app,request("11:00","11:20"),now);
 assert.equal(second.app.activityJournal?.records.length,2);assert.deepEqual(todoExecutionTotals(second.app.activityJournal!.records).get("task"),{minutes:50,count:2});
 assert.equal(second.app.planner?.todos?.[0].status,"open");assert.equal(second.app.planner?.blocks.length,0);assert.equal(second.app.planner?.templates.length,0);stateSchema.parse(second.app);assert.equal(before.activityJournal,undefined);
 assert.equal(second.app.activityJournal?.records[0].sources[0].id,"task");
});
test("실천 수정·취소와 To-do 완료는 독립적이고 무관한 투영이 완료를 되살리지 않는다",()=>{
 let result=applyJournalCommand(game(),app(),request("10:00","10:30",true),now);assert.equal(result.app.planner?.todos?.[0].status,"done");
 const reopened={...result.app,planner:toggleTodo(result.app.planner!,"task",now)};
 assert.equal(projectPetRecords(reopened,result.document!).planner?.todos?.[0].status,"open");
 const old=result.app.activityJournal!.records[0],edit=request("10:00","10:20");if(edit.command.action!=="record")throw Error();edit.command={action:"edit",id:old.id,record:{...edit.command.record,source:old.sources[0]}};
 result=applyJournalCommand(result.document,reopened,edit,now);assert.equal(result.app.activityJournal?.records.length,1);assert.equal(result.app.planner?.todos?.[0].status,"open");assert.equal(todoExecutionTotals(result.app.activityJournal!.records).get("task")?.minutes,20);
 result=applyJournalCommand(result.document,result.app,{key:randomUUID(),revision:0,appRevision:1,command:{action:"cancel",id:old.id}},now);assert.equal(todoExecutionTotals(result.app.activityJournal!.records).size,0);assert.equal(result.app.planner?.todos?.[0].status,"open");
});
test("새 To-do와 실제 기록은 함께 생성하고 실패 시 원래 상태를 바꾸지 않는다",()=>{
 const before=app(),r=request();if(r.command.action!=="record")throw Error();r.command.record.source.id=randomUUID();r.command.record.newTodo={title:"새 활동",category:"exercise"};r.command.record.type="exercise";r.command.record.title="새 활동";
 const result=applyJournalCommand(null,before,r,now);assert.equal(result.document,null);assert.equal(result.app.planner?.todos?.length,2);assert.equal(result.app.activityJournal?.records.length,1);assert.equal(result.app.planner?.templates.length,0);stateSchema.parse(result.app);
 const bad=structuredClone(r);if(bad.command.action!=="record")throw Error();bad.command.record.end=new Date(now.getTime()+60000).toISOString();assert.throws(()=>applyJournalCommand(null,before,bad,now));assert.equal(before.planner?.todos?.length,1);
 assert.equal(protectsActivityJournal(before,result.app),false);
});
test("서로 다른 세션도 중복된 출처·실제 시간 겹침·미래 시간은 허용하지 않는다",()=>{
 const r=request(),first=applyJournalCommand(game(),app(),r,now);assert.throws(()=>applyJournalCommand(first.document,first.app,{...r,key:randomUUID()},now),/이미 반영/);
 assert.throws(()=>applyJournalCommand(first.document,first.app,request("10:15","10:45"),now),/겹쳐/);
 assert.throws(()=>applyJournalCommand(first.document,first.app,request("20:00","21:00"),now),/실제 시각/);
 const spoof=request();if(spoof.command.action!=="record")throw Error();spoof.command.record.source.kind="planner";assert.equal(petRequestSchema.safeParse(spoof).success,false);
});
test("실제 블록은 자정·쉬는 시간·취소를 반영하고 정리 보기에서도 숨기지 않는다",()=>{
 const record:PetExecution={id:"overnight",title:"밤 과제",type:"study",status:"done",intensity:"moderate",start:at("23:30"),end:new Date("2026-12-06T01:00:00+09:00").toISOString(),breaks:[{start:new Date("2026-12-06T00:00:00+09:00").toISOString(),end:new Date("2026-12-06T00:15:00+09:00").toISOString()}],sources:[{kind:"todo",id:"task",date,sessionId:randomUUID()}],feeling:"same",updatedAt:now.toISOString(),cancelled:false};
 const before=JSON.stringify(record);assert.deepEqual(actualSegmentsForDate([record],date).map(s=>[s.from,s.until]),[[1410,1440]]);assert.deepEqual(actualSegmentsForDate([record],"2026-12-06").map(s=>[s.from,s.until]),[[15,60]]);
 assert.equal(actualSegmentsForDate([{...record,cancelled:true}],date).length,0);assert.deepEqual(todoExecutionTotals([record,record]).get("task"),{minutes:75,count:1});
 const rows=calendarRows(emptyPlanner(),date,true,[record]);assert.ok(rows.some(r=>r.kind==="slot"&&r.from===1410));assert.ok(rows.some(r=>r.kind==="slot"&&r.from===30));assert.equal(JSON.stringify(record),before);
});
test("식사와 다른 실제 기록이 겹쳐도 표시 열을 나누며 재계산은 원본을 수정하지 않는다",()=>{
 const r=request();if(r.command.action!=="record")throw Error();const first=applyJournalCommand(null,app(),r,now),record=first.app.activityJournal!.records[0];
 const meal:PetExecution={...record,id:"meal",type:"meal",start:at("10:20"),end:at("10:20"),mealMinutes:15,fullness:60,sources:[{kind:"manual",id:"meal",date}]};
 const rows=actualSegmentsForDate([record,meal],date);assert.equal(rows.length,2);assert.ok(rows.every(r=>r.lanes===2));assert.notEqual(rows[0].lane,rows[1].lane);
 assert.equal(sourceKey({kind:"todo",id:"task",date}),`todo:${date}:task`);
});


test("여러 세션이 동일한 To-do 예상 시간을 중복 합산하지 않는다",()=>{
 const before=app();before.planner!.todos![0].estimate=60;
 const first=applyJournalCommand(null,before,request(),now),second=applyJournalCommand(null,first.app,request("11:00","11:30"),now),e=buildRoutineEvidence(second.app,date,now);
 assert.equal(e.summary.comparedPlannedMinutes,60);assert.equal(e.summary.actualMinutes,60);assert.equal(e.summary.ratio,1);
});


test("예정대로 수행한 블록은 확인 배지로 합치되 이동·부분·독립 기록은 실제 시간에 남긴다",()=>{
 const before=app();before.planner!.blocks=[plannerBlockSchema.parse({id:"class",title:"수업",category:"study",kind:"once",date,weekdays:[],start:"10:00",end:"10:30",mental:3,physical:2,shade:1,location:"",task:""})];
 const r=request();if(r.command.action!=="record")throw Error();r.command.record.source={kind:"planner",id:"class",date};delete r.command.record.todoComplete;
 const saved=applyJournalCommand(null,before,r,now),records=saved.app.activityJournal!.records,original=JSON.stringify(records);
 assert.equal(actualSegmentsForDate(records,date,saved.app.planner).length,1);assert.equal(separateActualSegmentsForDate(records,date,saved.app.planner!).length,0);
 const moved=structuredClone(saved.app.planner!);moved.blocks[0].start="11:00";moved.blocks[0].end="11:30";assert.equal(separateActualSegmentsForDate(records,date,moved).length,1);
 assert.equal(separateActualSegmentsForDate([{...records[0],end:at("10:20")}],date,saved.app.planner!).length,1);
 assert.equal(separateActualSegmentsForDate([{...records[0],sources:[{kind:"todo",id:"task",date,sessionId:randomUUID()}]}],date,saved.app.planner!).length,1);
 assert.equal(JSON.stringify(records),original);
});
