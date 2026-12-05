import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {defaultAnswers,defaultSchedule,initialCheckin,type AppState} from "../lib/model";
import {sleepPairKey,type SleepRecord} from "../lib/sleep";
import {reconcileSleepSession} from "../lib/sleep-journal";
import {newPetDocument,calculatePet,compactPet,petBaseState,sleepRecoveryPoints} from "../lib/pet-engine";
import {captureMorning,refreshMorningSleep,withMorning} from "../lib/morning-insights";
import {applyCareCommand} from "../lib/pet-care";
import type {PetExecution} from "../lib/pet-model";

const now=new Date("2026-12-05T09:00:00+09:00"),date="2026-12-05",at=(v:string)=>new Date(v+"+09:00").toISOString(),start=at("2026-12-04T23:00:00"),end=at("2026-12-05T07:00:00");
const pair=(actual=true):SleepRecord[]=>(["bed","wake"] as const).map(kind=>({id:kind,kind,sessionDate:date,plannedAt:kind==="bed"?start:end,checkedAt:now.toISOString(),actualAt:actual?(kind==="bed"?start:end):null,method:"web",updatedAt:now.toISOString()}));
const app=():AppState=>({version:1,consentAt:now.toISOString(),consentVersion:"2026-10-growth-v1",answers:{...defaultAnswers,name:"수면 검증"},schedule:defaultSchedule,days:[],inbody:[]});

test("목표·체크인만으로 수면 사실을 만들지 않으며 확인한 두 시각은 한 번만 연결한다",()=>{
 assert.equal(reconcileSleepSession([],pair(false),date,now).length,0);
 const records=reconcileSleepSession([],pair(),date,now);assert.equal(records.length,1);assert.equal(records[0].start,start);assert.equal(records[0].end,end);
 assert.equal(reconcileSleepSession(records,pair(),date,now),records);assert.equal(sleepPairKey(pair(),date),sleepPairKey([...pair()].reverse(),date));
 const changed=pair();changed[1].actualAt=at("2026-12-05T06:00:00");const edit=reconcileSleepSession(records,changed,date,now);assert.equal(edit.length,1);assert.equal(edit[0].id,records[0].id);
 changed[1].actualAt=null;assert.equal(reconcileSleepSession(edit,changed,date,now)[0].cancelled,true);assert.equal(records[0].cancelled,false);
});
test("기존 수면과 같은 구간은 연결만 추가하고 겹친 활동·역전·미래 시각은 거절한다",()=>{
 const records=reconcileSleepSession([],pair(),date,now),manual={...records[0],id:"manual",sources:[{kind:"manual" as const,id:"m",date}]};
 const linked=reconcileSleepSession([manual],pair(),date,now);assert.equal(linked.length,1);assert.equal(linked[0].id,"manual");assert.equal(linked[0].sources.length,2);
 assert.throws(()=>reconcileSleepSession([{...manual,type:"study"}],pair(),date,now),/겹쳐/);
 for(const value of [start,at("2026-12-05T10:00:00")]){const p=pair();p[1].actualAt=value;assert.throws(()=>reconcileSleepSession([],p,date,now),/시각/);}
});
test("수면 정정은 아침 느낌을 바꾸지 않고 기록 기반 수면 맥락만 다시 계산한다",()=>{
 const c={...initialCheckin(defaultAnswers),energy:4,morning:true,energyKnown:true,reported:true,sleepKnown:false};
 let state=withMorning(app(),captureMorning(app(),c,null,now));assert.equal(state.morningRecords![0].sleepSource,"unknown");
 state={...state,activityJournal:{records:reconcileSleepSession([],pair(),date,now),receipts:[]}};state=refreshMorningSleep(state,null,date);
 assert.equal(state.morningRecords![0].sleepHours,8);assert.equal(state.morningRecords![0].energy,4);assert.equal(state.morningRecords![0].recordedAt,now.toISOString());
 state.morningRecords![0].sleepSource="reported";state.morningRecords![0].sleepHours=6;assert.equal(refreshMorningSleep(state,null,date).morningRecords![0].sleepHours,6);
});
test("수면 회복은 자정·기록 분할에 관계없이 기상일 총량에 완만한 한도를 적용한다",()=>{
 for(const [h,points] of [[4,40],[7,70],[8,74],[9,78],[12,78]])assert.equal(sleepRecoveryPoints(h*60),points);
 const doc=newPetDocument("솜이",randomUUID(),new Date(at("2026-12-04T20:00:00")));doc.seed.stats.stamina=0;doc.seed.stats.maxStamina=150;
 const whole:PetExecution={...reconcileSleepSession([],pair(),date,now)[0],start:at("2026-12-04T22:00:00"),end:at("2026-12-05T08:00:00")};doc.records=[whole];const full=calculatePet(doc,new Date(whole.end));assert.equal(full.changes[0].stamina,78);
 doc.records=[{...whole,id:"a",end:at("2026-12-05T00:00:00")},{...whole,id:"b",start:at("2026-12-05T00:00:00")}];const split=calculatePet(doc,new Date(whole.end));assert.equal(split.changes.reduce((n,e)=>n+e.stamina,0),78);assert.equal(split.stats.learningTotalXP,0);assert.equal(split.stats.fitnessTotalXP,0);
 assert.equal(petBaseState(80,30,25,100),"tired");assert.equal(petBaseState(80,30,26,100),"idle");
});
test("간식은 강아지 포만감만 채우고 성장·활동 기록·생활 부담을 만들지 않는다",()=>{
 const doc=newPetDocument("솜이",randomUUID(),now);doc.seed.stats.fullness=40;
 const before=calculatePet(doc,now),id=randomUUID();applyCareCommand(doc,{action:"care_start",id,kind:"feed",item:"meat"},randomUUID(),now);applyCareCommand(doc,{action:"care_complete",id},randomUUID(),now);
 const after=calculatePet(doc,now);assert.equal(after.stats.fullness,60);assert.equal(after.stats.stamina,before.stats.stamina);assert.equal(after.stats.stress,before.stats.stress);assert.equal(after.stats.learningTotalXP,0);assert.equal(doc.records.length,0);
});


test("90일 요약 후에도 자정에 끝난 수면의 한도를 다시 지급하지 않는다",()=>{
 const cutoff=new Date("2026-12-05T00:00:00+09:00"),doc=newPetDocument("솜이",randomUUID(),new Date("2026-12-04T15:00:00+09:00"));doc.seed.stats.stamina=0;doc.seed.stats.maxStamina=150;
 const first=reconcileSleepSession([],pair(),date,now)[0];doc.records=[{...first,id:"night",start:at("2026-12-04T15:00:00"),end:cutoff.toISOString()},{...first,id:"nap",start:at("2026-12-05T07:00:00"),end:at("2026-12-05T08:00:00")}];
 const future=new Date(cutoff.getTime()+90*86400000+1),compacted=compactPet(doc,future),viewAt=new Date(at("2026-12-05T08:00:00"));
 assert.equal(compacted.records.length,1);assert.equal(calculatePet(compacted,viewAt).stats.stamina,calculatePet(doc,viewAt).stats.stamina);
});
