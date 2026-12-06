"use client";
import { useState, type PointerEvent } from "react";
import { Check,Repeat2,TriangleAlert,Clock3 } from "lucide-react";
import { calendarSegments,type CalendarSegment } from "@/lib/planner-overlap";
import { plannerCategories,type Planner,type PlannerBlock } from "@/lib/planner-model";
import { plannerSwatch } from "@/lib/planner-colors";
import { separateActualSegmentsForDate } from "@/lib/planner-actual";
import { ExecutionState } from "./execution-state";
import type { PetExecution } from "@/lib/pet-model";
import type { CalendarRow } from "@/lib/planner-grid";
import { toTime } from "@/lib/model";
import { occurrencesInWindow } from "@/lib/planner";
import { Dialog } from "./forms";
import type { PlannerMark } from "./schedule-workspace";
import type { TimeDragKind } from "@/lib/planner-time-edit";
import type { TimeSelection } from "./use-planner-time-drag";
import { plannerTimeExecution, plannerTimeRecord } from "@/lib/planner-time-edit";

export type CalendarTimeControls={selected:TimeSelection|null;dragging:boolean;
  onStart:(e:PointerEvent<HTMLElement>,b:PlannerBlock,date:string,kind?:TimeDragKind)=>void;
  onSelect:(b:PlannerBlock,date:string)=>void;consumeClick:()=>boolean};

export function segmentRect(rows:CalendarRow[],from:number,until:number){
  const slots=rows.filter(r=>r.kind==="slot"&&r.from<until&&r.until>from);if(!slots.length)return null;
  const first=slots[0],last=slots.at(-1)!;
  const top=first.top+(Math.max(from,first.from)-first.from)*.8;
  return {top,height:last.top+(Math.min(until,last.until)-last.from)*.8-top};
}
export function PlannerCalendarBlocks({highlightId,planner,executionRecords=[],date,today,rows,busy,selecting,onEdit,onMark,onCompleteTodo,timeControls}:{highlightId?:string;planner:Planner;executionRecords?:PetExecution[];date:string;today:string;rows:CalendarRow[];busy:boolean;selecting:boolean;onEdit:(b:PlannerBlock,date:string)=>void;onMark:(b:PlannerBlock,date:string,status:PlannerMark)=>void;onCompleteTodo:(id:string)=>void;timeControls?:CalendarTimeControls}){
  const [opened,setOpened]=useState<{from:number;until:number}|null>(null);
  const selectedId=timeControls?.selected?.id;
  const actualSegments=separateActualSegmentsForDate(executionRecords,date,planner);
  const segments=selectedId?[
    ...calendarSegments({...planner,blocks:planner.blocks.filter(b=>b.id!==selectedId)},date),
    ...occurrencesInWindow({...planner,blocks:planner.blocks.filter(b=>b.id===selectedId)},date).map(o=>({from:o.from,until:o.until,occurrences:[o]}))
  ]:calendarSegments(planner,date);
  const active=opened?segments.find(s=>s.from===opened.from&&s.until===opened.until&&s.occurrences.length>1):undefined;
  return <>{segments.map(s=>{
    const rect=segmentRect(rows,s.from,s.until);if(!rect)return null;
    const compares=actualSegments.some(a=>a.from<s.until&&a.until>s.from);
    const o=s.occurrences[0],b=o.block,done=plannerTimeRecord(planner,b,o.date)?.status==="done";
    if(s.occurrences.length>1)return <div className="sp-overlap-wrap" data-actual-overlap={compares||undefined} key={`${s.from}-${s.until}`} style={{...rect,left:0,right:0}} onPointerDown={e=>{if(!selecting)e.stopPropagation();}}>
      <button type="button" className="sp-overlap-cell" disabled={busy||selecting} aria-label={`${date} ${toTime(s.from)}–${toTime(s.until)} 겹친 일정 ${s.occurrences.length}개`} onClick={()=>setOpened({from:s.from,until:s.until})}>
        <strong>{b.title} 외 {s.occurrences.length-1}개</strong>{rect.height>=40&&<small>{toTime(s.from)}–{s.until===1440?"24:00":toTime(s.until)} · 시간 겹침</small>}<span className="sp-overlap-corner" aria-hidden="true">{s.occurrences.length}</span>
      </button><div className="sp-overlap-preview" role="tooltip"><b>겹친 일정 {s.occurrences.length}개</b>{s.occurrences.map(x=><span key={`${x.block.id}:${x.date}`}>{x.block.title} · {x.block.start}–{x.block.end}</span>)}<small>눌러서 완료·수정하기</small></div>
    </div>;
    const actual=plannerTimeExecution(executionRecords,b,o.date);
    const chosen=timeControls?.selected?.id===b.id&&timeControls.selected.date===o.date;
    const resizable=o.date===date&&s.from===o.from&&s.until===o.until;
    const style={...plannerSwatch(b.category,b.shade,planner.categoryColors),...rect,left:0,right:0};
    return <div key={`${b.id}:${o.date}:${s.from}-${s.until}`} className={`sp-event ${b.kind} ${done?"is-done":""} ${highlightId===b.id?"is-first-created":""} ${chosen?"is-time-selected":""} ${chosen&&timeControls?.dragging?"is-time-drag-origin":""}`} data-block-id={b.id} data-actual-overlap={compares||undefined} data-short={rect.height<44||undefined} data-execution={actual?"confirmed":done?"checked":"planned"} style={style} onPointerDown={e=>{if(!selecting)e.stopPropagation();}}>
      <button type="button" className="sp-event-complete" disabled={busy||selecting||o.date>today} aria-pressed={done} aria-label={`${b.title} ${o.date} ${done?"완료 취소":"일정 완료"}`} onClick={()=>onMark(b,o.date,done?"clear":"done")}>{done?<Check size={13}/>:<span/>}</button>
      {done&&!actual&&<button type="button" className="sp-event-confirm" disabled={busy||selecting||o.date>today} aria-label={`${b.title} 실제 시간 확인`} title="체크만 완료됐어요. 실제 시간을 확인하면 분석과 선택한 강아지에 반영돼요." onClick={()=>onMark(b,o.date,"edit")}><Clock3 size={13}/></button>}{actual&&<button type="button" className="sp-event-reflected" disabled={busy||selecting} aria-label={`${b.title} 실제 수행 수정`} title="반영 완료 · 눌러 실제 수행 수정" onClick={()=>onMark(b,o.date,"edit")}><Check size={12} aria-hidden="true"/><span className="sr-only">반영 완료</span></button>}
      <button type="button" className="sp-event-open" disabled={busy||selecting} onPointerDown={e=>timeControls?.onStart(e,b,o.date)} onContextMenu={e=>{if(timeControls)e.preventDefault();}} onKeyDown={e=>{if(timeControls&&e.key===" "&&!e.repeat){e.preventDefault();timeControls.onSelect(b,o.date);}}} onClick={e=>{if(timeControls?.consumeClick()){e.preventDefault();return;}onEdit(b,o.date);}} title={`${b.title} · ${b.start}–${b.end}`} aria-label={`${b.title} ${b.start}–${b.end} ${b.location} 수정`} aria-description={`${plannerCategories[b.category]} · 정신적 부담 ${b.mental}/5 · 육체적 피로 ${b.physical}/5 · ${actual?"실제 수행 확인됨":done?"체크 완료 · 실제 시간 미확인":"계획됨"}`} aria-describedby={timeControls?"sp-time-drag-help":undefined}><strong>{b.kind==="fixed"&&<Repeat2 size={10}/>} {b.title}</strong>{rect.height>=38&&<small>{b.start}–{b.end}{o.date!==date?" · 전날 시작":""}</small>}</button>
      {chosen&&resizable&&(["start","end"] as const).map(kind=><button type="button" key={kind} className={`sp-time-resize ${kind}`} disabled={busy||selecting} aria-label={`${b.title} ${kind==="start"?"시작":"종료"} 시간 조절`} title={`${kind==="start"?"시작":"종료"} 시간을 끌어서 조절 · 키보드는 상세 설정`} onPointerDown={e=>timeControls?.onStart(e,b,o.date,kind)} onClick={e=>{e.stopPropagation();if(e.detail===0)onEdit(b,o.date);}}><span/></button>)}
    </div>;
  })}{active&&<OverlapDialog executionRecords={executionRecords} segment={active} date={date} today={today} planner={planner} busy={busy} onClose={()=>setOpened(null)} onEdit={(b,d)=>{setOpened(null);onEdit(b,d);}} onMark={(b,d,status)=>{setOpened(null);onMark(b,d,status);}} onCompleteTodo={onCompleteTodo} onSelectTime={timeControls?(b,d)=>{setOpened(null);timeControls.onSelect(b,d);}:undefined}/>}</>;
}
export function OverlapDialog({segment,executionRecords=[],date,today,planner,busy,onClose,onEdit,onMark,onCompleteTodo,onSelectTime}:{segment:CalendarSegment;executionRecords?:PetExecution[];date:string;today:string;planner:Planner;busy:boolean;onClose:()=>void;onEdit:(b:PlannerBlock,date:string)=>void;onMark:(b:PlannerBlock,date:string,status:PlannerMark)=>void;onCompleteTodo:(id:string)=>void;onSelectTime?:(b:PlannerBlock,date:string)=>void}){
  return <Dialog title="겹친 일정 메모" subtitle={`${date} ${toTime(segment.from)}–${segment.until===1440?"24:00":toTime(segment.until)} · 일정 ${segment.occurrences.length}개`} onClose={onClose}>
    <p className="sp-overlap-note"><TriangleAlert size={17}/>같은 시간에 등록된 일정이에요. 각 일정을 확인하거나 이대로 유지할 수 있어요.</p>
    <div className="sp-overlap-items">{segment.occurrences.map(o=>{
      const b=o.block,actual=executionRecords.find(r=>!r.cancelled&&r.sources.some(src=>src.kind==="planner"&&src.id===b.id&&src.date===o.date)),record=planner.records?.find(r=>r.blockId===b.id&&r.date===o.date),todo=planner.todos?.find(t=>t.id===b.todoId);
      return <article key={`${b.id}:${o.date}`} style={plannerSwatch(b.category,b.shade,planner.categoryColors)}><div><button type="button" className="routine-check" disabled={busy||o.date>today} aria-label={`${b.title} 일정 ${record?.status==="done"?"완료 취소":"완료"}`} aria-pressed={record?.status==="done"} onClick={()=>onMark(b,o.date,record?.status==="done"?"clear":"done")}>{record?.status==="done"?<Check size={16}/>:<span/>}</button><div><b>{b.title}</b><p>{b.start}–{b.end} · {plannerCategories[b.category]}{o.date!==date?" · 전날 시작":""}</p>{record&&record.status!=="skipped"&&<ExecutionState confirmed={!!actual}/>}</div></div>{record&&record.status!=="skipped"&&!actual&&<button type="button" className="button secondary" disabled={busy||o.date>today} onClick={()=>onMark(b,o.date,"edit")}>실제 시간 확인·반영</button>}<button type="button" className="button secondary" disabled={busy} onClick={()=>onEdit(b,o.date)}>세부 설정</button>{todo&&record?.status==="done"&&todo.status!=="done"&&<button type="button" className="text-link" disabled={busy} onClick={()=>onCompleteTodo(todo.id)}>To-do도 완료하기</button>}</article>;
    })}</div>{onSelectTime&&<div className="sp-overlap-time-actions"><b>시간을 조절할 일정 선택</b>{segment.occurrences.map(o=><button type="button" className="button secondary" key={o.block.id+o.date} disabled={busy} onClick={()=>onSelectTime(o.block,o.date)}>{o.block.title} · 시간 조절</button>)}</div>}<div className="dialog-actions"><button type="button" className="button secondary" onClick={onClose}>이대로 유지 · 닫기</button></div>
  </Dialog>;
}
