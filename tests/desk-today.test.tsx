import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { deskAgenda,sleptMinutes,weekPractice } from "../lib/desk-day";
import { plannedUntil,validExecutionBreaks } from "../lib/pet-execution";
import { emptyPlanner,type PlannerBlock } from "../lib/planner-model";
import { defaultAnswers,defaultSchedule,localDate,type AppState } from "../lib/model";
import { addDate } from "../lib/planner";
import type { PetExecution } from "../lib/pet-model";
import { DeskToday } from "../components/desk-today";
import { PlannerCompletionDialog } from "../components/planner-completion-dialog";

const date="2026-12-30";
const block=(id:string,start:string,end:string,on=date):PlannerBlock=>({id,title:id,category:"study",location:"",task:"",start,end,mental:3,physical:2,shade:1,kind:"once",date:on,weekdays:[],excludedDates:[]});
const execution=(id:string,start:string,end:string,x:Partial<PetExecution>={})=>({id,title:id,type:"study",status:"done",intensity:"moderate",start,end,sources:[{kind:"manual",id,date}],cancelled:false,...x} as PetExecution);

test("오늘은 지난 일정, 지금, 다음 일정과 사이의 빈 시간으로 나눈다",()=>{
  const planner={...emptyPlanner(),blocks:[block("아침","09:00","10:00"),block("지금","14:00","16:00"),block("저녁","17:30","18:30")],records:[{blockId:"아침",date,status:"done" as const,title:"아침",start:"09:00",end:"10:00",recordedAt:"2026-12-30T01:00:00.000Z"}]};
  const a=deskAgenda(planner,date,15*60);
  assert.deepEqual([a.past.map(e=>[e.block.id,e.status]),a.current.map(e=>e.block.id),a.next.map(e=>e.block.id)],[[["아침","done"]],["지금"],["저녁"]]);
  assert.deepEqual(a.gap,{from:16*60,minutes:90});
  assert.deepEqual(deskAgenda(planner,date,16*60).current,[],"끝나는 시각에는 지금 일정이 아니다");
  const other=deskAgenda(planner,date,null);assert.equal(other.next.length,3);assert.equal(other.gap,null);
});
test("일정이 이어져 있거나 겹치면 빈 시간을 말하지 않고, 자정을 넘긴 일정은 지금에 남는다",()=>{
  const planner={...emptyPlanner(),blocks:[block("긴 일정","13:00","18:00"),block("짧은 일정","14:00","14:30"),block("다음","18:10","19:00"),block("밤샘","23:00","02:00",addDate(date,-1))]};
  assert.equal(deskAgenda(planner,date,14*60+10).gap,null);
  assert.deepEqual(deskAgenda(planner,date,60).current.map(e=>[e.block.id,e.date]),[["밤샘",addDate(date,-1)]]);
});
test("이번 주 실천 시간은 겹친 활동을 한 번만 세고 수면은 뺀다",()=>{
  const app={version:1,answers:defaultAnswers,schedule:defaultSchedule,days:[],inbody:[],activityJournal:{records:[execution("a","2026-12-30T01:00:00.000Z","2026-12-30T02:00:00.000Z"),execution("b","2026-12-30T01:30:00.000Z","2026-12-30T02:30:00.000Z"),execution("잠","2026-12-29T15:00:00.000Z","2026-12-29T22:00:00.000Z",{type:"sleep"})],receipts:[]}} as unknown as AppState;
  const week=weekPractice(app,date);assert.equal(week.length,7);assert.equal(week[0].date,"2026-12-28");
  assert.deepEqual(week.map(d=>d.minutes),[0,0,90,0,0,0,0]);
});
test("수면은 일어난 날에 표시하고 취소한 기록은 세지 않는다",()=>{
  const night=execution("잠","2026-12-29T14:50:00.000Z","2026-12-29T22:10:00.000Z",{type:"sleep",sources:[{kind:"sleep",id:date,date}]});
  assert.equal(sleptMinutes([night],date),440);assert.equal(sleptMinutes([night],addDate(date,-1)),null);assert.equal(sleptMinutes([{...night,cancelled:true}],date),null);
});
test("예정보다 일찍 끝내면 지금까지의 시간만 기록한다",()=>{
  const at=(t:string)=>`2026-12-30T${t}:00.000Z`,planned={start:at("05:00"),end:at("07:00"),breaks:[{start:at("05:30"),end:at("05:40")}]};
  assert.deepEqual(plannedUntil(planned,Date.parse(at("06:10"))+20000),{start:at("05:00"),end:at("06:10"),breaks:planned.breaks});
  assert.deepEqual(plannedUntil(planned,Date.parse(at("05:35"))),{start:at("05:00"),end:at("05:30")});
  const edge=plannedUntil(planned,Date.parse(at("05:40")))!;assert.ok(validExecutionBreaks(edge),"쉬는 시간이 막 끝난 순간에도 저장할 수 있다");
  assert.equal(plannedUntil(planned,Date.parse(at("07:00"))),null);assert.equal(plannedUntil(planned,Date.parse(at("04:00"))),null);
});
test("진행 중인 일정의 완료 창은 누를 수 있는 ‘지금까지 했어요’를 보여준다",()=>{
  const now=Date.now(),draft={source:{kind:"planner" as const,id:"b",date},title:"과제",type:"study" as const,minutes:60,planned:{start:new Date(now-1800000).toISOString(),end:new Date(now+1800000).toISOString()}};
  const html=renderToStaticMarkup(<PlannerCompletionDialog draft={draft} document={{seed:{at:new Date(now-86400000).toISOString()}} as never} busy={false} onSave={async()=>{}} onDetailed={()=>{}} onLater={async()=>{}} onClose={()=>{}}/>);
  const button=html.match(/<button[^>]*class="button primary"[^>]*>.*?<\/button>/)![0];assert.match(button,/지금까지 했어요/);assert.doesNotMatch(button,/disabled/);
});
test("PC 한 화면은 일정·할 일·상태를 함께 보여주고 날짜와 세부 기록의 길을 남긴다",()=>{
  const none=()=>{},today=localDate(),app={version:1,answers:{...defaultAnswers,supplementOptIn:false},schedule:defaultSchedule,days:[],inbody:[],planner:{...emptyPlanner(),blocks:[block("하루 종일 할 일","00:00","23:59",today)],todos:[{id:"t",title:"책 반납",status:"open",todayDate:today,location:"",notes:"",checklist:[]}]}} as unknown as AppState;
  const html=renderToStaticMarkup(<DeskToday minute={600} deadlines={[]} onHabit={()=>{}} onHabitTime={()=>{}} app={app} date={today} records={[]} store={{journal:{products:[],records:[]},loading:false,busy:false,error:""} as never} pet={null} busy={false} unavailable={false} openCare={false} onDate={none} onPlan={none} onPet={none} onGrowth={none} onManage={none} onCheckin={none} onCustom={none} onBasic={none} onManual={none} onChecked={none} onEvent={none} onRoutine={none} onEnergy={none} onSavePlanner={async()=>{}} onRecordTodo={none} routineDetail={()=>null} routineTracker={()=>null} sleep={null} practice={null} morning={null} history={null} tools={null}/>);
  for(const text of ["하루 종일 할 일","책 반납","작은 실천","컨디션","수면","영양제","계획에 없던 일 기록","기록 모아 보기","check-date","추천받기"])assert.match(html,new RegExp(text));
  assert.equal(html.match(/aria-label="[^"]*요일"/g)?.length,7);
});
