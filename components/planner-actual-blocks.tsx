"use client";
import type { PetExecution } from "@/lib/pet-model";
import type { Planner } from "@/lib/planner-model";
import type { CalendarRow } from "@/lib/planner-grid";
import { separateActualSegmentsForDate } from "@/lib/planner-actual";
import { plannerSwatch } from "@/lib/planner-colors";
import { calendarSegments } from "@/lib/planner-overlap";
import { segmentRect } from "./planner-calendar-blocks";
import { toTime } from "@/lib/model";

export function PlannerActualBlocks({records,planner,date,rows,busy,onEdit}:{records:PetExecution[];planner:Planner;date:string;rows:CalendarRow[];busy:boolean;onEdit?:(record:PetExecution)=>void}){
 const plans=calendarSegments(planner,date);
 return separateActualSegmentsForDate(records,date,planner).map(s=>{
  const rect=segmentRect(rows,s.from,s.until);if(!rect)return null;
  const end=s.until===1440?"24:00":toTime(s.until),start=toTime(s.from),minutes=Math.round((s.until-s.from)*10)/10;
  return <button type="button" key={s.key} className="sp-actual-block" data-compares={plans.some(p=>p.from<s.until&&p.until>s.from)||undefined} data-actual-id={s.record.id} data-short={rect.height<36||undefined} disabled={busy||!onEdit} style={{...plannerSwatch(s.category,2,planner.categoryColors),top:rect.top+1,height:Math.max(18,rect.height-2),"--actual-lane":s.lane,"--actual-lanes":s.lanes} as React.CSSProperties} aria-label={`${s.record.title} 실천 ${start}–${end} · ${minutes}분 수정`} title={`${s.record.title} · 실제 ${start}–${end} · ${minutes}분`} onPointerDown={e=>e.stopPropagation()} onClick={()=>onEdit?.(s.record)}><strong>✓ {s.record.title} · {minutes}분</strong>{rect.height>=44&&<small>{start}–{end} · 실제 {minutes}분</small>}</button>;
 });
}
