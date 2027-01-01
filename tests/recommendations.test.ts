import test from "node:test";
import assert from "node:assert/strict";
import { defaultAnswers,defaultSchedule,initialCheckin,routineSchema,type AppState,type Routine } from "../lib/model";
import { emptyBasicProfile } from "../lib/basic-profile";
import { buildDay } from "../lib/engine";
import { buildPlannedDay } from "../lib/planner";
import { applyRecommendationRequest,learnRecommendationEvents,recommendationMemory,syncRecommendationState,canonicalRoutineId } from "../lib/recommendation-learning";
import { emptyRecommendationDocument,emptyRecommendationMemory,type RecommendationAudit } from "../lib/recommendation-model";
import { contextForRoutine,recommendationScore,recommendationProbabilities,selectPersonalizedRoutines } from "../lib/recommendation-ranker";
import { growthCatalog } from "../lib/growth-routines";
import { getRoutineCatalog } from "../lib/routine-catalog";
import { routineFamily } from "../lib/routine-identity";
import { buildRoutineEvidence } from "../lib/routine-evidence";
import { newActivityProfile } from "../lib/activity-profile";
import { createRecommendationHandlers } from "../lib/recommendation-api";
import { createPlannerDragPreview } from "../lib/planner-drag-preview";

const date="2026-11-01",now=new Date(`${date}T10:00:00+09:00`),a={...defaultAnswers,name:"합성 추천 검증",basic:emptyBasicProfile()},c={...initialCheckin(a),reported:true,energy:3,stress:3,minutes:30},r=growthCatalog().find(r=>r.id==="growth-reading")!;
function app():AppState{return {version:1,consentAt:now.toISOString(),consentVersion:"2026-10-growth-v1",answers:a,schedule:defaultSchedule,inbody:[],days:[{date,routines:[r],checkin:c,statuses:{},notes:{},mode:"core",timeline:[],warnings:[]}]};}
const neutral={execution:.5,interest:.5,deletion:.1,observations:0,recentDates:[]};

test("점수는 실천·관심 증가에 상승하고 제외 증가에 하락하며 0~1 범위다",()=>{const base=recommendationScore(.8,neutral);assert.ok(recommendationScore(.8,{...neutral,execution:.8})>base);assert.ok(recommendationScore(.8,{...neutral,interest:.8})>base);assert.ok(recommendationScore(.8,{...neutral,deletion:.7})<base);for(let n=0;n<=10;n++)assert.ok(recommendationScore(n/10,neutral)<=1);});
test("확률은 안정적으로 합이 1이며 점수 단위에 맞는 온도를 사용한다",()=>{for(let n=1;n<40;n++){const p=recommendationProbabilities(Array.from({length:n},(_,i)=>i/n));assert.ok(Math.abs(p.reduce((a,b)=>a+b,0)-1)<1e-12);assert.ok(p.every(x=>x>0&&x<=1));}assert.deepEqual(recommendationProbabilities([]),[]);assert.ok(recommendationProbabilities([10000,10001]).every(Number.isFinite));});
test("검색·상세 열기는 약한 긍정이며 반복 이벤트를 하루에 중복 가산하지 않는다",()=>{const doc=emptyRecommendationDocument(),state=app(),e={kind:"search" as const,date,routineId:r.id};learnRecommendationEvents(doc,state,[e,e,e],now);const m=recommendationMemory(doc,0,now);assert.equal(doc.signals.length,1);assert.ok(m.stats[r.id].interest>.5);assert.ok(m.stats[r.id].interest<.6);const before=m.stats[r.id].interest;learnRecommendationEvents(doc,state,[e],now);assert.equal(recommendationMemory(doc,0,now).stats[r.id].interest,before);});
test("진행 중 미입력·미방문은 노출 후 시간이 지나도 수행 실패로 학습하지 않는다",()=>{const doc=emptyRecommendationDocument(),state=app();assert.deepEqual(recommendationMemory(doc,0,now).stats,{});learnRecommendationEvents(doc,state,[{kind:"recommendation_view",date,routineId:r.id}],now);assert.equal(recommendationMemory(doc,0,now).stats[r.id].execution,.5);assert.equal(recommendationMemory(doc,0,new Date("2026-11-03T10:00:00+09:00")).stats[r.id].execution,.5);});
test("시간 부족·몸 상태·일정 변경 이유는 전역 비선호로 바뀌지 않는다",()=>{for(const reason of ["time","pain","schedule","tired"]){const doc=emptyRecommendationDocument(),before=app(),after=app();after.days[0].statuses[r.id]="skipped";after.days[0].notes[r.id]=reason;syncRecommendationState(doc,before,after,undefined,now);const p=recommendationMemory(doc,0,now).stats[r.id];assert.equal(p.execution,.5);assert.equal(p.deletion,.1);}});
test("삭제와 되돌리기는 다음 추천의 제외 성향을 정확히 복구한다",()=>{const doc=emptyRecommendationDocument(),before=app(),after=app();after.days[0].routines=[];syncRecommendationState(doc,before,after,{kind:"remove",date,routineId:r.id},now);let m=recommendationMemory(doc,0,now);assert.ok(m.stats[r.id].deletion>.1);assert.ok(m.excludedToday.includes(r.id));applyRecommendationRequest(doc,after,{action:"exclude",date,routineId:r.id,reason:"never"},now);assert.equal(doc.blocked.length,1);syncRecommendationState(doc,after,before,{kind:"restore",date,routineId:r.id},now);m=recommendationMemory(doc,0,now);assert.equal(m.stats[r.id].deletion,.1);assert.equal(m.blocked.length,0);assert.equal(m.excludedToday.length,0);});
test("완료 취소는 긍정 기록을 취소하고 완료 후 목록 정리는 싫어함이 아니다",()=>{const doc=emptyRecommendationDocument(),before=app(),after=app();after.days[0].statuses[r.id]="done";syncRecommendationState(doc,before,after,undefined,now);assert.equal(recommendationMemory(doc,0,now).stats[r.id].execution,.5);syncRecommendationState(doc,after,before,undefined,now);assert.equal(recommendationMemory(doc,0,now).stats[r.id].execution,.5);const removed=structuredClone(after);removed.days[0].routines=[];syncRecommendationState(doc,after,removed,{kind:"remove",date,routineId:r.id},now);assert.equal(recommendationMemory(doc,0,now).stats[r.id].deletion,.1);});
test("추천 재생성으로 사라진 후보를 사용자의 삭제로 해석하지 않는다",()=>{const doc=emptyRecommendationDocument(),before=app(),after=app();learnRecommendationEvents(doc,before,[{kind:"recommendation_view",date,routineId:r.id}],now);after.days[0].routines=[];syncRecommendationState(doc,before,after,undefined,now);const m=recommendationMemory(doc,0,new Date("2026-11-03T10:00:00+09:00"));assert.equal(m.stats[r.id].execution,.5);assert.equal(m.stats[r.id].deletion,.1);});
test("기준 행동의 별칭 두 개가 있어도 완료가 대기 상태로 덮이지 않는다",()=>{const doc=emptyRecommendationDocument(),state=app();state.days[0].routines.push({...r,id:"mind-read"});state.days[0].statuses[r.id]="done";syncRecommendationState(doc,null,state,undefined,now);assert.equal(doc.signals.length,1);assert.equal(doc.signals[0].status,"done");assert.equal(recommendationMemory(doc,0,now).stats[canonicalRoutineId(r)].execution,.5);});
test("기본 3개와 설정 4~5개를 시간 안에 생성하며 확률과 점수를 감사 기록으로 남긴다",()=>{for(const count of [3,4,5] as const){let audit:RecommendationAudit|undefined;const memory={...emptyRecommendationMemory(),count};const day=buildDay(a,c,"core",defaultSchedule,[],undefined,date,true,{memory,onBatch:b=>audit=b});assert.equal(day.routines.length,count);assert.ok(day.routines.reduce((n,r)=>n+r.minutes,0)<=c.minutes);assert.equal(new Set(day.routines.map(canonicalRoutineId)).size,count);assert.equal(audit?.choices.length,count);for(const choice of audit!.choices){assert.ok(choice.probability>0&&choice.probability<=1);const p=recommendationProbabilities(choice.pool.map(x=>x.score));assert.ok(Math.abs(p[choice.pool.findIndex(x=>x.id===choice.canonicalId)]-choice.probability)<1e-12);}}});
test("영구 제외·당일 제외는 균등 탐색에도 등장하지 않는다",()=>{const memory={...emptyRecommendationMemory(),blocked:[{id:r.id,title:r.title}],excludedToday:["growth-priority"]};for(let generation=0;generation<30;generation++){const rows=selectPersonalizedRoutines([],a,c,[],undefined,date,defaultSchedule,undefined,generation,{memory});assert.ok(rows.every(x=>![r.id,"growth-priority"].includes(canonicalRoutineId(x))));}});
test("부족한 시간·쉬기 모드에서는 개수를 강제로 채우지 않고 기존 루틴은 보존한다",()=>{const memory=emptyRecommendationMemory();assert.equal(buildDay(a,{...c,activityMode:"rest"},"core",defaultSchedule,[],undefined,date,true,{memory}).routines.length,0);const state=app();state.days[0].statuses[r.id]="done";const day=buildDay(a,c,"core",defaultSchedule,state.days,undefined,date,true,{memory});assert.equal(day.routines.length,3);assert.equal(day.statuses[r.id],"done");assert.equal(day.routines.filter(x=>canonicalRoutineId(x)===canonicalRoutineId(r)).length,1);});
test("같은 입력의 추천은 안정적이고 몸이 불편할 때 운동 선호가 제한을 넘지 않는다",()=>{const memory={...emptyRecommendationMemory()};const first=buildDay(a,c,"core",defaultSchedule,[],undefined,date,true,{memory});assert.deepEqual(first,buildDay(a,c,"core",defaultSchedule,[],undefined,date,true,{memory}));const day=buildDay(a,{...c,unwell:true},"core",defaultSchedule,[],undefined,date,true,{memory});assert.ok(day.routines.every(r=>r.category!=="move"));});
test("오늘 운동하지 않겠다는 선택과 운동시설 부재는 높은 선호보다 우선한다",()=>{const memory=emptyRecommendationMemory(),exercise:Routine={...r,id:"activity-exercise-gym",category:"move",minutes:10,activity:{domain:"exercise",id:"gym",goalMinutes:10}};const one=selectPersonalizedRoutines([exercise],a,{...c,place:"home"},[],undefined,date,defaultSchedule,undefined,0,{memory});assert.ok(one.every(r=>r.id!==exercise.id));const legacy={...a,basic:undefined};const two=buildDay(legacy,{...c,exerciseType:"none"},"core",defaultSchedule,[],undefined,date,true,{memory});assert.ok(two.routines.every(r=>r.category!=="move"||r.id.includes("read")));});
test("미래·존재하지 않는 노출 사건과 다른 출처·무인증 요청을 거절한다",async()=>{const doc=emptyRecommendationDocument();assert.throws(()=>learnRecommendationEvents(doc,app(),[{kind:"detail",date:"2026-11-02",routineId:r.id}],now));assert.throws(()=>learnRecommendationEvents(doc,app(),[{kind:"detail",date,routineId:"forged"}],now));let calls=0;const repo={get:async()=>{calls++;return {memory:emptyRecommendationMemory()};},mutate:async()=>{calls++;return {memory:emptyRecommendationMemory()};}};const h=createRecommendationHandlers(async()=>null,repo);assert.equal((await h.GET(new Request("https://routine.test/api/recommendations"))).status,401);const authed=createRecommendationHandlers(async()=>"u",repo);assert.equal((await authed.POST(new Request("https://routine.test/api/recommendations",{method:"POST",headers:{origin:"https://bad.test"},body:"{}"}))).status,403);assert.equal(calls,0);});
test("드래그 이미지만 실제 시간표의 30분 칸 크기를 사용한다",()=>{const oldDocument=globalThis.document,oldStyle=globalThis.getComputedStyle;const preview={style:{},className:"",textContent:"",setAttribute(){}};Object.assign(globalThis,{document:{createElement:()=>preview,body:{appendChild(){}}},getComputedStyle:()=>({backgroundColor:"blue",color:"black",borderColor:"blue"})});try{const card={closest:()=>({querySelector:()=>({getBoundingClientRect:()=>({width:84,height:24})})})};createPlannerDragPreview(card as unknown as HTMLElement,"90분 수업");assert.equal((preview.style as {width:string}).width,"84px");assert.equal((preview.style as {height:string}).height,"24px");assert.equal(preview.textContent,"90분 수업");}finally{Object.assign(globalThis,{document:oldDocument,getComputedStyle:oldStyle});}});

const days=(answers:typeof a,at:string,check=c)=>Array.from({length:20},(_,i)=>{
  const memory={...emptyRecommendationMemory(),seed:`variety-${i}`},when=new Date(`${date}T${at}:00+09:00`),state={...app(),answers,days:[]};
  return buildDay(answers,check,"core",defaultSchedule,[],undefined,date,true,{memory,evidence:buildRoutineEvidence(state,date,when,check)});
});
test("추천 후보는 고유하고 저장 형식에 맞으며 운동·식사·수면을 포함한다",()=>{
  const catalog=growthCatalog();assert.equal(new Set(catalog.map(x=>x.id)).size,catalog.length);assert.ok(catalog.length>=80);
  for(const x of catalog)assert.ok(routineSchema.safeParse(x).success,x.id);
  for(const key of ["sleep","food","move","mind"])assert.ok(catalog.some(x=>x.category===key));
  assert.equal(routineFamily(catalog.find(x=>x.id==="growth-learn-word")!),"study");
});
test("취침 전·하루 시작 추천은 어울리는 시간에만 놓이고 지난 시간대는 추천하지 않는다",()=>{
  const labels=new Map(growthCatalog().map(x=>[x.id,x.when]));
  for(const day of days(a,"08:00"))for(const x of day.routines){
    if(labels.get(x.id)==="취침 전")assert.ok(x.preferredTime!>="22:00",x.preferredTime);
    if(labels.get(x.id)==="하루 시작")assert.ok(x.preferredTime!<"10:00",x.preferredTime);
  }
  for(const day of days(a,"21:30"))assert.ok(day.routines.every(x=>!["하루 시작","낮 시간","오후","점심 식사 후"].includes(labels.get(x.id)!)));
});
test("몸이 불편하거나 운동 제한이 있으면 새 운동 루틴을 자동으로도 목록에서도 보여주지 않는다",()=>{
  for(const [answers,check] of [[a,{...c,unwell:true}],[{...a,movementLimit:true},c]] as const){
    assert.ok(getRoutineCatalog(answers,check).every(x=>x.category!=="move"));
    assert.ok(days(answers,"08:00",check).every(d=>d.routines.every(x=>x.category!=="move")));
  }
});
test("직접 고른 활동은 고른 시간으로 매번 포함하고 일반 운동을 겹쳐 추천하지 않는다",()=>{
  const walk={...newActivityProfile("exercise"),activity:"walk",days:[0,1,2,3,4,5,6],weekly:null,weeklySource:"none" as const,daily:30,fields:{place:"any",experience:"regular",restriction:"none",overhead:"0"}};
  const answers={...a,activities:{version:1 as const,route:"routine" as const,profiles:[walk]}} as typeof a;
  for(const day of days(answers,"08:00",{...c,minutes:60})){assert.equal(day.routines.find(x=>x.activity)?.minutes,30);assert.equal(day.routines.filter(x=>x.category==="move").length,1);}
  const hurt={...answers,activities:{...answers.activities!,profiles:[{...walk,fields:{...walk.fields,restriction:"pain"}}]}} as typeof a;
  assert.ok(getRoutineCatalog(hurt,c).every(x=>x.category!=="move"));
});
test("고른 목표는 하루 추천에 하나 이상 들어가고 지친 날에는 강요하지 않는다",()=>{
  const reading={...a,basic:{...emptyBasicProfile(),growthGoal:"reading" as const}};
  assert.ok(days(reading,"08:00").every(d=>d.routines.some(x=>routineFamily(x)==="reading")));
  assert.ok(days(reading,"08:00",{...c,energy:1}).some(d=>!d.routines.some(x=>routineFamily(x)==="reading")));
});
