import { syncTodoRecordTitles } from "../lib/todo-title-sync";
import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { plannerBlockSchema,plannerTodoSchema,plannerSchema,emptyPlanner,type PlannerBlock } from "../lib/planner-model";
import { upsertTodo,toggleTodo,removeTodo,todosForDate } from "../lib/planner-todos";
import { calendarSegments } from "../lib/planner-overlap";
import { validatePlanner,validatePlannerErrors,addDate,scheduleContext,scheduleForDate } from "../lib/planner";
import { changePlannerBlock,placeBlockRanges } from "../lib/planner-placement";
import { buildTimeline,buildRoutines,scheduleOverlapWarnings } from "../lib/engine";
import { defaultAnswers,defaultSchedule,initialCheckin,type AppState,stateSchema } from "../lib/model";
import { growthAnalysis } from "../lib/growth-analysis";
import { PlannerTodoEditor,PlannerTodos,TodoDeleteDialog } from "../components/planner-todos";
import type { PetExecution } from "../lib/pet-model";
import { PlannerCalendarBlocks,OverlapDialog } from "../components/planner-calendar-blocks";
import { calendarRows } from "../lib/planner-grid";
import { createStateHandlers } from "../lib/state-api";
import { plannerHue } from "../lib/planner-colors";
import { monthItems,monthWeeks,moveMonth,monthlyTodosForDate,weekItems,monthWeekItems } from "../lib/planner-month";

const date="2026-11-04",now=new Date(`${date}T12:00:00+09:00`);
const todo=()=>plannerTodoSchema.parse({id:"task",title:"발표자료 만들기",todayDate:date});
const block=(patch:Partial<PlannerBlock>={})=>plannerBlockSchema.parse({id:"first",title:"수업",category:"study",start:"09:00",end:"11:00",mentalSource:"user",physicalSource:"user",mental:3,physical:1,shade:1,location:"",task:"",kind:"once",date,weekdays:[],...patch});
const app=(planner=emptyPlanner()):AppState=>({version:1,consentAt:now.toISOString(),consentVersion:"2026-10-growth-v1",answers:{...defaultAnswers,name:"할 일 검증"},schedule:defaultSchedule,days:[],inbody:[],planner});

test("월간 기간 막대는 주·월 경계에서 나뉘고 마감은 해당 날짜에만 표시한다",()=>{
  const period={start:"2026-11-28",end:"2026-12-02"};
  const planner=upsertTodo(emptyPlanner(),{...todo(),todayDate:undefined,period,dueDate:"2026-12-02",important:true});
  const restored=stateSchema.parse(JSON.parse(JSON.stringify(app(planner)))).planner!;
  assert.deepEqual(restored.todos?.[0].period,period);
  assert.equal(restored.todos?.[0].important,true);
  assert.equal(moveMonth("2026-01-31",1),"2026-02-28");
  assert.equal(plannerTodoSchema.safeParse({...todo(),period:{start:period.end,end:period.start}}).success,false);
  const weeks=monthWeeks("2026-12-02");
  const items=monthItems(restored,weeks);
  assert.deepEqual(weekItems(items,weeks[0]).visible.map(row=>[row.item.kind,row.start,row.end]),[["todo",0,2],["due",2,2]]);
  const november=monthWeeks("2026-11-28");
  assert.deepEqual(weekItems(monthItems(restored,november),november.at(-2)!).visible.map(row=>[row.start,row.end]),[[5,6]]);
  assert.equal(monthlyTodosForDate(restored,"2026-12-03").length,0);
  assert.equal(todosForDate(restored,"2026-12-03").length,1);
  assert.equal(scheduleContext(defaultSchedule,restored,"2026-12-01",initialCheckin(defaultAnswers)).scheduledMinutes,0);
});

test("월간 칸에서 밀린 시간 블록은 날짜별로 집계하고 반복 제외일도 지킨다",()=>{
  const planned={...emptyPlanner(),blocks:[block(),block({id:"second"}),block({id:"third"}),block({
    id:"repeat",kind:"fixed",weekdays:[3],excludedDates:[date],
  })]};
  const weeks=monthWeeks(date);
  const items=monthItems(planned,weeks);
  const result=weekItems(items,weeks.find(week=>week.includes(date))!);
  assert.equal(result.visible.length,2);
  assert.equal(result.overflow[2],1);
  assert.equal(items.some(item=>item.kind==="schedule"&&item.start===date&&item.occurrence.block.id==="repeat"),false);
});

test("제목만으로 할 일을 저장하고 기본 목록은 완료·제목·세부 설정만 표시한다",()=>{
  const p=upsertTodo(emptyPlanner(),todo());assert.equal(p.blocks.length,0);assert.equal(p.todos![0].dueDate,undefined);assert.equal(p.todos![0].estimate,undefined);
  const html=renderToStaticMarkup(<PlannerTodos planner={p} date={date} busy={false} onSave={async()=>{}}/>);
  assert.match(html,/발표자료 만들기 세부 설정/);assert.ok(!html.includes('type="date"'));assert.ok(!html.includes("예상 소요 시간"));assert.ok(!html.includes('role="dialog"'));
});
test("할 일 완료·취소는 시간을 만들거나 일정 전체를 완료하지 않는다",()=>{
  let p=upsertTodo(emptyPlanner(),todo());p.blocks=[block({todoId:"task"})];
  p=toggleTodo(p,"task",now);assert.equal(p.todos![0].status,"done");assert.equal(p.todos![0].completedAt,now.toISOString());assert.equal(p.records,undefined);
  p=toggleTodo(p,"task",now);assert.equal(p.todos![0].status,"open");assert.equal(p.todos![0].completedAt,undefined);
  assert.throws(()=>toggleTodo(p,"missing"));
});
test("하나의 할 일을 여러 일정에 배치하고 한 일정의 완료로 전체 할 일을 완료하지 않는다",()=>{
  const p=upsertTodo(emptyPlanner(),todo());let n=0;
  const placed=placeBlockRanges(p,block({todoId:"task"}),[{date,start:"14:00",end:"15:00"},{date:addDate(date,1),start:"10:00",end:"11:00"}],"group",true,()=>`new-${++n}`);
  placed.records=[{blockId:placed.blocks[0].id,date,status:"done",title:placed.blocks[0].title,start:"14:00",end:"15:00",recordedAt:now.toISOString()}];
  assert.equal(placed.todos![0].status,"open");assert.ok(placed.blocks.every(b=>b.todoId==="task"));assert.ok(!("todoId" in placed.templates[0]));
  assert.equal(todosForDate(placed,addDate(date,1)).length,1);
});
test("할 일 제목 변경은 연결된 기본 제목만 바꾸고 개별 작업명·배치 시간은 보존한다",()=>{
  const p=upsertTodo(emptyPlanner(),todo());p.blocks=[block({todoId:"task",title:todo().title}),block({id:"custom",todoId:"task",title:"자료 조사",start:"15:00",end:"16:00"})];
  const next=upsertTodo(p,{...todo(),title:"새 발표자료"});assert.equal(next.blocks[0].title,"새 발표자료");assert.equal(next.blocks[1].title,"자료 조사");assert.equal(next.blocks[0].start,"09:00");assert.equal(p.todos![0].title,todo().title);
});
test("할 일만 삭제하면 일정 연결만 풀고 연결 일정 삭제는 실제 기록을 남긴다",()=>{
  const p=upsertTodo(emptyPlanner(),todo());p.blocks=[block({todoId:"task"})];p.records=[{blockId:"first",date,title:"수업",start:"09:00",end:"11:00",status:"done",recordedAt:now.toISOString()}];
  const kept=removeTodo(p,"task");assert.equal(kept.blocks.length,1);assert.equal(kept.blocks[0].todoId,undefined);assert.equal(kept.todos!.length,0);
  const removed=removeTodo(p,"task",true);assert.equal(removed.blocks.length,0);assert.deepEqual(removed.records,p.records);
});
test("중첩 구간을 정확한 멤버별로 나누고 가로 분할 없이 모든 일정을 확인할 수 있다",()=>{
  const p={...emptyPlanner(),blocks:[block(),block({id:"second",title:"과제",start:"10:00",end:"12:00"}),block({id:"third",title:"발표",start:"10:30",end:"11:30"})]};
  const segments=calendarSegments(p,date);assert.deepEqual(segments.map(s=>[s.from,s.until,s.occurrences.length]),[[540,600,1],[600,630,2],[630,660,3],[660,690,2],[690,720,1]]);
  const html=renderToStaticMarkup(<PlannerCalendarBlocks planner={p} date={date} today={date} rows={calendarRows(p,date,false)} busy={false} selecting={false} onEdit={()=>{}} onMark={()=>{}} onCompleteTodo={()=>{}}/>);
  assert.match(html,/sp-overlap-cell/);assert.match(html,/겹친 일정 3개/);assert.match(html,/sp-overlap-corner/);assert.ok(!html.includes("width:50%"));assert.match(html,/과제/);assert.match(html,/발표/);
});
test("인접 일정과 허용 휴식에는 중복 경고를 만들지 않고 휴식 일부와 겹치면 정확히 표시한다",()=>{
  const p={...emptyPlanner(),blocks:[block({start:"09:00",end:"18:00",breakStart:"12:00",breakEnd:"13:00"}),block({id:"meal",start:"12:00",end:"13:00"})]};
  assert.equal(calendarSegments(p,date).filter(s=>s.occurrences.length>1).length,0);assert.deepEqual(validatePlanner(p),[]);
  p.blocks[1].end="13:30";const overlaps=calendarSegments(p,date).filter(s=>s.occurrences.length>1);assert.deepEqual(overlaps.map(s=>[s.from,s.until]),[[780,810]]);
});
test("자정을 넘는 일정은 다음날 겹치는 실제 구간에 메모를 표시한다",()=>{
  const p={...emptyPlanner(),blocks:[block({start:"23:00",end:"02:00"}),block({id:"next",date:addDate(date,1),start:"01:00",end:"03:00"})]};
  assert.deepEqual(calendarSegments(p,addDate(date,1)).filter(s=>s.occurrences.length>1).map(s=>[s.from,s.until]),[[60,120]]);assert.deepEqual(validatePlannerErrors(p),[]);assert.ok(validatePlanner(p).length);
});
test("일정 중복을 허용해도 잘못된 시간·누락된 연결·중복 ID·일일 수 제한은 검증한다",()=>{
  assert.ok(!plannerBlockSchema.safeParse({...block(),end:"09:00"}).success);
  assert.ok(!plannerSchema.safeParse({...emptyPlanner(),blocks:[block({todoId:"missing"})]}).success);
  assert.ok(!plannerSchema.safeParse({...emptyPlanner(),todos:[todo(),todo()]}).success);
  const p={...emptyPlanner(),blocks:Array.from({length:31},(_,i)=>block({id:`limit-${i}`}))};assert.ok(validatePlannerErrors(p).length);
});
test("반복 제외일 이후에도 중복 경고를 발견하고 전체 수정·하루 수정은 중복을 허용한다",()=>{
  const excludedDates=[date,addDate(date,7)],p={...emptyPlanner(),blocks:[block({kind:"fixed",weekdays:[3],excludedDates}),block({id:"other",kind:"fixed",weekdays:[3],excludedDates})]};
  assert.ok(validatePlanner(p).some(w=>w.includes(addDate(date,14))));
  const changed=changePlannerBlock(p,{...p.blocks[0],start:"10:00",end:"12:00"},{old:p.blocks[0],date:addDate(date,14),scope:"date",groupId:"g",keep:false},()=>"replacement");
  assert.equal(changed.blocks.length,3);assert.ok(validatePlanner(changed).length);assert.ok(changed.blocks[0].excludedDates.includes(addDate(date,14)));
});
test("중첩된 일정 시간·분야 시간·예상 부담은 같은 시간을 반복 합산하지 않는다",()=>{
  const p={...emptyPlanner(),blocks:[block({start:"09:00",end:"11:00",mental:2}),block({id:"overlap",start:"10:00",end:"12:00",mental:4})]};
  const a=app(p),context=scheduleContext(defaultSchedule,p,date,initialCheckin(a.answers));assert.equal(context.scheduledMinutes,180);assert.equal(context.mental,3.3);
  const analysis=growthAnalysis(a,date);assert.equal(analysis.plannedMinutes,180);assert.equal(analysis.categories.find(c=>c.key==="study")!.minutes,180);
});
test("중복 계획을 유지하면서 새 루틴은 겹친 구간 밖에 배치한다",()=>{
  const p={...emptyPlanner(),blocks:[block({start:"09:00",end:"11:00"}),block({id:"overlap",start:"10:00",end:"12:00"})]},a=app(p),c=initialCheckin(a.answers);
  const schedule=scheduleForDate(defaultSchedule,p,date),plan=buildTimeline(buildRoutines(a.answers,c),schedule);
  assert.ok(plan.timeline.some(t=>t.id.startsWith("plan-first")));assert.ok(plan.timeline.some(t=>t.id.startsWith("plan-overlap")));assert.ok(plan.warnings.some(w=>w.includes("겹쳐")));
  for(const t of plan.timeline.filter(t=>t.routineId)){const minutes=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(3));assert.ok(minutes(t.end)<=540||minutes(t.start)>=720);}
});
test("새 일정 미리보기에는 해당 일정의 중복만 안내하고 큰 일정 안의 모든 겹침도 찾는다",()=>{
  const p={...emptyPlanner(),blocks:[block(),block({id:"second",start:"10:00",end:"12:00"}),block({id:"new",start:"16:00",end:"17:00"})]};
  assert.ok(validatePlanner(p).length);assert.deepEqual(validatePlanner(p,new Set(["new"])),[]);
  const s={...defaultSchedule,events:[{id:"a",title:"긴 일정",start:"09:00",end:"14:00"},{id:"b",title:"앞 일정",start:"10:00",end:"11:00"},{id:"c",title:"뒤 일정",start:"12:00",end:"13:00"}]};
  assert.ok(scheduleOverlapWarnings(s).some(w=>w.includes("긴 일정")&&w.includes("뒤 일정")));
});
test("계정 API는 중첩 계획·할 일·연결·완료를 왕복 보존하고 잘못된 연결은 거절한다",async()=>{
  let row:{payload:string;revision:number}|null=null;
  const handlers=createStateHandlers(async()=>"todo-test",{get:async()=>row,save:async(_id,payload)=>{row={payload,revision:(row?.revision??0)+1};return row.revision;},remove:async()=>{row=null;}});
  let p=upsertTodo(emptyPlanner(),todo());p.blocks=[block({todoId:"task"}),block({id:"second",start:"10:00",end:"12:00"})];p=toggleTodo(p,"task",now);
  p.categoryColors={study:270,task:0};
  const s=app(p),put=(state:AppState)=>handlers.PUT(new Request("https://test.example/api/state",{method:"PUT",headers:{origin:"https://test.example"},body:JSON.stringify({state,revision:0})}));
  assert.equal((await put(s)).status,200);const restored=(await (await handlers.GET()).json()).state as AppState;
  assert.equal(restored.planner!.todos![0].status,"done");assert.equal(restored.planner!.blocks[0].todoId,"task");assert.ok(validatePlanner(restored.planner!).length);
  assert.deepEqual(restored.planner!.categoryColors,{study:270,task:0});
  restored.planner!.blocks[0].todoId="missing";assert.equal((await put(restored)).status,400);
  assert.ok(stateSchema.safeParse(app()).success);
});

test("이전 계정은 카테고리 기본색을 사용하고 색 설정은 검증된 색상값만 보존한다",()=>{
  const old=plannerSchema.parse(emptyPlanner());assert.equal(plannerHue("study",old.categoryColors),215);
  const changed=plannerSchema.parse({...old,categoryColors:{study:0,exercise:270}});
  assert.equal(plannerHue("study",changed.categoryColors),0);assert.equal(plannerHue("exercise",changed.categoryColors),270);assert.equal(plannerHue("work",changed.categoryColors),4);
  for(const categoryColors of [{study:-1},{study:360},{study:2.5},{study:"blue"},{unknown:215}])assert.equal(plannerSchema.safeParse({...old,categoryColors}).success,false);
  assert.equal(plannerHue("study",{}),215);
});

test("완료·미완료·주간·하루 일정은 같은 카테고리 설정을 공유하며 기록과 일정은 바뀌지 않는다",()=>{
  const p={...emptyPlanner(),blocks:[block()],records:[{blockId:"first",date,status:"done" as const,title:"수업",start:"09:00",end:"11:00",recordedAt:now.toISOString()}],categoryColors:{study:270}};
  const before=JSON.stringify(p);
  for(const compact of [false,true]){
    const html=renderToStaticMarkup(<PlannerCalendarBlocks planner={p} date={date} today={date} rows={calendarRows(p,date,compact)} busy={false} selecting={false} onEdit={()=>{}} onMark={()=>{}} onCompleteTodo={()=>{}}/>);
    assert.match(html,/is-done/);assert.match(html,/--block-hue:270/);assert.match(html,/완료 취소/);
  }
  const html=renderToStaticMarkup(<PlannerCalendarBlocks planner={{...p,records:[]}} date={date} today={date} rows={calendarRows(p,date,false)} busy={false} selecting={false} onEdit={()=>{}} onMark={()=>{}} onCompleteTodo={()=>{}}/>);
  assert.match(html,/--block-hue:270/);assert.ok(!html.includes("is-done"));assert.equal(JSON.stringify(p),before);
});

test("할 일 제목은 수정 버튼으로 열고 고정 하단 저장을 제공하며 완료 상태를 유지한다",()=>{
 const t=todo(),p=upsertTodo(emptyPlanner(),t);
 const html=renderToStaticMarkup(<PlannerTodos planner={p} date={date} busy={false} onSave={async()=>{}}/>);assert.match(html,/발표자료 만들기 수정/);
 const editor=renderToStaticMarkup(<PlannerTodoEditor todo={t} planner={p} date={date} busy={false} onSave={async()=>{}} onSaved={()=>{}} onClose={()=>{}}/>);
 assert.match(editor,/dialog-fixed-footer/);assert.match(editor,/form="todo-save-form"/);assert.match(editor,/To-do 저장/);
 const changed=upsertTodo(p,{...t,title:"발표자료 복습"});assert.equal(changed.todos?.[0].status,t.status);assert.equal(changed.todos?.[0].title,"발표자료 복습");
});

test("연결 기록의 제목만 동기화하고 성장·시각·원본 객체를 변경하지 않는다",()=>{
 const t=todo(),p=upsertTodo(emptyPlanner(),t),before={planner:p} as AppState,after={planner:upsertTodo(p,{...t,title:"고친 제목"})} as AppState;
 const record={title:t.title,sources:[{kind:"todo",id:t.id,date}],start:"same-start",end:"same-end",growthKind:"walk"} as any;
 const renamed=syncTodoRecordTitles(before,after,[record]);assert.equal(renamed[0].title,"고친 제목");assert.equal(record.title,t.title);assert.equal(renamed[0].growthKind,"walk");assert.equal(renamed[0].start,record.start);
 const custom={...record,title:"별도 수행 이름"};assert.equal(syncTodoRecordTitles(before,after,[custom])[0].title,custom.title);
});

test("월간 고정 일정 제외는 저장 데이터를 유지하고 생략 해제는 모든 행을 표시한다",()=>{
 const fixed=block({id:"fixed-toggle",kind:"fixed",weekdays:[1,2,3,4,5]}),once=block({id:"once-toggle",kind:"once",date});
 const p=plannerSchema.parse({...emptyPlanner(),blocks:[fixed,once],todos:[todo()]}),before=JSON.stringify(p),weeks=monthWeeks(date);
 const all=monthItems(p,weeks),filtered=monthItems(p,weeks,true);
 assert.ok(all.some(x=>x.kind==="schedule"&&x.occurrence.block.kind==="fixed"));assert.ok(!filtered.some(x=>x.kind==="schedule"&&x.occurrence.block.kind==="fixed"));assert.ok(filtered.some(x=>x.kind==="todo"));assert.equal(JSON.stringify(p),before);
 const week=weeks.find(w=>w.includes(date))!,compact=monthWeekItems(all,week,true),full=monthWeekItems(all,week,false);
 assert.ok(compact.rowCount<=3);assert.ok(full.overflow.every(n=>n===0));assert.ok(full.rowCount>1);
});

test("월간 생략 모드는 세 개까지 표시하고 네 번째부터 더 보기로 센다",()=>{
 const weeks=monthWeeks(date),week=weeks.find(w=>w.includes(date))!;
 const p=plannerSchema.parse({...emptyPlanner(),todos:Array.from({length:5},(_,i)=>({...todo(),id:`three-${i}`,title:`할 일 ${i}`}))});
 const items=monthItems(p,weeks),compact=monthWeekItems(items,week,true),full=monthWeekItems(items,week,false),day=week.indexOf(date);
 assert.equal(compact.visible.length,3);assert.equal(compact.rowCount,3);assert.equal(compact.overflow[day],2);assert.equal(full.visible.length,5);assert.equal(full.overflow[day],0);
});

test("체크만 저장한 일정은 시간 확인 버튼을 표시하고 실제 수행이 있어야 반영 완료로 표시한다",()=>{
  const b=block(),p={...emptyPlanner(),blocks:[b],records:[{blockId:b.id,date,status:"done" as const,title:b.title,start:b.start,end:b.end,recordedAt:now.toISOString()}]};
  const actual:PetExecution={id:"real",title:b.title,type:"study",start:`${date}T00:00:00Z`,end:`${date}T02:00:00Z`,intensity:"moderate",sources:[{kind:"planner",id:b.id,date}],cancelled:false,feeling:"same",updatedAt:now.toISOString(),status:"done"};
  const render=(executionRecords:PetExecution[])=>renderToStaticMarkup(<PlannerCalendarBlocks planner={p} executionRecords={executionRecords} date={date} today={date} rows={calendarRows(p,date,false)} busy={false} selecting={false} onEdit={()=>{}} onMark={()=>{}} onCompleteTodo={()=>{}}/>);
  const before=structuredClone(p);
  assert.match(render([]),/수업 실제 시간 확인/);assert.doesNotMatch(render([]),/>반영 완료</);
  assert.match(render([actual]),/>반영 완료</);assert.doesNotMatch(render([actual]),/수업 실제 시간 확인/);
  assert.match(render([{...actual,cancelled:true}]),/수업 실제 시간 확인/);
  assert.match(render([{...actual,sources:[{kind:"planner",id:b.id,date:"2026-11-03"}]}]),/수업 실제 시간 확인/);
  assert.deepEqual(p,before);
});
test("겹친 일정도 체크만 완료와 실제 수행 반영을 구분하여 확인할 수 있다",()=>{
  const a=block(),b=block({id:"second",title:"운동",category:"exercise"}),p={...emptyPlanner(),blocks:[a,b],records:[{blockId:a.id,date,status:"done" as const,title:a.title,start:a.start,end:a.end,recordedAt:now.toISOString()}]};
  const segment=calendarSegments(p,date).find(s=>s.occurrences.length===2)!;
  const html=renderToStaticMarkup(<OverlapDialog segment={segment} planner={p} date={date} today={date} busy={false} onClose={()=>{}} onEdit={()=>{}} onMark={()=>{}} onCompleteTodo={()=>{}}/>);
  assert.match(html,/체크 완료 · 시간 미확인/);assert.match(html,/실제 시간 확인·반영/);
});

test("할 일 삭제는 별도 확인 창과 고정 하단 최종 삭제 버튼을 제공한다",()=>{
  const only=renderToStaticMarkup(<TodoDeleteDialog title="삭제 검증" linkedCount={0} busy={false} onClose={()=>{}} onDelete={async()=>{}}/>);
  assert.match(only,/To-do를 삭제할까요/);assert.match(only,/dialog-fixed-footer/);assert.match(only,/To-do 삭제/);assert.doesNotMatch(only,/type="checkbox"/);
  const linked=renderToStaticMarkup(<TodoDeleteDialog title="삭제 검증" linkedCount={2} busy={false} onClose={()=>{}} onDelete={async()=>{}}/>);
  assert.match(linked,/예정 일정 2개/);assert.match(linked,/To-do만 삭제/);assert.doesNotMatch(linked,/checked=""/);
});
test("할 일만 삭제하면 연결만 해제하고 함께 삭제해도 수행 기록과 다른 일정은 보존한다",()=>{
  const t=todo(),linked=block({todoId:t.id}),other=block({id:"unrelated"});
  const p={...emptyPlanner(),todos:[t],blocks:[linked,other],records:[{blockId:linked.id,date,status:"done" as const,title:linked.title,start:linked.start,end:linked.end,recordedAt:now.toISOString()}]};
  const before=structuredClone(p),only=removeTodo(p,t.id,false),all=removeTodo(p,t.id,true);
  assert.equal(only.todos?.length,0);assert.equal(only.blocks.length,2);assert.equal(only.blocks[0].todoId,undefined);
  assert.equal(all.todos?.length,0);assert.deepEqual(all.blocks,[other]);assert.deepEqual(all.records,p.records);assert.deepEqual(only.records,p.records);assert.deepEqual(p,before);
});
