import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { defaultAnswers,defaultSchedule,initialCheckin,type AppState,type Routine } from "../lib/model";
import { emptyBasicProfile } from "../lib/basic-profile";
import { plannerBlockSchema } from "../lib/planner-model";
import { buildRoutineEvidence,fitRoutineToEvidence } from "../lib/routine-evidence";
import { applyJournalCommand,protectsActivityJournal } from "../lib/activity-journal";
import { newPetDocument } from "../lib/pet-engine";
import { petRequestSchema,type PetCommand,type PetExecution } from "../lib/pet-model";
import { syncRecommendationState,recommendationMemory } from "../lib/recommendation-learning";
import { emptyRecommendationDocument,emptyRecommendationMemory,type RecommendationAudit } from "../lib/recommendation-model";
import { buildPlannedDay } from "../lib/planner";
import { selectPersonalizedRoutines } from "../lib/recommendation-ranker";
import { morningProposals } from "../lib/morning-proposals";
import { morningSimilarity } from "../lib/morning-insights";
import type { MorningRecord } from "../lib/morning-model";

const date="2026-12-04",now=new Date(date+"T16:00:00+09:00"),time=(day:string,hour:string)=>new Date(day+"T"+hour+":00+09:00").toISOString();
const answers={...defaultAnswers,basic:emptyBasicProfile()},checkin={...initialCheckin(answers),reported:true,energyKnown:true,energy:3,stressKnown:true,stress:3,minutes:30};
const routine:Routine={id:"growth-focus",title:"공부 30분",category:"mind",detail:"한 부분에 집중해요.",reason:"학업 목표",minutes:30,when:"일정 사이",fallback:"5분만 시작해요.",source:"auto",activity:{domain:"study",id:"focus",goalMinutes:30}};
function app():AppState{return {version:1,consentAt:now.toISOString(),consentVersion:"2026-10-growth-v1",answers,schedule:defaultSchedule,inbody:[],days:[{date,routines:[routine],checkin,statuses:{},notes:{},mode:"core",timeline:[],warnings:[]}],planner:{setupComplete:true,templates:[],blocks:[plannerBlockSchema.parse({id:"class",title:"공부",category:"study",kind:"once",date,start:"12:00",end:"13:00",weekdays:[],mental:3,physical:2,mentalSource:"user",physicalSource:"user",location:"",task:"",shade:2})]}};}
function fact(day=date,actual=30,planned=60):PetExecution {const start=time(day,"12:00"),end=new Date(Date.parse(start)+actual*60000).toISOString();return {id:randomUUID(),title:"공부",type:"study",start,end,intensity:"moderate",status:"partial",cancelled:false,feeling:"same",updatedAt:end,sources:[{kind:"routine",id:routine.id,date:day}],plans:[{source:{kind:"routine",id:routine.id,date:day},minutes:planned,capturedAt:end,canonicalId:routine.id,family:"study"}]};}
function command(record:PetExecution):PetCommand{return {action:"record",record:{title:record.title,type:record.type,start:record.start,end:record.end,intensity:record.intensity,status:record.status,source:record.sources[0],burden:record.burden,breaks:record.breaks}};}

test("확인 시점 계획을 저장하고 계획 변경·삭제 후에도 원래 분량으로 비교한다",()=>{
 const state=app();state.days[0].routines[0]={...routine,minutes:60,activity:{...routine.activity!,linkedEvent:`plan-class-${date}`}};
 const raw=fact();raw.sources=[{kind:"planner",id:"class",date}];const result=applyJournalCommand(null,state,{key:randomUUID(),revision:0,appRevision:1,command:command(raw)},now);
 const saved=result.app.activityJournal!.records[0];assert.equal(saved.plans![0].minutes,60);assert.equal(saved.plans![0].mental,3);assert.equal(saved.plans!.length,1);
 const changed=structuredClone(result.app);changed.planner!.blocks[0].end="14:00";changed.days[0].routines[0].minutes=120;
 let e=buildRoutineEvidence(changed,date,now);assert.equal(e.summary.comparedPlannedMinutes,60);assert.equal(e.summary.actualMinutes,30);assert.equal(e.summary.ratio,.5);
 changed.planner!.blocks=[];e=buildRoutineEvidence(changed,date,now);assert.equal(e.summary.comparedPlannedMinutes,60);
 const forged=structuredClone(result.app);forged.activityJournal!.records[0].plans![0].minutes=1;const pet=newPetDocument("솜이","test",new Date(date+"T00:00+09:00"));pet.records=[saved];assert.equal(protectsActivityJournal(result.app,forged),false);
 const request={key:randomUUID(),revision:0,appRevision:1,command:{...command(raw),record:{...(command(raw) as Extract<PetCommand,{action:"record"}>).record,plans:saved.plans}}};assert.equal(petRequestSchema.safeParse(request).success,false);
});
test("부분 완료는 실제 10/60과 50/60을 다르게 학습하며 확인 없는 체크는 중립이다",()=>{
 const values=[];for(const minutes of [10,50]){const state=app();state.days[0].statuses[routine.id]="partial";state.activityJournal={records:[fact(date,minutes,60)],receipts:[]};const doc=emptyRecommendationDocument();syncRecommendationState(doc,null,state,undefined,now);values.push(recommendationMemory(doc,0,now).stats[routine.id].execution);}
 assert.ok(values[1]>values[0]);const state=app();state.days[0].statuses[routine.id]="done";const doc=emptyRecommendationDocument();syncRecommendationState(doc,null,state,undefined,now);assert.equal(recommendationMemory(doc,0,now).stats[routine.id].execution,.5);assert.equal(doc.signals[0].checkedOnly,true);
});
test("초과 수행은 비율 100%에서 멈추고 실제 분량과 초과 시간은 따로 보존한다",()=>{
 const state=app(),r=fact(date,90,60);state.activityJournal={records:[r],receipts:[]};const e=buildRoutineEvidence(state,date,now);assert.equal(e.observations[0].ratio,1);assert.equal(e.summary.actualMinutes,90);assert.equal(e.summary.overrunMinutes,30);assert.equal(e.summary.ratio,1);
});
test("과거 계획 기준이 없는 실제 기록은 분모를 추정하지 않으며 시간 미확인으로 취급하지 않는다",()=>{
 const state=app(),r=fact();r.plans=undefined;r.sources=[{kind:"planner",id:"class",date}];state.activityJournal={records:[r],receipts:[]};const e=buildRoutineEvidence(state,date,now);assert.equal(e.observations[0].plannedMinutes,null);assert.equal(e.summary.ratio,null);assert.equal(e.summary.unconfirmedCount,0);assert.equal(e.summary.confirmedMinutes,30);
});
test("계획한 활동 대신 다른 활동을 수행한 시간은 해당 계획의 수행량으로 학습하지 않는다",()=>{
 const state=app(),r=fact();r.type="rest";r.plans![0].effect="study";state.activityJournal={records:[r],receipts:[]};state.days[0].statuses[routine.id]="done";const e=buildRoutineEvidence(state,date,now);assert.equal(e.observations[0].ratio,0);assert.equal(e.summary.actualMinutes,0);assert.equal(e.summary.confirmedMinutes,30);
});
test("같은 실제 기록의 별칭·중복 출처와 쉬는 시간을 중복 집계하지 않는다",()=>{
 const state=app(),r=fact(date,60,60);r.sources.push({kind:"routine",id:"mind-focus-read",date});r.breaks=[{start:time(date,"12:20"),end:time(date,"12:35")}];state.activityJournal={records:[r,r],receipts:[]};const e=buildRoutineEvidence(state,date,now);assert.equal(e.observations.length,1);assert.equal(e.summary.confirmedMinutes,45);assert.equal(e.observations[0].ratio,.75);
});
test("미래 일정과 미래 실제 기록은 실패로 세지 않고 지난 미확인 일정만 확인 대기다",()=>{
 const state=app();state.planner!.blocks.push({...state.planner!.blocks[0],id:"future",start:"18:00",end:"19:00"});state.activityJournal={records:[fact("2026-12-05")],receipts:[]};const e=buildRoutineEvidence(state,date,now);assert.equal(e.summary.plannedMinutes,60);assert.equal(e.summary.unconfirmedCount,1);assert.equal(e.summary.ratio,null);assert.equal(e.observations.length,0);
});
test("실제 시간 수정·취소는 추천 근거와 학습을 되돌린다",()=>{
 const state=app(),r=fact();state.days[0].statuses[routine.id]="partial";state.activityJournal={records:[r],receipts:[]};const before=buildRoutineEvidence(state,date,now),doc=emptyRecommendationDocument();syncRecommendationState(doc,null,state,undefined,now);
 r.end=new Date(Date.parse(r.start)+15*60000).toISOString();r.updatedAt=now.toISOString();const after=buildRoutineEvidence(state,date,now);assert.notEqual(after.key,before.key);assert.equal(after.observations[0].ratio,.25);
 r.cancelled=true;delete state.days[0].statuses[routine.id];syncRecommendationState(doc,null,state,undefined,now);assert.equal(buildRoutineEvidence(state,date,now).observations.length,0);assert.equal(recommendationMemory(doc,0,now).stats[routine.id].execution,.5);
});
test("종류·분량대의 실제 5건과 3일 이상일 때만 최근 수행 시간으로 분량을 줄인다",()=>{
 const state=app();state.activityJournal={records:["2026-12-01","2026-12-01","2026-12-02","2026-12-03","2026-12-03"].map(d=>fact(d,15,30)),receipts:[]};let fit=fitRoutineToEvidence(routine,buildRoutineEvidence(state,date,now));assert.equal(fit.routine.minutes,15);assert.equal(fit.originalMinutes,30);assert.match(fit.reasons[0],/5건/);
 state.activityJournal.records=state.activityJournal.records.slice(0,4);fit=fitRoutineToEvidence(routine,buildRoutineEvidence(state,date,now));assert.equal(fit.routine.minutes,30);
 state.activityJournal.records=Array.from({length:5},()=>fact("2026-12-03",15,30));assert.equal(fitRoutineToEvidence(routine,buildRoutineEvidence(state,date,now)).routine.minutes,30);
});
test("28일 이전 기록은 분량 학습에서 제외하고 긴 수행으로 목표 분량을 늘리지 않는다",()=>{
 const state=app();state.activityJournal={records:Array.from({length:5},()=>fact("2026-10-01",5,30)),receipts:[]};assert.equal(buildRoutineEvidence(state,date,now).observations.length,0);
 state.activityJournal.records=["2026-12-01","2026-12-01","2026-12-02","2026-12-03","2026-12-03"].map(d=>fact(d,90,60));assert.equal(fitRoutineToEvidence(routine,buildRoutineEvidence(state,date,now)).routine.minutes,30);
});
test("실제 부담을 예상 부담보다 우선하며 정신·육체 축을 구분한다",()=>{
 const state=app(),r=fact(date,90,90);r.burden={planned:{mental:5,physical:5},actual:{mental:1,physical:1}};state.activityJournal={records:[r],receipts:[]};let e=buildRoutineEvidence(state,date,now);assert.equal(e.mentalHigh,false);assert.equal(e.physicalHigh,false);assert.equal(e.mentalSource,"actual");
 r.burden.actual!.mental=5;e=buildRoutineEvidence(state,date,now);assert.equal(e.mentalHigh,true);assert.equal(e.physicalHigh,false);assert.equal(fitRoutineToEvidence(routine,e).routine.minutes,5);
});
test("수면과 시간이 확인된 식사는 실제 시간에 포함하고 활동 분량 학습과 구분한다",()=>{
 const state=app(),sleep=fact(date,60,60),meal=fact(date,0,20);sleep.type="sleep";sleep.plans=[];meal.type="meal";meal.mealMinutes=20;meal.fullness=60;meal.start=meal.end=time(date,"14:00");meal.plans=[];state.activityJournal={records:[sleep,meal],receipts:[]};let e=buildRoutineEvidence(state,date,now);assert.equal(e.summary.confirmedMinutes,80);assert.ok(e.observations.every(o=>!o.capacityEligible));
 delete meal.mealMinutes;e=buildRoutineEvidence(state,date,now);assert.equal(e.summary.confirmedMinutes,60);
});
test("아침 컨디션을 공통 추천에 사용하며 게임 체력은 조절 근거로 사용하지 않는다",()=>{
 const state=app();state.days[0].checkin={...checkin,reported:false};const row:MorningRecord={date,recordedAt:now.toISOString(),energy:2,unwell:false,sleepHours:7,sleepSource:"recorded",previousMental:4,previousPhysical:1,previousMentalMinutes:120,previousPhysicalMinutes:120,previousActivityMinutes:120,previousExercise:0,previousFocus:120,previousRest:0,petStamina:1,petStress:99};state.morningRecords=[row];
 const first=buildRoutineEvidence(state,date,now),proposals=morningProposals(state,row,now);assert.equal(first.tired,true);assert.equal(first.mentalHigh,true);assert.equal(first.physicalHigh,false);
 const reference={...row,sleepHours:6,previousMental:3};const similarity=morningSimilarity(row,reference);
 row.petStamina=150;row.petStress=0;assert.deepEqual(buildRoutineEvidence(state,date,now),first);assert.deepEqual(morningProposals(state,row,now),proposals);assert.equal(morningSimilarity(row,reference),similarity);
});
test("이미 수행한 운동과 영구 제외는 탐색 추천에서도 다시 추가하지 않는다",()=>{
 const state=app(),r=fact(date,60,60);r.type="exercise";r.sources=[];r.plans=[];state.activityJournal={records:[r],receipts:[]};const e=buildRoutineEvidence(state,date,now),memory={...emptyRecommendationMemory(),blocked:[{id:routine.id,title:routine.title}]};
 for(let generation=0;generation<10;generation++){const rows=selectPersonalizedRoutines([routine],answers,checkin,[],undefined,date,defaultSchedule,undefined,generation,{memory,evidence:e});assert.ok(rows.every(r=>r.category!=="move"));assert.ok(rows.every(r=>r.id!==routine.id));}
});
test("아침 이후 몸 상태를 불편함으로 바꾸면 아침 제안도 산책 대신 휴식을 제안한다",()=>{
 const state=app();state.days[0].checkin={...checkin,unwell:true};const row:MorningRecord={date,recordedAt:now.toISOString(),energy:3,unwell:false,sleepHours:7,sleepSource:"recorded",previousMental:1,previousPhysical:1,previousMentalMinutes:0,previousPhysicalMinutes:0,previousActivityMinutes:0,previousExercise:0,previousFocus:0,previousRest:0,petStamina:100,petStress:0};const choices=morningProposals(state,row,now);assert.ok(choices.some(p=>p.kind==="rest"));assert.ok(choices.every(p=>p.kind!=="walk"&&p.kind!=="exercise"));
});
test("현재 이후에만 추천을 배치하고 오늘 목록의 사용자 루틴과 수행은 보존한다",()=>{
 const state=app();state.planner!.blocks=[];const own={...routine,id:"my-routine",source:"custom" as const};state.days[0].routines=[own];const e=buildRoutineEvidence(state,date,now);let audit:RecommendationAudit|undefined;
 const day=buildPlannedDay(answers,checkin,"full",defaultSchedule,state.days,undefined,date,true,state.planner,{memory:emptyRecommendationMemory(),evidence:e,onBatch:b=>audit=b});assert.ok(day.routines.some(r=>r.id===own.id));assert.equal(day.recommendation?.evidenceKey,e.key);for(const r of day.routines.filter(r=>r.source==="auto")){assert.ok(r.basis);const slot=day.timeline.find(t=>t.routineId===r.id);assert.ok(slot);assert.ok(slot!.start>="16:00");}
 assert.ok(audit?.choices.every(c=>c.parts.workload!==undefined));
 const late=new Date(date+"T23:59:00+09:00"),lateEvidence=buildRoutineEvidence(state,date,late);const rows=selectPersonalizedRoutines([],answers,checkin,[],undefined,date,defaultSchedule,undefined,0,{memory:emptyRecommendationMemory(),evidence:lateEvidence});assert.equal(rows.length,0);
});
