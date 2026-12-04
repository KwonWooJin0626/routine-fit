"use client";
import { useMemo } from "react";
import { localDate,type AppState,type Day } from "@/lib/model";
import { buildRoutineEvidence } from "@/lib/routine-evidence";
import { useVisibleMinute } from "./use-visible-minute";

export function RoutineEvidencePanel({app,date,day,busy,onRefresh}:{app:AppState;date:string;day?:Day;busy:boolean;onRefresh:()=>void}){
 const minute=useVisibleMinute(),e=useMemo(()=>buildRoutineEvidence(app,date,new Date()),[app,date,minute]),s=e.summary;
 const changed=date===localDate()&&(e.observations.length>0||!!day?.recommendation?.evidenceKey)&&day?.recommendation?.evidenceKey!==e.key;
 const direction=e.tired&&e.physicalHigh?"편안한 휴식 먼저":e.mentalHigh?"집중은 짧게 · 휴식 챙기기":e.physicalHigh?"추가 운동보다 회복 먼저":"남은 시간에 맞춰 가볍게";
 return <section className="routine-evidence-panel" aria-label="실제 기록 기반 추천 근거"><div className="routine-evidence-summary"><span><small>확인된 계획 대비 실제</small><b>{s.comparedPlannedMinutes?`${s.comparedPlannedMinutes}분 → ${s.actualMinutes}분`:s.confirmedMinutes?`실제 ${s.confirmedMinutes}분 확인 · 당시 계획 미확인`:"비교할 실제 시간이 필요해요"}</b></span><span><small>시간 확인 대기</small><b>{s.unconfirmedCount}건</b></span><span><small>오늘의 조정 방향</small><b>{direction}</b></span></div>
  {changed&&<div className="routine-evidence-update" role="status"><span>새 실제 기록이 있어요. 지금 목록은 유지하고 추천을 조정할 수 있어요.</span><button type="button" className="text-link" disabled={busy} onClick={onRefresh}>새 기록으로 추천 조정하기</button></div>}
  <details><summary>추천 근거와 기록 범위</summary><p>오늘 현재까지 종료된 일정과 실제 수행을 비교해요. 미확인 기록과 미래 일정을 미실행으로 계산하지 않아요.</p><p>오늘 확인한 활동 {s.confirmedMinutes}분 · 계획보다 더 수행한 시간 {s.overrunMinutes}분. 수행량은 겹친 시간과 연결된 출처를 한 번만 집계해요.</p><p>정신적 부담: {e.mentalSource==="actual"?"직접 확인한 부담 참고":e.mentalSource==="planned"?"계획의 예상 부담 참고":"최근 집중 시간·컨디션 참고"} · 육체적 피로: {e.physicalSource==="actual"?"직접 확인한 피로 참고":e.physicalSource==="planned"?"계획의 예상 피로 참고":"확인한 활동 시간·컨디션 참고"}.</p><p>분량 조절은 최근 7일을 먼저 보고, 부족하면 최근 28일을 참고해요. 같은 활동·분량대의 실제 기록 5건과 3일 이상이 있어야 수행 시간으로 개인화해요. 게임 체력·코인·친밀도는 추천 근거로 사용하지 않아요.</p></details>
 </section>;
}
