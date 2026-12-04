import type { PetDocument } from "./pet-model";

export const BATH_INTERVAL_MS=24*60*60*1000;
export type DirtLevel=0|1|2;
export type PetHygiene={lastBathedAt:string|null;dirty:boolean;dirtLevel:DirtLevel;canBathe:boolean;nextBathAt:string|null};
export function petHygiene(doc:Pick<PetDocument,"adoptedAt"|"lastBathedAt"|"care">,now=new Date()):PetHygiene{
 const at=now.getTime(),adopted=Math.min(Date.parse(doc.adoptedAt),Date.parse(doc.care?.startedAt??doc.adoptedAt)),last=Date.parse(doc.lastBathedAt??"");
 const validLast=Number.isFinite(last)&&last>=adopted&&last<=at;
 const since=validLast?last:Number.isFinite(adopted)?adopted:at;
 const age=Math.max(0,at-since),dirtLevel:DirtLevel=age>=2*BATH_INTERVAL_MS?2:age>=BATH_INTERVAL_MS?1:0;
 return {lastBathedAt:validLast?new Date(last).toISOString():null,dirty:dirtLevel>0,dirtLevel,
  canBathe:!validLast||age>=BATH_INTERVAL_MS,nextBathAt:validLast?new Date(last+BATH_INTERVAL_MS).toISOString():null};
}
