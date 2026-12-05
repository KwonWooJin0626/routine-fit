import type {PetExecution} from "./pet-model";
import {PetError} from "./pet-model";
import {executionsOverlap} from "./pet-execution";
import {koreanDate,validSleepSession,type SleepRecord} from "./sleep";

/** Confirmed actual times only; check-in/target timestamps never become sleep facts. */
export function reconcileSleepSession(original:PetExecution[],sleeps:SleepRecord[],date:string,now:Date,activate=false){
 const records=structuredClone(original),source={kind:"sleep" as const,id:date,date};
 let old=records.find(r=>r.type==="sleep"&&r.sources.some(s=>s.kind==="sleep"&&s.date===date));
 if(old?.cancelled&&!activate)return original;
 const start=sleeps.find(r=>r.sessionDate===date&&r.kind==="bed")?.actualAt,end=sleeps.find(r=>r.sessionDate===date&&r.kind==="wake")?.actualAt;
 if(!start||!end){if(!old||old.cancelled)return original;old.cancelled=true;old.updatedAt=now.toISOString();return records;}
 if(!validSleepSession(start,end,now)||koreanDate(new Date(end))!==date)throw new PetError("실제 취침·기상 시각과 기상일을 확인해주세요. 최근 90일, 최대 24시간까지 기록할 수 있어요.");
 old??=records.find(r=>!r.cancelled&&r.type==="sleep"&&r.start===start&&r.end===end);
 if(records.some(r=>!r.cancelled&&r.type!=="meal"&&r.id!==old?.id&&executionsOverlap(r,{start,end})))throw new PetError("수면 구간이 다른 실제 수행과 겹쳐요. 수행 시각을 먼저 확인해주세요.",409);
 const linked=old?.sources.some(s=>s.kind==="sleep"&&s.date===date);
 if(old&&old.start===start&&old.end===end&&!old.cancelled&&linked)return original;
 if(old){old.start=start;old.end=end;old.cancelled=false;old.updatedAt=now.toISOString();if(!linked)old.sources.push(source);}
 else records.push({id:`sleep-session-${date}`,title:"실제 수면 기록",type:"sleep",start,end,intensity:"moderate",status:"done",sources:[source],cancelled:false,feeling:"same",updatedAt:now.toISOString()});
 return records;
}
