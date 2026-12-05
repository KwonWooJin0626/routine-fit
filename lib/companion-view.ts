import type { AppState } from "./model";
import type { PetDocument,PetView } from "./pet-model";
import { calculatePet,petBaseState } from "./pet-engine";
import { calculateBurden } from "./life-burden";

/** Preserve the archived growth/stamina engine; publish one consistent 24h burden view. */
export function companionView(doc:PetDocument,app:AppState|null,now=new Date()):PetView{
  const original=calculatePet(doc,now),burden=calculateBurden(app?.activityJournal?.records??doc.records,now,app?.lifeBurden);
  const stress=burden.score??30;
  return {...original,burden,stats:{...original.stats,stress},baseState:petBaseState(original.stats.fullness,burden.score??0,original.stats.stamina,original.stats.maxStamina),
    reasons:[...(original.stats.stamina<=original.stats.maxStamina*.25?["기록 기준 체력이 낮아요"]:[]),...(original.stats.fullness<=30?["포만감 기록이 낮아요"]:[]),...(burden.score!==null&&burden.score>=80?["최근 24시간 생활 부담이 높아요"]:[])],
    changes:original.changes.map(e=>({...e,stress:burden.contributions.find(c=>c.id===e.id)?.points??0}))};
}
