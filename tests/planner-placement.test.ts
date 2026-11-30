import test from "node:test";
import assert from "node:assert/strict";
import { emptyPlanner, type PlannerBlock } from "../lib/planner-model";
import { changePlannerBlock, placeBlockRanges } from "../lib/planner-placement";
import { blocksForDate,occurrencesInWindow,validatePlanner } from "../lib/planner";
let serial=0;
const id=()=>`placement-test-${++serial}`;
const block:PlannerBlock={id:"draft",title:"집중 학습",category:"study",location:"도서관",task:"강의 복습",start:"09:00",end:"11:00",mental:3,physical:1,shade:2,kind:"fixed",date:"2026-10-26",weekdays:[1],excludedDates:[]};
const ranges=[{date:"2026-10-26",start:"09:00",end:"11:00"},{date:"2026-10-28",start:"14:00",end:"15:30"}];

test("요일마다 다른 시간을 저장하고 다음 주에도 각 요일의 시간을 유지한다",()=>{
  const planner=emptyPlanner(),before=structuredClone(planner);
  const next=placeBlockRanges(planner,block,ranges,"group",true,id);
  assert.deepEqual(planner,before);assert.equal(next.blocks.length,2);assert.equal(next.templates.length,1);
  assert.deepEqual(blocksForDate(next,"2026-11-02").map(b=>[b.start,b.end]),[["09:00","11:00"]]);
  assert.deepEqual(blocksForDate(next,"2026-11-04").map(b=>[b.start,b.end]),[["14:00","15:30"]]);
  assert.equal(blocksForDate(next,"2026-11-03").length,0);
  assert.ok([...next.blocks,...next.templates].every(b=>b.groupId==="group"));
});
test("날짜별 일정은 선택한 날짜만 배치하고 기존 템플릿·기록은 보존한다",()=>{
  const base=placeBlockRanges(emptyPlanner(),{...block,kind:"once"},ranges,"group",true,id);
  const p={...base,records:[{blockId:base.blocks[0].id,date:ranges[0].date,status:"done" as const,title:block.title,start:block.start,end:block.end,recordedAt:"2026-10-26T03:00:00Z"}]};
  const next=placeBlockRanges(p,{...block,kind:"once"},[{date:"2026-10-30",start:"23:30",end:"00:00"}],"group",false,id);
  assert.deepEqual(next.records,p.records);assert.deepEqual(next.templates,p.templates);
  assert.equal(blocksForDate(next,"2026-11-02").length,0);assert.equal(next.blocks.at(-1)?.end,"00:00");
});
test("선택 사이·기존 일정·다음 날 자정 겹침은 모두 저장하고 경고한다",()=>{
  const p=emptyPlanner(),before=structuredClone(p);
  const overlap=placeBlockRanges(p,block,[ranges[0],{...ranges[0],start:"10:00"}],"group",false,id);assert.equal(overlap.blocks.length,2);assert.ok(validatePlanner(overlap).some(w=>w.includes("겹쳐요")));
  const existing=placeBlockRanges(p,{...block,kind:"once"},[{date:"2026-10-27",start:"23:00",end:"01:00"}],"old",false,id);
  const overnight=placeBlockRanges(existing,{...block,kind:"once"},[{date:"2026-10-28",start:"00:30",end:"02:00"}],"group",false,id);assert.equal(overnight.blocks.length,2);assert.ok(validatePlanner(overnight).some(w=>w.includes("겹쳐요")));
  assert.deepEqual(p,before);assert.equal(existing.blocks.length,1);
});
test("쉬는 시간은 각 시작 시각으로 이동하고 짧은 블록이나 종료일 오류를 검증한다",()=>{
  const withBreak={...block,breakStart:"09:30",breakEnd:"10:00"};
  const next=placeBlockRanges(emptyPlanner(),withBreak,ranges,"group",false,id);
  assert.equal(next.blocks[1].breakStart,"14:30");assert.equal(next.blocks[1].breakEnd,"15:00");
  assert.throws(()=>placeBlockRanges(emptyPlanner(),withBreak,[{...ranges[1],end:"14:45"}],"group",false,id),/쉬는 시간/);
  assert.throws(()=>placeBlockRanges(emptyPlanner(),{...block,until:"2026-10-27"},ranges,"group",false,id),/종료일/);
  assert.throws(()=>placeBlockRanges(emptyPlanner(),block,[],"group",false,id),/하나 이상/);
  assert.throws(()=>placeBlockRanges(emptyPlanner(),block,[{...ranges[0],end:"09:00"}],"group",false,id),/다르게/);
});

const editPeriod=(planner:ReturnType<typeof emptyPlanner>,patch:Partial<PlannerBlock>)=>changePlannerBlock(planner,{...planner.blocks[0],...patch},{old:planner.blocks[0],date:"2026-11-02",scope:"all",groupId:"group",keep:false},id);
test("고정 일정 기간 축소는 양 끝 날짜를 포함하고 완료 기록과 다른 일정은 보존한다",()=>{
  const old={...block,date:"2026-10-26",until:"2026-12-28"};
  const p={...emptyPlanner(),blocks:[old,{...block,id:"other",groupId:"group"}],records:[{blockId:old.id,date:"2026-10-26",status:"done" as const,title:old.title,start:old.start,end:old.end,recordedAt:"2026-10-26T03:00:00Z"}]};
  const next=editPeriod(p,{date:"2026-11-02",until:"2026-11-09"});
  const dates=["2026-10-26","2026-11-02","2026-11-09","2026-11-16"];
  assert.deepEqual(dates.map(d=>blocksForDate(next,d).some(b=>b.id===old.id)),[false,true,true,false]);
  assert.deepEqual(next.records,p.records);assert.deepEqual(next.blocks[1],p.blocks[1]);assert.deepEqual(next.templates,p.templates);
  const extended=editPeriod(next,{until:undefined});assert.ok(blocksForDate(extended,"2027-11-01").some(b=>b.id===old.id));
});
test("반복 시작일과 종료일이 같아도 저장되고 밤샘 일정은 다음 날까지 표시된다",()=>{
  const p={...emptyPlanner(),blocks:[{...block,start:"23:00",end:"01:00"}]};
  const next=editPeriod(p,{date:"2026-11-02",until:"2026-11-02"});
  assert.equal(blocksForDate(next,"2026-11-02").length,1);
  assert.equal(occurrencesInWindow(next,"2026-11-03").length,1);
  assert.equal(blocksForDate(next,"2026-11-09").length,0);
  assert.throws(()=>editPeriod(p,{until:"2026-10-25"}),/종료일/);
});
test("하루만 수정하면 반복 기간은 유지하고 그날의 개별 일정만 생성한다",()=>{
  const p={...emptyPlanner(),blocks:[{...block,until:"2026-12-28"}]};
  const next=changePlannerBlock(p,{...p.blocks[0],title:"그날만 변경"},{old:p.blocks[0],date:"2026-11-02",scope:"date",groupId:"group",keep:false},id);
  assert.equal(next.blocks[0].until,"2026-12-28");assert.equal(next.blocks[0].date,block.date);
  assert.equal(blocksForDate(next,"2026-11-02")[0].kind,"once");assert.equal(blocksForDate(next,"2026-11-09")[0].title,block.title);
});
