import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { calculateBurden,burdenProfile,burdenWindow } from "../lib/life-burden";
import { lifeBurdenSchema } from "../lib/life-burden-model";
import { plannedLifeBurden } from "../lib/planned-life-burden";
import { newPetDocument,calculatePet } from "../lib/pet-engine";
import { companionView } from "../lib/companion-view";
import { activityBadge,CompanionProgress } from "../components/companion-progress";
import { applyJournalCommand } from "../lib/activity-journal";
import { createStateHandlers } from "../lib/state-api";
import { stateSchema,defaultAnswers,defaultSchedule,type AppState } from "../lib/model";
import { type EffectType,type PetExecution,type PetDocument,petRequestSchema } from "../lib/pet-model";
const start=Date.parse("2026-11-01T00:00:00+09:00"),date=(h:number)=>new Date(start+h*3600000).toISOString();
const now=new Date(date(24));
const record=(type:EffectType,from:number,until:number,extra:Partial<PetExecution>={}):PetExecution=>({id:`${type}-${from}`,title:type,type,start:date(from),end:date(until),intensity:"moderate",sources:[{kind:"manual",id:`source-${type}-${from}`,date:date(from).slice(0,10)}],status:"done",cancelled:false,feeling:"same",updatedAt:date(until),...extra});
const reference=()=>[record("sleep",0,7),record("study",7,17),record("meal",20,20,{mealMinutes:180,fullness:80}),record("commute",20,22),record("rest",22,24)];
const app=(records:PetExecution[]=[]):AppState=>({version:1,consentAt:date(0),consentVersion:"2026-10-growth-v1",answers:{...defaultAnswers,name:"검증"},schedule:defaultSchedule,days:[],inbody:[],activityJournal:{records,receipts:[]}});
const near=(a:number|null,b:number)=>assert.ok(a!==null&&Math.abs(a-b)<1e-6,`${a} != ${b}`);
test("7시간 수면·10시간 일·3시간 식사·2시간 이동·2시간 휴식은 정확히 24시간·80점",()=>{
 const rows=reference(),snapshot=structuredClone(rows),v=calculateBurden(rows,now);
 near(v.coverageMinutes,1440);near(v.unknownMinutes,0);near(v.score,80);assert.equal(v.status,"complete");
 near(v.contributions.reduce((n,c)=>n+c.points,30),80);assert.deepEqual(rows,snapshot);
 near(calculateBurden([...rows].reverse(),now).score,80);
});
test("미기록·시각만 있는 식사·미래·취소 기록을 회복이나 0점으로 만들지 않는다",()=>{
 const empty=calculateBurden([],now);assert.equal(empty.score,null);assert.equal(empty.status,"missing");near(empty.unknownMinutes,1440);
 const meal=record("meal",20,20,{fullness:80});near(burdenWindow([meal],now).coverageMinutes,0);
 assert.equal(calculateBurden([record("study",24,25),record("study",0,1,{cancelled:true})],now).score,null);
 const partial=calculateBurden([record("study",23,24)],now);near(partial.score,39);near(partial.coverageMinutes,60);assert.equal(partial.status,"partial");
});
test("겹친 구간·같은 활동 연결은 한 번만 집계하고 쉬는 구간은 제외한다",()=>{
 const r=record("study",0,2,{sources:[{kind:"planner",id:"p",date:"2026-11-01"},{kind:"todo",id:"t",date:"2026-11-01"}]});
 near(burdenWindow([r,r,record("study",1,2)],now).coverageMinutes,120);
 near(burdenWindow([r,r,record("study",1,2)],now).score,48);
 const pause={start:date(1),end:date(1.5)};near(burdenWindow([{...r,breaks:[pause]}],now).coverageMinutes,90);
 const overlappedMeal=record("meal",2,2,{mealMinutes:60,fullness:60});near(burdenWindow([r,overlappedMeal],now).score,48);
});
test("최근 24시간 경계로 자르고 실제 부담 점수를 계획 점수보다 우선한다",()=>{
 const r=record("study",-1,1,{intensity:"high",burden:{planned:{mental:5},actual:{mental:3}}});
 near(burdenWindow([r],now).score,39);near(burdenWindow([r],now).coverageMinutes,60);
 const full=reference().map(r=>r.type==="study"?{...r,burden:{actual:{mental:5}}}:r);
 near(burdenWindow(full,now).raw,116);near(burdenWindow(full,now).score,100);
});
test("개인화는 14일·활동 변화·주 단위를 기다리고 중지 및 작은 보정 폭을 지킨다",()=>{
 const records:PetExecution[]=[],feedback=[];
 for(let i=0;i<28;i++){
   const h=i*24;records.push(record("sleep",h,h+7),record("study",h+7,h+12+i%4),record("rest",h+14,h+17+i%3));
   const at=new Date(start+(h+23)*3600000).toISOString();feedback.push({date:at.slice(0,10),at,stress:5,energy:1});
 }
 // Feedback dates use the Korean date corresponding to the actual timestamp.
 for(const f of feedback)f.date=new Date(Date.parse(f.at)+9*3600000).toISOString().slice(0,10);
 const settings={enabled:true,feedback};lifeBurdenSchema.parse(settings);
 assert.equal(burdenProfile(records,{enabled:true,feedback:feedback.slice(0,13)},new Date(date(28*24))).personalized,false);
 const profile=burdenProfile(records,settings,new Date(date(28*24)));assert.ok(profile.personalized);assert.ok(profile.days>=14);
 for(const value of Object.values(profile.multipliers)){assert.ok(value>=.7&&value<=1.3);assert.ok(Math.abs(value-1)<=.05*profile.updatedWeeks+1e-8);}
 assert.equal(burdenProfile(records,{...settings,enabled:false},new Date(date(28*24))).personalized,false);
 const constant=Array.from({length:28},(_,i)=>[record("sleep",i*24,i*24+7),record("study",i*24+7,i*24+17)]).flat();
 assert.equal(burdenProfile(constant,settings,new Date(date(28*24))).personalized,false);
});
test("새 부담 계산은 기존 성장·체력·포만감과 실제 수행 원본을 바꾸지 않는다",()=>{
 const d=newPetDocument("솜이","pet",new Date(date(0)));d.records=reference();const state=app(d.records),before=structuredClone(d);
 const old=calculatePet(d,now),view=companionView(d,state,now);near(view.stats.stress,80);
 for(const key of ["fitnessTotalXP","learningTotalXP","stamina","fullness","learningLevel"] as const)near(view.stats[key],old.stats[key]);
 assert.deepEqual(d,before);assert.equal(view.baseState,"tired");
 const empty=companionView(newPetDocument("솜이","none",now),app(),now);assert.equal(empty.burden?.score,null);
});
test("식사 시간·이동 기록은 명령 저장과 취소 후 동일한 원본에서 재계산한다",()=>{
 let state=app(),document:PetDocument|null=newPetDocument("솜이","p",new Date(date(0)));
 const input=petRequestSchema.parse({key:"09a63d09-2113-4be4-86da-606271746450",revision:0,appRevision:1,command:{action:"record",record:{title:"식사",type:"meal",start:date(20),end:date(20),fullness:80,mealMinutes:60,source:{kind:"manual",id:"meal",date:"2026-11-01"}}}});
 const result=applyJournalCommand(document,state,input,now);state=result.app;document=result.document;
 near(state.activityJournal!.records[0].mealMinutes!,60);near(companionView(document!,state,now).burden!.score,28);
 const cancelled=applyJournalCommand(document,state,{...input,key:"d62803af-c2ad-4ef4-a934-6b7df5cc7141",command:{action:"cancel",id:input.key}},now);
 assert.equal(companionView(cancelled.document!,cancelled.app,now).burden?.score,null);
});
test("활동 UI는 한 활동 한 줄·이모지·성장과 현재 상태·미확인 시간을 구분한다",()=>{
 const state=app(reference()),document=newPetDocument("솜이","p",new Date(date(0)));document.records=reference();document.records[1].growthKind="task";
 assert.equal(activityBadge(document.records[1]).emoji,"📖");assert.equal(activityBadge(record("work",0,1)).emoji,"💻");assert.equal(activityBadge(record("exercise",0,1)).emoji,"🏋️");
 const html=renderToStaticMarkup(createElement(CompanionProgress,{app:state,pet:{document,view:companionView(document,state,now),revision:1,appRevision:1},busy:false,onSave:async()=>{},onEdit:()=>{}}));
 for(const text of ["함께 쌓은 성장","최근 24시간","강아지에게 반영된 실천","전체 기록 보기","오늘 마음과 컨디션","목표 점수가 아니에요"])assert.ok(html.includes(text));
});
test("피드백은 기존 인증된 상태 API로 검증·저장·재조회되고 계정끼리 섞이지 않는다",async()=>{
 const store=new Map<string,{payload:string;revision:number}>();let user="a";
 const handler=createStateHandlers(async()=>user,{get:async id=>store.get(id)??null,save:async(id,payload,revision)=>{if((store.get(id)?.revision??0)!==revision)return null;store.set(id,{payload,revision:revision+1});return revision+1;},remove:async id=>{store.delete(id);}});
 const state=app();state.lifeBurden={enabled:true,feedback:[{date:"2026-11-01",at:date(23),stress:4,energy:2}]};stateSchema.parse(state);
 const request=(state:AppState)=>new Request("https://test.local/api/state",{method:"PUT",headers:{origin:"https://test.local","Content-Type":"application/json"},body:JSON.stringify({state,revision:0})});
 assert.equal((await handler.PUT(request(state))).status,200);assert.deepEqual((await(await handler.GET()).json()).state.lifeBurden,state.lifeBurden);
 user="b";assert.equal((await(await handler.GET()).json()).state,null);
 assert.equal((await handler.PUT(request({...state,lifeBurden:{...state.lifeBurden,feedback:[...state.lifeBurden.feedback,...state.lifeBurden.feedback]}}))).status,400);
});
test("계획 미리보기는 실제 부담·성장을 만들지 않고 쉬는 시간을 제외한다",()=>{
 const state=app();state.planner={setupComplete:true,templates:[],blocks:[{id:"p",title:"공부",category:"study",kind:"once",date:"2026-11-01",weekdays:[],excludedDates:[],start:"09:00",end:"12:00",breakStart:"10:00",breakEnd:"11:00",mental:3,physical:2,shade:1,location:"",task:""}]};
 near(plannedLifeBurden(state,"2026-11-01").coverageMinutes,120);assert.equal(calculateBurden(state.activityJournal!.records,now).score,null);
 const copy=structuredClone(state);plannedLifeBurden(state,"2026-11-01");assert.deepEqual(state,copy);
});
test("일정을 옮기거나 지워도 원본 연결을 유지한 수행 기록만 수정할 수 있다",()=>{
 const source={kind:"planner" as const,id:"removed-plan",date:"2026-11-01"};
 const saved=record("study",7,8,{sources:[source],growthKind:"task"}),state=app([saved]);
 const document=newPetDocument("솜이","p",new Date(date(0)));document.records=[saved];
 const request=petRequestSchema.parse({key:"e1205203-a0ea-4533-a6ac-5d3638fe6b1c",revision:1,appRevision:1,command:{action:"edit",id:saved.id,record:{title:"오타 수정",type:saved.type,start:saved.start,end:saved.end,intensity:saved.intensity,status:saved.status,source}}});
 assert.equal(request.command.action,"edit");if(request.command.action!=="edit")return;const edit=request.command;
 const result=applyJournalCommand(document,state,request,now);
 assert.equal(result.app.activityJournal!.records[0].title,"오타 수정");
 assert.equal(result.app.activityJournal!.records[0].growthKind,"task");
 assert.deepEqual(result.app.activityJournal!.records[0].sources,[source]);
 assert.throws(()=>applyJournalCommand(document,state,{...request,command:{...edit,record:{...edit.record,source:{...source,id:"other-plan"}}}},now),/원본 기록/);
 assert.throws(()=>applyJournalCommand(document,state,{...request,command:{action:"record",record:edit.record}},now),/일정/);
});
