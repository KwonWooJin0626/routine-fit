import { companionView } from "./companion-view";
import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/db";
import { userStates,petCompanions,sleepRecords } from "@/db/schema";
import { stateSchema,type AppState } from "./model";
import { calculatePet,compactPet } from "./pet-engine";
import { commandAlreadyApplied,projectPetRecords } from "./pet-actions";
import { PetError,type PetDocument,type PetRequest,type PetResult } from "./pet-model";
import type { SleepRecord } from "./sleep";
import { reconcileSleepSession } from "./sleep-journal";
import { refreshMorningSleep } from "./morning-insights";
import { syncStoredRecommendations } from "./recommendation-repository";

import { applyJournalCommand,humanDocument } from "./activity-journal";
import { reconcilePetCare } from "./pet-care";

type DB=ReturnType<typeof getDb>;
export type PetTransaction=Parameters<Parameters<DB["transaction"]>[0]>[0];
export const readPetDocument=(payload:string):PetDocument=>JSON.parse(payload) as PetDocument;
async function lockedUser(tx:PetTransaction,userId:string){const [row]=await tx.select().from(userStates).where(eq(userStates.userId,userId)).for("update");if(!row)throw new PetError("기초 질문을 먼저 저장해주세요.",409);return row;}
export const petRepository={
  async get(userId:string,now=new Date()):Promise<PetResult>{
    return getDb().transaction(async tx=>{
      const [user]=await tx.select().from(userStates).where(eq(userStates.userId,userId)).for("update");
      if(!user)return {document:null,view:null,revision:0,appRevision:0};
      const [row]=await tx.select().from(petCompanions).where(eq(petCompanions.userId,userId));
      if(!row)return {document:null,view:null,revision:0,appRevision:user.revision};
      const old=readPetDocument(row.payload);let revision=row.revision;
      const app=stateSchema.parse(JSON.parse(user.payload));
      const document=reconcilePetCare(compactPet(old,now),app.activityJournal?.records??old.records,now);
      if(!app.activityJournal){app.activityJournal={records:old.records,receipts:old.receipts};user.revision++;await tx.update(userStates).set({payload:JSON.stringify(app),revision:user.revision,updatedAt:now.toISOString()}).where(eq(userStates.userId,userId));}
      if(JSON.stringify(document)!==JSON.stringify(old)){revision++;await tx.update(petCompanions).set({payload:JSON.stringify(document),revision,updatedAt:now.toISOString()}).where(eq(petCompanions.userId,userId));}
      return {document,view:companionView(document,app,now),revision,appRevision:user.revision};
    });
  },
  async mutate(userId:string,input:PetRequest,now=new Date()):Promise<PetResult&{app:AppState}>{
    return getDb().transaction(async tx=>{
      const user=await lockedUser(tx,userId),[row]=await tx.select().from(petCompanions).where(eq(petCompanions.userId,userId));
      const old=row?readPetDocument(row.payload):null,app=stateSchema.parse(JSON.parse(user.payload));
      if(commandAlreadyApplied(humanDocument(app,old),input))return {document:old,view:old?companionView(old,app,now):null,revision:row?.revision??0,appRevision:user.revision,app,duplicate:true};
      if((row?.revision??0)!==input.revision||user.revision!==input.appRevision)throw new PetError("다른 창에서 기록이 바뀌었어요. 최신 내용을 불러온 뒤 다시 확인해주세요.",409);
      const sleeps=(await tx.select().from(sleepRecords).where(eq(sleepRecords.userId,userId))) as SleepRecord[];
      const result=applyJournalCommand(old,app,input,now,sleeps),revision=(row?.revision??0)+1,appRevision=user.revision+1;
      if(!stateSchema.safeParse(result.app).success)throw new PetError("저장 가능한 활동 기록 범위를 확인해주세요. 기존 기록은 유지됐어요.");
      const values={userId,payload:JSON.stringify(result.document),revision,updatedAt:now.toISOString()};
      if(result.document)await tx.insert(petCompanions).values(values).onConflictDoUpdate({target:petCompanions.userId,set:values});
      await tx.update(userStates).set({payload:JSON.stringify(result.app),revision:appRevision,updatedAt:now.toISOString()}).where(eq(userStates.userId,userId));
      await syncStoredRecommendations(tx,userId,app,result.app,undefined,now);
      return {document:result.document,view:result.document?companionView(result.document,result.app,now):null,revision:result.document?revision:0,appRevision,app:result.app,reactionId:result.reactionId,coinChange:"coinChange" in result?result.coinChange:0};
    });
  },
};

// Called inside the sleep write transaction, after locking user_states first.
export async function syncPetSleep(tx:PetTransaction,userId:string,now=new Date(),sessionDate?:string,activate=false){
  const [user]=await tx.select().from(userStates).where(eq(userStates.userId,userId));if(!user)return;
  const [row]=await tx.select().from(petCompanions).where(eq(petCompanions.userId,userId));
  const game=row?readPetDocument(row.payload):null;let app=stateSchema.parse(JSON.parse(user.payload));const before=app,doc=humanDocument(app,game);
  const sleeps=await tx.select().from(sleepRecords).where(eq(sleepRecords.userId,userId));let records=doc.records;
  const dates=sessionDate?[sessionDate]:[...new Set(doc.records.flatMap(r=>r.sources.filter(s=>s.kind==="sleep").map(s=>s.date)))];
  for(const date of dates)records=reconcileSleepSession(records,sleeps as SleepRecord[],date,now,activate);
  if(JSON.stringify(records)===JSON.stringify(doc.records))return;
  app={...app,activityJournal:{records,receipts:doc.receipts}};
  for(const date of dates)app=refreshMorningSleep(app,game,date);
  if(!stateSchema.safeParse(app).success)throw new PetError("수면 기록의 저장 범위를 확인해주세요.");
  await tx.update(userStates).set({payload:JSON.stringify(app),revision:user.revision+1,updatedAt:now.toISOString()}).where(eq(userStates.userId,userId));
  await syncStoredRecommendations(tx,userId,before,app,undefined,now);
  if(game&&row){game.records=records.filter(r=>r.end>=game.seed.at);calculatePet(game,now);await tx.update(petCompanions).set({payload:JSON.stringify(game),revision:row.revision+1,updatedAt:now.toISOString()}).where(eq(petCompanions.userId,userId));}
}
