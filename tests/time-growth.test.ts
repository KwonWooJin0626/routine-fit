import test from "node:test";
import assert from "node:assert/strict";
import { defaultAnswers,defaultSchedule,initialCheckin,stateSchema,type AppState } from "../lib/model";
import { toMinutes } from "../lib/model";
import { timeLabel } from "../lib/lifestyle-charts";
import { historyView,VIEW_KEY,viewUrl } from "../lib/view-history";
import { deadlineNote } from "../components/today-growth";
import { emptyBasicProfile } from "../lib/basic-profile";
import { emptyPlanner,MAX_TODO_MINUTES,plannerBlockSchema,plannerTodoSchema,type Planner } from "../lib/planner-model";
import { emptyTimeGrowth,quarterGoalSchema,type QuarterGoal } from "../lib/time-growth-model";
import { closeQuarter,dday,moveQuarter,practiceDays,quarterOf,quarterRange,quarterView,recordMetric,removeGoal,saveGoal,syncGoalLinks,unlinkGoal } from "../lib/time-growth";
import { applyBackplan,backplan,clearBackplan,deadlinePressure,deadlines,finishTarget,personalFactor } from "../lib/backplan";
import { anchorOptions,endStack,routineGoals,saveStack,stackRows,stackStats,stackSuggestions,toggleStack,withoutStacked } from "../lib/habit-stack";
import { closeWeek,reviewPeriod,reviewSummary } from "../lib/weekly-review";
import { protectsActivityJournal,withStoredFacts } from "../lib/activity-journal";
import { createStateHandlers } from "../lib/state-api";
import { addDate,buildPlannedDay,durationOf } from "../lib/planner";
import { emptyRecommendationMemory } from "../lib/recommendation-model";
import { routineFamily } from "../lib/recommendation-ranker";
import type { PetExecution,PetSource } from "../lib/pet-model";

const today="2027-02-10"; // Wednesday
const block=(id:string,extra:object={})=>plannerBlockSchema.parse({id,title:"수업",category:"study",kind:"once",date:today,start:"10:00",end:"11:00",weekdays:[],excludedDates:[],location:"",task:"",mental:3,physical:2,shade:1,...extra});
const todo=(id:string,extra:object={})=>plannerTodoSchema.parse({id,title:"보고서",...extra});
const goal=(id:string,extra:object={}):QuarterGoal=>quarterGoalSchema.parse({id,quarter:"2027-Q1",title:"영어 말하기",category:"study",createdAt:"2027-01-01T00:00:00.000Z",...extra});
const record=(id:string,date:string,from:string,until:string,source:PetSource,extra:Partial<PetExecution>={}):PetExecution=>({id,title:"활동",type:"study",start:new Date(`${date}T${from}:00+09:00`).toISOString(),end:new Date(`${date}T${until}:00+09:00`).toISOString(),intensity:"moderate",status:"done",sources:[source],cancelled:false,feeling:"same",updatedAt:"2027-02-10T00:00:00.000Z",...extra});
const app=(extra:Partial<AppState>={}):AppState=>({version:1,consentAt:"2027-01-01T00:00:00.000Z",consentVersion:"2026-10-growth-v1",answers:{...defaultAnswers,basic:emptyBasicProfile(),name:"합성"},schedule:{...defaultSchedule},inbody:[],days:[],planner:emptyPlanner(),timeGrowth:emptyTimeGrowth(),...extra});
const withRecords=(records:PetExecution[],extra:Partial<AppState>={})=>app({activityJournal:{records,receipts:[]} as AppState["activityJournal"],...extra});

test("분기 계산은 연말과 윤년에도 이어지고 D-day는 달력 날짜로 센다",()=>{
  assert.equal(quarterOf("2026-12-31"),"2026-Q4");assert.deepEqual(quarterRange("2028-Q1"),{start:"2028-01-01",end:"2028-03-31"});
  assert.equal(moveQuarter("2026-Q4",1),"2027-Q1");assert.equal(moveQuarter("2027-Q1",-1),"2026-Q4");
  assert.deepEqual([dday("2027-02-13",today),dday(today,today),dday("2027-02-08",today)],["D-3","D-DAY","D+2"]);
});
test("기록은 하나의 목표에만 더하고 겹친 시간은 한 번, 수면과 취소는 빼며 자정에서 날짜를 나눈다",()=>{
  const planner:Planner={...emptyPlanner(),blocks:[block("a",{goalId:"g1"}),block("b",{todoId:"t"})],todos:[todo("t",{goalId:"g2"})]};
  const state=withRecords([
    record("1",today,"10:00","11:00",{kind:"planner",id:"a",date:today}),
    record("2",today,"10:30","12:00",{kind:"planner",id:"b",date:today}),
    record("3",today,"13:00","13:30",{kind:"manual",id:"x",date:today}),
    record("4",today,"00:00","07:00",{kind:"sleep",id:today,date:today},{type:"sleep"}),
    record("5",today,"15:00","16:00",{kind:"manual",id:"y",date:today},{cancelled:true}),
    {...record("6",today,"23:30","23:59",{kind:"planner",id:"a",date:today}),end:new Date("2027-02-11T00:30:00+09:00").toISOString()},
  ],{planner,timeGrowth:{...emptyTimeGrowth(),goals:[goal("g1"),goal("g2")]}});
  const [first,second]=practiceDays(state,today,"2027-02-11");
  assert.equal(first.minutes,180);assert.deepEqual(first.goals,{g1:90,g2:90});assert.equal(first.other,30);
  assert.equal(second.minutes,30);assert.deepEqual(second.goals,{g1:30});
});
test("일정을 지워도 쌓은 시간은 목표에 남고, 목표를 지우면 기록은 목표 밖 시간으로 남는다",()=>{
  let tg={...emptyTimeGrowth(),goals:[goal("g1")]};const planner:Planner={...emptyPlanner(),blocks:[block("a",{goalId:"g1"})]};
  tg=syncGoalLinks(tg,planner);assert.equal(syncGoalLinks(tg,planner),tg,"no change keeps the same object");tg=syncGoalLinks(tg,emptyPlanner());
  const records=[record("1",today,"10:00","11:00",{kind:"planner",id:"a",date:today})];
  assert.deepEqual(practiceDays(withRecords(records,{timeGrowth:tg}),today,today)[0].goals,{g1:60});
  const gone=withRecords(records,{timeGrowth:removeGoal(tg,"g1")});assert.equal(practiceDays(gone,today,today)[0].other,60);
  assert.equal(unlinkGoal(planner,"g1").blocks[0].goalId,undefined);
  assert.deepEqual(syncGoalLinks(tg,{...planner,blocks:[block("a")]}).links,{},"unlinking on purpose is respected");
});
test("분기 화면은 시간·달성·발전을 따로 보여 주고, 기록이 부족하면 비교하지 않는다",()=>{
  const g=recordMetric(goal("g1",{metric:{label:"점수",unit:"점",start:60,target:90},milestones:[{id:"m1",title:"교재 끝",due:"2027-02-20",doneAt:today},{id:"m2",title:"모의 시험",due:"2027-03-20"}]}),today,75);
  const planner:Planner={...emptyPlanner(),blocks:[block("a",{goalId:"g1"})]},few=withRecords([record("1",today,"10:00","11:00",{kind:"planner",id:"a",date:today})],{planner,timeGrowth:{...emptyTimeGrowth(),goals:[g]}});
  const v=quarterView(few,"2027-Q1",today);assert.equal(v.minutes,60);assert.equal(v.goals[0].metric?.progress,.5);assert.equal(v.goals[0].milestonesDone,1);assert.equal(v.goals[0].next?.id,"m2");assert.equal(v.compare,undefined);
  const many=Array.from({length:60},(_,i)=>{const d=new Date(Date.UTC(2027,0,1+i)).toISOString().slice(0,10);return record(`r${i}`,d,"10:00",i<30?"10:30":"11:00",{kind:"planner",id:"a",date:d});});
  const later=quarterView(withRecords(many,{planner,timeGrowth:{...emptyTimeGrowth(),goals:[g]}}),"2027-Q1","2027-03-01");
  assert.equal(later.compare?.early,210);assert.equal(later.compare?.late,420);assert.equal(later.weeks.reduce((n,w)=>n+w.minutes,0),later.minutes);
  assert.equal(quarterView(few,"2027-Q2",today).started,false);
});
test("목표는 분기마다 세 개, 마일스톤은 분기 안 날짜만 받고 마감하면 남은 것만 이어 간다",()=>{
  let tg=emptyTimeGrowth();for(const id of ["a","b","c"])tg=saveGoal(tg,goal(id));
  assert.throws(()=>saveGoal(tg,goal("d")),/3개/);assert.throws(()=>saveGoal(tg,goal("a",{milestones:[{id:"m",title:"밖",due:"2027-04-01"}]})),/사이/);
  tg=saveGoal(tg,goal("a",{metric:{label:"점수",start:0,target:10,values:[{date:today,value:4}]},milestones:[{id:"m1",title:"끝남",due:today,doneAt:today},{id:"m2",title:"남음",due:"2027-03-01"}]}));
  const state=app({timeGrowth:tg});let n=0;const closed=closeQuarter(state,quarterView(state,"2027-Q1","2027-04-02"),["a"],new Date("2027-04-02T00:00:00Z"),()=>`n${n++}`);
  const next=closed.goals.find(g=>g.quarter==="2027-Q2")!;assert.equal(next.metric?.start,4);assert.deepEqual(next.milestones.map(m=>[m.title,m.due]),[["남음","2027-06-30"]]);
  assert.equal(closed.results[0].goals[0].milestonesDone,1);assert.ok(closed.goals.filter(g=>g.quarter==="2027-Q1").every(g=>g.closedAt));
});
test("데드라인 역산은 마감에서 거꾸로 세고 빈 시간에만 나눠 담는다",()=>{
  assert.deepEqual([finishTarget("2027-02-12",today),finishTarget("2027-02-15",today),finishTarget("2027-03-10",today)],["2027-02-12","2027-02-14","2027-03-08"]);
  const t=todo("t",{dueDate:"2027-02-15",estimate:200,goalId:"g1"}),planner:Planner={...emptyPlanner(),blocks:[block("c",{kind:"fixed",date:"2027-02-01",weekdays:[1,2,3,4,5],start:"09:00",end:"12:00"})],todos:[t]};
  const state=app({planner}),plan=backplan(state,t,today,8*60,1.2)!;
  assert.equal(plan.needed,240);assert.equal(plan.sessions.reduce((n,s)=>n+s.minutes,0),240);assert.equal(plan.unplaced,0);assert.equal(plan.status,"easy");assert.ok(plan.latestStart&&plan.latestStart>today&&plan.latestStart<=plan.finishBy);
  assert.ok(plan.sessions.every(s=>s.minutes>=30&&s.minutes<=90&&s.date<=plan.finishBy&&(s.end<="08:50"||s.start>="12:10")));
  let n=0;const placed=applyBackplan(planner,t,plan,()=>`s${n++}`);assert.ok(placed.blocks.filter(b=>b.planOrigin).every(b=>b.todoId==="t"&&b.goalId==="g1"&&b.adjustability==="movable"));
  const again=backplan(app({planner:placed}),t,today,8*60,1.2)!;assert.equal(again.needed,240,"placing again replaces its own sessions");assert.equal(applyBackplan(placed,t,again,()=>`s${n++}`).blocks.length,placed.blocks.length);
  assert.deepEqual(clearBackplan(placed,again).blocks,planner.blocks);
});
test("역산은 이미 한 시간과 직접 넣은 일정을 빼고, 시간이 모자라면 부족이라고 알린다",()=>{
  const t=todo("t",{dueDate:"2027-02-13",estimate:120}),own=block("own",{todoId:"t",date:"2027-02-11",start:"15:00",end:"15:30"});
  const state=withRecords([record("1",today,"07:00","08:00",{kind:"todo",id:"t",date:today})],{planner:{...emptyPlanner(),blocks:[own],todos:[t]}});
  const plan=backplan(state,t,today,9*60,1)!;assert.equal(plan.done,60);assert.equal(plan.scheduled,30);assert.equal(plan.needed,30);assert.deepEqual(plan.replaceable,[]);
  const big=todo("big",{dueDate:today,dueTime:"12:00",estimate:600}),tight=app({planner:{...emptyPlanner(),todos:[big]}}),short=backplan(tight,big,today,9*60,1)!;
  assert.equal(short.status,"short");assert.ok(short.unplaced>0);assert.ok(short.sessions.every(s=>s.end<="12:00"));assert.equal(deadlinePressure(deadlines(tight,today,9*60)),true);
  assert.equal(backplan(tight,{...big,estimate:undefined},today,540,1),null);
});
test("일부만 담은 마감은 담은 시간과 모자란 시간을 함께 알리고 12시간이 넘어도 나눈다",()=>{
  const t=todo("t",{dueDate:addDate(today,1),estimate:720}),planner:Planner={...emptyPlanner(),todos:[t]},plan=backplan(app({planner}),t,today,19*60,1.2)!;
  assert.ok(plan.unplaced>0);assert.equal(plan.placed,0);let n=0;
  const put=(p:Planner,m=19*60)=>deadlines(app({planner:p}),today,m)[0],placed=applyBackplan(planner,t,plan,()=>`s${n++}`),row=put(placed),sum=plan.sessions.reduce((k,s)=>k+s.minutes,0);
  assert.equal(row.ready,false);assert.equal(row.plan!.placed,sum);assert.equal(row.plan!.missing,plan.needed-sum);assert.equal(deadlineNote(row),`${timeLabel(sum)} 담음, ${timeLabel(plan.needed-sum)} 부족`);assert.equal(deadlinePressure([row]),true);
  // A session under way, or checked off without its time, is still placed.
  const first=placed.blocks.find(b=>b.date===today)!,during=toMinutes(first.start)+5;assert.equal(put(placed,during).plan!.placed,sum);
  const checked:Planner={...placed,records:[{blockId:first.id,date:today,status:"done",title:"t",start:first.start,end:first.end,recordedAt:`${today}T12:00:00.000Z`}]};assert.equal(put(checked,23*60+50).plan!.placed>=durationOf(first),true);
  // Everything but the cushion fits: nothing is called missing.
  const small=todo("t",{dueDate:today,estimate:60}),fits:Planner={...emptyPlanner(),todos:[small],blocks:[block("b",{todoId:"t",planOrigin:"backplan",date:today,start:"20:00",end:"21:00"})]};assert.equal(put(fits).ready,true);assert.equal(deadlineNote(put(fits)),"계획에 나눠 담았어요");
  const big=todo("t",{dueDate:addDate(today,60),estimate:2400}),large=backplan(app({planner:{...emptyPlanner(),todos:[big]}}),big,today,540,1.2)!;
  assert.equal(large.needed,2880);assert.equal(large.unplaced,0);assert.ok(large.sessions.every(s=>s.minutes<=90));
  assert.equal(plannerTodoSchema.safeParse({...big,estimate:MAX_TODO_MINUTES}).success,true);assert.equal(plannerTodoSchema.safeParse({...big,estimate:MAX_TODO_MINUTES+5}).success,false);
});
test("메뉴 주소는 view만 바꾸고 다른 값은 지킨다",()=>{
  assert.equal(viewUrl("https://a.test/?start=1","planner"),"/?start=1&view=planner");assert.equal(viewUrl("https://a.test/?view=dog#x","today"),"/#x");
  assert.equal(historyView({[VIEW_KEY]:"dog"}),"dog");assert.equal(historyView(null),undefined);assert.equal(historyView({[VIEW_KEY]:3}),undefined);
});
test("놓친 배치는 지난 것만 세고 여유 배수는 기록 다섯 개부터 내 기록으로 바꾼다",()=>{
  const t=todo("t",{dueDate:"2027-02-20",estimate:60}),planner:Planner={...emptyPlanner(),blocks:[block("old",{todoId:"t",planOrigin:"backplan",date:"2027-02-09"})],todos:[t]};
  assert.equal(backplan(app({planner}),t,today,540,1)!.missed,1);
  const plan=(i:number)=>({plans:[{source:{kind:"planner" as const,id:`p${i}`,date:today},minutes:40,capturedAt:"2027-02-10T00:00:00.000Z"}]}),rows=Array.from({length:5},(_,i)=>record(`r${i}`,"2027-02-09",`${10+i}:00`,`${11+i}:00`,{kind:"planner",id:`p${i}`,date:today},plan(i)));
  assert.deepEqual(personalFactor(withRecords(rows.slice(1))),{value:1.2,samples:4,personal:false});assert.deepEqual(personalFactor(withRecords(rows)),{value:1.5,samples:5,personal:true});
});
test("습관은 기준이 끝나면 차례가 되고, 기준이 없는 날은 빠뜨린 날로 세지 않는다",()=>{
  const lesson=block("c",{kind:"fixed",date:"2027-01-01",weekdays:[1,3,5]});let tg=saveStack(emptyTimeGrowth(),{id:"s",title:"단어 5개",minutes:3,category:"study",anchor:{kind:"block",id:"c",title:"수업"},createdAt:"2027-02-01",done:["2027-02-01","2027-02-03"]});
  const planner:Planner={...emptyPlanner(),blocks:[lesson]},state=app({planner,timeGrowth:tg});
  assert.equal(stackRows(state,today,700,[])[0].ready,false);assert.equal(stackRows(state,"2027-02-11",700,[]).length,0);
  planner.records=[{blockId:"c",date:today,status:"done",title:"수업",start:"10:00",end:"11:00",recordedAt:"2027-02-10T03:00:00.000Z"}];assert.equal(stackRows(state,today,700,[])[0].ready,true);
  assert.deepEqual(stackStats(state,tg.stacks[0],today),{days:4,done:2,settled:false,struggling:false});
  tg=toggleStack(tg,"s",today);assert.ok(tg.stacks[0].done.includes(today));assert.ok(!toggleStack(tg,"s",today).stacks[0].done.includes(today));
  tg=saveStack(tg,{id:"s2",title:"기지개",minutes:1,category:"rest",anchor:{kind:"stack",id:"s"},createdAt:today,done:[]});
  assert.equal(stackRows({...state,timeGrowth:tg},today,700,[]).find(r=>r.stack.id==="s2")?.ready,true);
  const ended=endStack(tg,"s",today);assert.deepEqual(ended.stacks[1].anchor,{kind:"block",id:"c",title:"수업"});
  assert.ok(anchorOptions(state,[],today).some(o=>o.anchor.kind==="wake"));
  let chain=emptyTimeGrowth();for(const [i,id] of ["a","b","c"].entries())chain=saveStack(chain,{id,title:id,minutes:1,category:"rest",anchor:i?{kind:"stack",id:["a","b"][i-1]}:{kind:"wake"},createdAt:today,done:[]});
  assert.throws(()=>saveStack(chain,{id:"d",title:"d",minutes:1,category:"rest",anchor:{kind:"stack",id:"c"},createdAt:today,done:[]}),/3개/);
});
test("분기 목표는 추천 한 자리를 먼저 받고 이어 붙인 루틴은 다시 추천하지 않는다",()=>{
  const state=app({timeGrowth:{...emptyTimeGrowth(),goals:[goal("g1",{quarter:quarterOf(today)})]}}),goals=routineGoals(state,today);assert.deepEqual(goals,[{title:"영어 말하기",family:"study"}]);
  const c={...initialCheckin(state.answers),minutes:60},make=(memory=emptyRecommendationMemory())=>buildPlannedDay(state.answers,c,"core",state.schedule,[],undefined,today,true,undefined,{memory:{...memory,seed:"fixed"},goals});
  const day=make(),served=day.routines.find(r=>routineFamily(r)==="study");assert.ok(served);assert.match(served.reason,/영어 말하기/);
  const stacked:AppState={...state,timeGrowth:saveStack(state.timeGrowth!,{id:"s",title:served.title,minutes:3,category:"study",routineId:served.id,anchor:{kind:"wake"},createdAt:today,done:[]})};
  assert.ok(!make(withoutStacked(emptyRecommendationMemory(),stacked)).routines.some(r=>r.id===served.id));
  assert.ok(stackSuggestions(state,c,goal("g1")).every(r=>routineFamily(r)==="study"&&r.minutes<=10));
});
test("주간 리뷰는 고른 요일부터 열리고 마감한 다음 날부터 다시 센다",()=>{
  const tg={...emptyTimeGrowth(),review:{weekday:0,time:"21:00"}};
  assert.equal(reviewPeriod(tg,"2027-02-14",1200).due,"2027-02-07");assert.equal(reviewPeriod(tg,"2027-02-14",1270).due,"2027-02-14");
  const state=withRecords([record("1","2027-02-12","10:00","11:00",{kind:"manual",id:"x",date:"2027-02-12"})],{planner:{...emptyPlanner(),blocks:[block("a",{date:"2027-02-12"})]},timeGrowth:tg}),p=reviewPeriod(tg,"2027-02-14",1270);
  const s=reviewSummary(state,p.from,p.until,"2027-02-14");assert.equal(s.dates.length,7);assert.equal(s.actual,60);assert.equal(s.open.length,1);
  const closed=closeWeek(tg,s,"좋았다","발표",new Date("2027-02-14T12:30:00Z"),"r1");assert.equal(closed.reviews[0].actualMinutes,60);
  assert.equal(reviewPeriod(closed,"2027-02-14",1270).pending,false);assert.equal(reviewPeriod(closed,"2027-02-20").pending,false);const next=reviewPeriod(closed,"2027-02-21",1270);assert.equal(next.pending,true);assert.equal(next.from,"2027-02-15");
  assert.equal(closeWeek(closed,s,"고침","",new Date(),"r2").reviews.length,1);assert.equal(reviewPeriod(closed,"2027-04-01").from,"2027-03-19","long breaks look back two weeks at most");
});
test("저장은 활동 기록을 보내지 않아도 되고, 오래된 화면이 저장해도 목표가 사라지지 않는다",async()=>{
  const before=stateSchema.parse(withRecords([record("1",today,"10:00","11:00",{kind:"todo",id:"t",date:today},{title:"보고서"})],{planner:{...emptyPlanner(),todos:[todo("t")]},timeGrowth:{...emptyTimeGrowth(),goals:[goal("g1")]}}));
  const {activityJournal:_,timeGrowth:__,...light}=before,after=withStoredFacts(before,{...light,planner:{...light.planner!,todos:[todo("t",{title:"새 이름"})]}},true);
  assert.equal(after.activityJournal?.records[0].title,"새 이름");assert.equal(after.timeGrowth?.goals.length,1);assert.ok(protectsActivityJournal(before,after));
  assert.equal(withStoredFacts(before,light as AppState).activityJournal,undefined,"an omitted journal without the flag is still refused later");
  let kept:boolean|undefined;const api=createStateHandlers(async()=>"u",{get:async()=>null,save:async(_id,_p,_r,_i,keep)=>{kept=keep;return 2;},remove:async()=>{}});
  const put=(body:object)=>api.PUT(new Request("https://x.test/api/state",{method:"PUT",headers:{origin:"https://x.test"},body:JSON.stringify(body)}));
  assert.equal((await put({state:light,revision:1,keepJournal:true})).status,200);assert.equal(kept,true);assert.equal((await put({state:light,revision:1,keepJournal:false})).status,400);
});
