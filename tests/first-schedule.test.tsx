import test from "node:test";
import assert from "node:assert/strict";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {firstSchedulePlanner,newFirstScheduleDraft,firstScheduleBlock,registerFirstSchedule,firstScheduleEnded,firstScheduleDate} from "../lib/first-schedule";
import {plannerSchema,emptyPlanner} from "../lib/planner-model";
import {changePlannerBlock} from "../lib/planner-placement";
import {defaultAnswers,defaultSchedule,stateSchema,type AppState} from "../lib/model";
import {FirstScheduleGuide} from "../components/first-schedule-guide";

const now=new Date("2026-12-06T12:00:00+09:00"),date="2026-12-06";
const draft=()=>({...newFirstScheduleDraft(date),title:"나의 수업",start:"09:00",end:"10:00"});
test("첫 등록은 사용자가 입력한 일정만 만들며 미입력 부담과 실제 수행은 추정하지 않는다",()=>{
 const initial=firstSchedulePlanner(),block=firstScheduleBlock(draft(),"first");
 const next=registerFirstSchedule(initial,changePlannerBlock(initial,block,{date,scope:"all",groupId:block.id,keep:false},()=>"id"),now);
 assert.equal(block.mentalSource,"unknown");assert.equal(block.physicalSource,"unknown");assert.equal(block.kind,"once");
 assert.equal(next.blocks.length,1);assert.equal(next.templates.length,0);assert.equal(next.records,undefined);
 assert.deepEqual(next.gettingStarted,{status:"registered",blockId:"first",date,registeredAt:now.toISOString()});
 assert.deepEqual(plannerSchema.parse(JSON.parse(JSON.stringify(next))),JSON.parse(JSON.stringify(next)));
});
test("열기·미루기만으로 등록 완료가 되지 않으며 기존 사용자에게 첫 안내를 추가하지 않는다",()=>{
 const p=firstSchedulePlanner();assert.equal(registerFirstSchedule(p,{...p,gettingStarted:{status:"deferred"}},now).gettingStarted?.status,"deferred");
 const existing=emptyPlanner();assert.equal(registerFirstSchedule(existing,{...existing,blocks:[firstScheduleBlock(draft(),"old")]},now).gettingStarted,undefined);
 assert.equal(plannerSchema.parse(existing).gettingStarted,undefined);
});
test("최초 저장 이력은 삭제·되돌리기·이후 일정 추가에도 유지한다",()=>{
 const p=firstSchedulePlanner(),next=registerFirstSchedule(p,{...p,blocks:[firstScheduleBlock(draft(),"first")]},now);
 const deleted=registerFirstSchedule(next,{...p,blocks:[]},now);assert.deepEqual(deleted.gettingStarted,next.gettingStarted);
 const dismissed=registerFirstSchedule(next,{...next,gettingStarted:{...next.gettingStarted!,status:"registered",blockId:"first",date,registeredAt:now.toISOString(),dismissed:true}},now);
 assert.equal(dismissed.gettingStarted?.status==="registered"&&dismissed.gettingStarted.dismissed,true);
});
test("이름·실제 입력 시간·반복 요일·기간을 검사하고 야간 일정은 허용한다",()=>{
 assert.throws(()=>firstScheduleBlock(newFirstScheduleDraft(date),"a"));
 assert.throws(()=>firstScheduleBlock({...draft(),end:""},"a"));
 assert.throws(()=>firstScheduleBlock({...draft(),end:"09:00"},"a"));
 assert.throws(()=>firstScheduleBlock({...draft(),repeat:true,weekdays:[]},"a"));
 assert.throws(()=>firstScheduleBlock({...draft(),repeat:true,noEnd:false,until:"2026-12-05"},"a"));
 assert.throws(()=>firstScheduleBlock({...draft(),repeat:true,weekdays:[1],noEnd:false,until:date},"a"));
 const repeating=firstScheduleBlock({...draft(),repeat:true,weekdays:[1,3],noEnd:false,until:"2027-01-06",mental:4},"a");
 assert.deepEqual(repeating.weekdays,[1,3]);assert.equal(repeating.mentalSource,"user");assert.equal(repeating.until,"2027-01-06");
 assert.equal(firstScheduleDate(repeating),"2026-12-07");
 const night=firstScheduleBlock({...draft(),start:"23:00",end:"01:00"},"night");
 assert.equal(firstScheduleEnded(night,date,new Date("2026-12-07T00:59:00+09:00")),false);
 assert.equal(firstScheduleEnded(night,date,new Date("2026-12-07T01:00:00+09:00")),true);
});
test("계정 상태 스키마는 첫 일정 진행 상태를 왕복 보존하고 잘못된 상태를 거부한다",()=>{
 const app:AppState={version:1,consentAt:now.toISOString(),consentVersion:"2026-10-growth-v1",answers:{...defaultAnswers,name:"테스트"},schedule:defaultSchedule,days:[],inbody:[],planner:firstSchedulePlanner()};
 assert.deepEqual(stateSchema.parse(JSON.parse(JSON.stringify(app))).planner?.gettingStarted,{status:"active"});
 assert.equal(plannerSchema.safeParse({...emptyPlanner(),gettingStarted:{status:"registered"}}).success,false);
});
test("첫 안내는 실제 행동과 선택적 강아지를 설명하고 미래 실천을 유도하지 않는다",()=>{
 const props={resuming:false,busy:false,canCheck:false,onStart(){},onLater(){},onDone(){},onChecks(){},onPet(){}};
 const welcome=renderToStaticMarkup(createElement(FirstScheduleGuide,{...props,phase:"welcome"}));assert.ok(welcome.includes("첫 일정 등록하기"));assert.ok(welcome.includes("나중에 할게요"));
 const saved=renderToStaticMarkup(createElement(FirstScheduleGuide,{...props,phase:"saved"}));assert.ok(saved.includes("일정 하나 더 등록"));assert.ok(!saved.includes("실천 체크 열기"));
 const ended=renderToStaticMarkup(createElement(FirstScheduleGuide,{...props,phase:"saved",canCheck:true}));assert.ok(ended.includes("실천 체크 열기"));
 const done=renderToStaticMarkup(createElement(FirstScheduleGuide,{...props,phase:"executed"}));assert.ok(done.includes("강아지 만나기 · 선택"));
});
