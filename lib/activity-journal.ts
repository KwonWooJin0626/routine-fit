import type { AppState } from "./model";
import { type PetDocument,type PetRequest } from "./pet-model";
import { newPetDocument } from "./pet-engine";
import { applyPetCommand } from "./pet-actions";
import { earnedCoins,reconcilePetCare } from "./pet-care";
import type { SleepRecord } from "./sleep";
import { syncTodoRecordTitles } from "./todo-title-sync";

/** Fills in what a save may leave out: records for a light client, growth goals for a tab opened before they existed. */
export function withStoredFacts(before:AppState,after:AppState,keepJournal=false):AppState{
 const {activityJournal,...rest}=after,journal=keepJournal?before.activityJournal:activityJournal;
 return {...rest,...(journal?{activityJournal:keepJournal?{...journal,records:syncTodoRecordTitles(before,after,journal.records)}:journal}:{}),...(!after.timeGrowth&&before.timeGrowth?{timeGrowth:before.timeGrowth}:{})};
}
export function protectsActivityJournal(before:AppState,after:AppState){
 const expected=before.activityJournal?{...before.activityJournal,records:syncTodoRecordTitles(before,after,before.activityJournal.records)}:undefined;
 return JSON.stringify(expected)===JSON.stringify(after.activityJournal);
}

export { activityJournalSchema,type ActivityJournal,type ActivityExecution } from "./activity-journal-model";
import { activityJournalSchema,type ActivityJournal } from "./activity-journal-model";
export function humanDocument(app:AppState|null,legacy?:PetDocument|null):PetDocument{
  const doc=newPetDocument("나의 활동","activity-journal",new Date(Date.now()-90*86400000));
  // Canonical entries win over legacy copies, including cancellations.
  doc.records=[...new Map([...(legacy?.records??[]),...(app?.activityJournal?.records??[])].map(r=>[r.id,r])).values()];
  doc.receipts=app?.activityJournal?.receipts??legacy?.receipts??[];
  return doc;
}
export const isActivityCommand=(request:PetRequest)=>["record","edit","cancel","feeling"].includes(request.command.action);
export function applyJournalCommand(old:PetDocument|null,app:AppState,input:PetRequest,now=new Date(),sleep:SleepRecord[]=[]){
  if(old)old=reconcilePetCare(old,app.activityJournal?.records??old.records,now);
  const beforeCoins=old?.care?earnedCoins(old.care):0;
  const human=humanDocument(app,old);
  if(isActivityCommand(input)){
    // The game compactor must not drop human records. An early seed keeps all existing facts;
    // the command validator still enforces a 90-day correction window below.
    const cutoff=new Date(now.getTime()-90*86400000).toISOString();
    human.seed.at=cutoff;human.seed.lastEvidenceAt=cutoff;
    const preserved=human.records.filter(r=>r.end<=cutoff);
    const result=applyPetCommand(human,app,input,now,sleep);
    const records=[...new Map([...preserved,...result.document.records].map(r=>[r.id,r])).values()];
    const journal:ActivityJournal={records,receipts:result.document.receipts};
    activityJournalSchema.parse(journal);
    const document=old?reconcilePetCare({...old,records:records.filter(r=>r.end>=old.seed.at),receipts:result.document.receipts},records,now):null;
    return {document,app:{...result.app,activityJournal:journal},reactionId:document?result.reactionId:undefined,coinChange:document?.care?earnedCoins(document.care)-beforeCoins:0};
  }
  const result=applyPetCommand(old,app,input,now,sleep);
  // Adoption/reset changes the game only. Pre-adoption human records earn no retroactive XP.
  const receipts=[...new Map([...human.receipts,...result.document.receipts].map(r=>[r.key,r])).values()].slice(-100);
  return {...result,document:{...result.document,receipts},app:{...result.app,activityJournal:{records:human.records,receipts}}};
}
