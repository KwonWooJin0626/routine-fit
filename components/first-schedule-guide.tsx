"use client";
import {CalendarDays} from "lucide-react";
export function FirstScheduleGuide({phase,resuming,canCheck,busy,onStart,onLater,onDone,onChecks,onPet}:{phase:"welcome"|"saved"|"executed";resuming:boolean;canCheck:boolean;busy:boolean;onStart:()=>void;onLater:()=>void;onDone:()=>void;onChecks:()=>void;onPet?:()=>void}){
 const step=phase==="welcome"?0:phase==="saved"?1:2;
 // Once a schedule exists the calendar is the point, so the guide becomes one line.
 if(step>0)return <section className="first-schedule-guide is-compact" aria-label="첫 일정 사용 안내">
  <h3>{step===1?"첫 일정이 등록됐어요!":"실제 실천까지 기록했어요!"}</h3>
  <div className="first-schedule-guide-actions">{step===2&&onPet?<button className="text-link" type="button" disabled={busy} onClick={onPet}>강아지 만나기 · 선택</button>:step===1&&canCheck?<button className="text-link" type="button" disabled={busy} onClick={onChecks}>실천 체크 열기</button>:<button className="text-link" type="button" disabled={busy} onClick={onStart}>일정 하나 더 등록</button>}<button className="text-link is-quiet" type="button" disabled={busy} onClick={onDone}>안내 완료</button></div>
 </section>;
 return <section className="first-schedule-guide" aria-label="첫 일정 사용 안내">
  <ol aria-label="시작 단계">{["일정 등록","실천 기록","강아지 변화"].map((label,i)=><li key={label} aria-current={i===0?"step":undefined}><span>{i+1}</span>{label}</li>)}</ol>
  <div className="first-schedule-guide-body"><div className="first-schedule-guide-icon"><CalendarDays size={24}/></div><div><h3>오늘이나 이번 주에 예정된 일이 있나요?</h3><p>수업, 출근, 운동처럼 시간이 정해진 일정 하나부터 등록해보세요.</p></div></div>
  <div className="first-schedule-guide-actions"><button className="button primary" type="button" disabled={busy} onClick={onStart}>{resuming?"첫 일정 이어서 작성":"첫 일정 등록하기"}</button><button className="text-link" type="button" disabled={busy} onClick={onLater}>나중에 할게요</button></div>
 </section>;
}
