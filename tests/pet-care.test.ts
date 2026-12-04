import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { newPetDocument,compactPet } from "../lib/pet-engine";
import { applyJournalCommand } from "../lib/activity-journal";
import { applyPetCommand,commandAlreadyApplied } from "../lib/pet-actions";
import { PET_ITEMS,petCareView,reconcilePetCare } from "../lib/pet-care";
import { petRequestSchema,type PetCommand,type PetDocument,type PetExecution,type PetRequest } from "../lib/pet-model";
import { defaultAnswers,defaultSchedule,type AppState } from "../lib/model";
import { petHygiene } from "../lib/pet-hygiene";
const at=new Date("2026-12-04T00:00:00+09:00"),time=(m:number)=>new Date(at.getTime()+m*60000);
const app=():AppState=>({version:1,consentAt:at.toISOString(),consentVersion:"2026-10-growth-v1",answers:defaultAnswers,schedule:defaultSchedule,days:[],inbody:[]});
const request=(command:PetCommand):PetRequest=>({key:randomUUID(),revision:0,appRevision:1,command});
function fixture(){let doc=newPetDocument("솜이",randomUUID(),at),state=app();return {get doc(){return doc;},get app(){return state;},run(command:PetCommand,now=time(60),key=randomUUID()){const result=applyJournalCommand(doc,state,{...request(command),key},now);doc=result.document!;state=result.app;return result;}};}
function activity(start:number,end:number,type:PetExecution["type"]="study",id=randomUUID()):PetExecution{return {id,title:"실제 실천",type,start:time(start).toISOString(),end:time(end).toISOString(),intensity:"moderate",status:"done",sources:[{kind:"manual",id,date:"2026-12-04"}],cancelled:false,feeling:"same",updatedAt:time(end).toISOString(),...(type==="meal"?{fullness:60 as const}:{})};}
const record=(r:PetExecution):PetCommand=>({action:"record",record:{title:r.title,type:r.type,start:r.start,end:r.end,intensity:r.intensity,status:r.status,source:r.sources[0],fullness:r.fullness,breaks:r.breaks}});
function care(f:ReturnType<typeof fixture>,kind:"feed"|"brush"|"bath",item?:"bone"|"meat"|"star",now=time(60)){const id=randomUUID();f.run({action:"care_start",id,kind,item},now);return {id,finish:()=>f.run({action:"care_complete",id},new Date(now.getTime()+1000))};}

test("첫 선물은 20코인·간식 3종 각 1개·비누 1개이며 성장 초기화로 다시 받지 않는다",()=>{
 const f=fixture();assert.equal(petCareView(f.doc,at).balance,20);assert.deepEqual(f.doc.care!.inventory,{bone:1,meat:1,star:1,soap:1});
 f.run({action:"buy",item:"bone"});care(f,"feed","bone").finish();const before=structuredClone(f.doc.care);
 f.run({action:"reset",confirm:"강아지 새로 시작"},time(70));assert.deepEqual(f.doc.care,{...before,pending:null});assert.equal(petCareView(f.doc,time(70)).balance,15);
});
test("확인된 짧은 활동을 당일 합산해 30분당 1코인과 하루 첫 기록 3코인을 지급한다",()=>{
 const f=fixture();const first=f.run(record(activity(0,15)),time(15));assert.equal(first.coinChange,3);assert.equal(petCareView(f.doc,time(15)).balance,23);
 const second=f.run(record(activity(15,30)),time(30));assert.equal(second.coinChange,1);assert.equal(petCareView(f.doc,time(30)).todayEarned,4);assert.equal(petCareView(f.doc,time(30)).balance,24);
 const third=f.run(record(activity(30,60)),time(60));assert.equal(third.coinChange,1);assert.equal(petCareView(f.doc,time(60)).todayEarned,5);
});
test("체크만으로 코인을 주지 않고 미래·기능 시작 전 기록도 보상하지 않는다",()=>{
 const d=newPetDocument("솜이",randomUUID(),time(60));let next=reconcilePetCare(d,[activity(0,30),activity(90,120)],time(90));assert.equal(petCareView(next,time(90)).earnedCoins,0);
 next=reconcilePetCare(d,[],time(300));assert.equal(petCareView(next,time(300)).balance,20);
 const old={...d,care:undefined};next=reconcilePetCare(old,[activity(0,30)],time(90));assert.equal(petCareView(next,time(90)).balance,20);assert.equal(next.care!.startedAt,time(90).toISOString());
});
test("겹친 시간·휴식 구간을 중복 적립하지 않으며 식사·수면은 시간 보상 없이 첫 기록 보너스만 받는다",()=>{
 const d=newPetDocument("솜이",randomUUID(),at),r=activity(0,60);r.breaks=[{start:time(20).toISOString(),end:time(35).toISOString()}];
 const next=reconcilePetCare(d,[r,activity(35,60)],time(60));assert.equal(petCareView(next,time(60)).todayMinutes,45);assert.equal(petCareView(next,time(60)).todayEarned,4);
 for(const type of ["meal","sleep"] as const){const n=reconcilePetCare(d,[activity(0,type==="meal"?0:480,type)],time(600));assert.equal(petCareView(n,time(600)).todayEarned,3);assert.equal(petCareView(n,time(600)).todayMinutes,0);}
});
test("코인은 한국 시간 날짜별로 합산하고 하루 총 30코인까지만 지급한다",()=>{
 const d=newPetDocument("솜이",randomUUID(),at),n=reconcilePetCare(d,[activity(0,1200)],time(1200));assert.equal(petCareView(n,time(1200)).todayEarned,30);
 const midnight=activity(1425,1455),cross=reconcilePetCare(d,[midnight],time(1455));assert.equal(cross.care!.earnedByDay["2026-12-04"],0);assert.equal(cross.care!.earnedByDay["2026-12-05"],3);
});
test("간식 구매는 서버 가격대로 코인을 차감하고 재요청으로 다시 차감하지 않는다",()=>{
 const f=fixture(),key=randomUUID();f.run({action:"buy",item:"star"},time(60),key);assert.equal(petCareView(f.doc,time(60)).balance,8);assert.equal(f.doc.care!.inventory.star,2);
 f.run({action:"buy",item:"star"},time(60),key);assert.equal(f.doc.care!.spentCoins,12);assert.equal(f.doc.care!.inventory.star,2);
 assert.throws(()=>f.run({action:"buy",item:"soap"}),/부족/);assert.equal(PET_ITEMS.soap.price,10);
 assert.equal(petRequestSchema.safeParse({...request({action:"buy",item:"bone"}),command:{action:"buy",item:"bone",price:0}}).success,false);
});
test("아이템은 돌봄 시작 시 예약만 하고 취소·시간 만료에는 소모하지 않는다",()=>{
 const f=fixture(),s=care(f,"feed","bone");assert.equal(f.doc.care!.inventory.bone,1);assert.equal(f.doc.care!.affinity,0);
 assert.throws(()=>f.run({action:"care_start",id:randomUUID(),kind:"bath"}),/진행/);
 f.run({action:"care_cancel",id:s.id});assert.equal(f.doc.care!.inventory.bone,1);assert.equal(f.doc.care!.pending,null);
 const expired=care(f,"bath");f.run({action:"care_cancel",id:expired.id},time(63));assert.equal(f.doc.care!.inventory.soap,1);
});
test("간식 완료는 한 번만 소모·친밀도 지급하며 세 종류를 하루 총 3회까지 먹일 수 있다",()=>{
 const f=fixture();for(const item of ["bone","meat","star"] as const){const s=care(f,"feed",item);s.finish();f.run({action:"care_complete",id:s.id});}
 assert.equal(f.doc.care!.affinity,16);assert.deepEqual(f.doc.care!.inventory,{bone:0,meat:0,star:0,soap:1});assert.equal(petCareView(f.doc,time(60)).feedsLeft,0);
 f.run({action:"buy",item:"bone"});assert.throws(()=>care(f,"feed","bone"),/3번/);
 assert.throws(()=>f.run({action:"care_complete",id:randomUUID()}),/만료/);
});
test("빗질은 하루 1회 +3, 목욕은 비누 1개로 +6을 지급하고 청결을 회복한다",()=>{
 const f=fixture();care(f,"brush").finish();assert.throws(()=>care(f,"brush"),/완료/);assert.equal(f.doc.care!.affinity,3);
 const b=care(f,"bath",undefined,time(1500));assert.equal(petHygiene(f.doc,time(1500)).dirty,true);b.finish();assert.equal(f.doc.care!.inventory.soap,0);assert.equal(f.doc.care!.affinity,9);assert.equal(petHygiene(f.doc,time(1500.02)).dirty,false);
 assert.throws(()=>care(f,"bath",undefined,time(1501)),/24시간/);
 f.run({action:"reset",confirm:"강아지 새로 시작"},time(1501));assert.equal(petHygiene(f.doc,time(1501)).canBathe,false);assert.equal(f.doc.care!.affinity,9);
});
test("활동 취소 후 이미 쓴 코인은 다음 적립에서 정산하고 아이템·친밀도는 회수하지 않는다",()=>{
 const f=fixture(),r=activity(0,60);f.run(record(r),time(60));f.run({action:"buy",item:"soap"});f.run({action:"buy",item:"soap"});f.run({action:"buy",item:"bone"});care(f,"feed","bone").finish();
 const id=f.doc.records[0].id;const cancelled=f.run({action:"cancel",id});assert.equal(cancelled.coinChange,-5);let v=petCareView(f.doc,time(60));assert.equal(v.balance,0);assert.equal(v.adjustmentDebt,5);assert.equal(v.affinity,3);assert.equal(v.inventory.bone,1);
 f.run(record(activity(60,150)),time(150));v=petCareView(f.doc,time(150));assert.equal(v.adjustmentDebt,0);assert.equal(v.balance,1);
});
test("수행 수정은 분량 차이만 정산하고 보관된 예전 코인도 유지한다",()=>{
 const f=fixture(),r=activity(0,60);f.run(record(r),time(60));const id=f.doc.records[0].id;
 const input=(record({...r,end:time(30).toISOString()}) as Extract<PetCommand,{action:"record"}>).record;
 assert.equal(f.run({action:"edit",id,record:input},time(60)).coinChange,-1);assert.equal(petCareView(f.doc,time(60)).balance,24);
 const compacted=compactPet(f.doc,time(150000)),archived=reconcilePetCare(compacted,[],time(150000));assert.equal(petCareView(archived,time(150000)).earnedCoins,4);
 const cancelled=reconcilePetCare(archived,[{...f.doc.records[0],cancelled:true}],time(150000));assert.equal(petCareView(cancelled,time(150000)).earnedCoins,0);
});
test("최근 요청 영수증이 정리돼도 구매 이력의 요청 ID로 재차감을 방지한다",()=>{
 const f=fixture(),key=randomUUID();f.run({action:"buy",item:"bone"},time(60),key);f.doc.receipts=[];
 assert.equal(commandAlreadyApplied(f.doc,{...request({action:"buy",item:"bone"}),key}),false);
 const n=applyPetCommand(f.doc,f.app,{...request({action:"buy",item:"bone"}),key},time(60)).document;
 assert.equal(n.care!.spentCoins,5);assert.equal(n.care!.inventory.bone,2);
});
