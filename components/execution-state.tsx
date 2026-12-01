import { CheckCheck, Clock3 } from "lucide-react";

/** A completion check is never evidence of execution time or growth. */
export function ExecutionState({confirmed}:{confirmed:boolean}){
  const Icon=confirmed?CheckCheck:Clock3;
  return <span className={`execution-state ${confirmed?"is-confirmed":"is-pending"}`}><Icon size={14} aria-hidden="true"/>{confirmed?"실천 반영 완료":"체크 완료 · 시간 미확인"}</span>;
}
