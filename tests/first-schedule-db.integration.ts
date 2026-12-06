import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";
import {parseEnv} from "node:util";
import {eq,and} from "drizzle-orm";
import {getDb} from "../db";
import {userStates} from "../db/schema";
import {createStateHandlers,type StateRepository} from "../lib/state-api";
import {defaultAnswers,defaultSchedule,stateSchema,type AppState} from "../lib/model";
import {firstSchedulePlanner,newFirstScheduleDraft,firstScheduleBlock,registerFirstSchedule} from "../lib/first-schedule";
const production=parseEnv(await readFile('.env.production.local','utf8'));
assert.ok(process.env.DATABASE_URL&&process.env.DATABASE_URL!==production.DATABASE_URL,"Separate development database required");
const db=getDb(),owner='qa_first_schedule_'+randomUUID(),other=owner+'_other',origin='https://routine.test';let identity:string|null=owner;
const repository:StateRepository={
 async get(userId){const [row]=await db.select().from(userStates).where(eq(userStates.userId,userId));return row??null;},
 async save(userId,payload,revision){
  if(revision===0){const [row]=await db.insert(userStates).values({userId,payload,revision:1,updatedAt:new Date().toISOString()}).onConflictDoNothing().returning();return row?.revision??null;}
  const [row]=await db.update(userStates).set({payload,revision:revision+1,updatedAt:new Date().toISOString()}).where(and(eq(userStates.userId,userId),eq(userStates.revision,revision))).returning();return row?.revision??null;
 },async remove(userId){await db.delete(userStates).where(eq(userStates.userId,userId));},
};
const api=createStateHandlers(async()=>identity,repository),send=(state:AppState,revision:number,requestOrigin=origin)=>new Request(origin+'/api/state',{method:'PUT',headers:{origin:requestOrigin},body:JSON.stringify({state,revision})});
try{
 const app:AppState={version:1,consentVersion:'2026-10-growth-v1',consentAt:new Date().toISOString(),answers:{...defaultAnswers,name:'첫 일정 검증'},schedule:defaultSchedule,inbody:[],days:[],planner:firstSchedulePlanner()};
 assert.equal((await api.PUT(send(app,0))).status,200);
 const block=firstScheduleBlock({...newFirstScheduleDraft('2026-12-06'),title:'검증용 첫 수업',start:'09:00',end:'10:00'},'first');
 const saved={...app,planner:registerFirstSchedule(app.planner,{...app.planner!,blocks:[block]})};
 assert.equal((await api.PUT(send(saved,1))).status,200);assert.equal((await api.PUT(send(saved,1))).status,409);
 const loaded=await (await api.GET()).json();assert.equal(loaded.state.planner.gettingStarted.status,'registered');assert.equal(loaded.state.planner.blocks[0].mentalSource,'unknown');
 assert.equal(loaded.state.activityJournal,undefined);assert.deepEqual(loaded.state.days,[]);
 identity=other;assert.equal((await (await api.GET()).json()).state,null);assert.equal((await api.PUT(send(saved,2))).status,409);
 identity=owner;assert.equal((await api.PUT(send(saved,2,'https://evil.test'))).status,403);
 const removed={...saved,planner:registerFirstSchedule(saved.planner,{...app.planner!,blocks:[]})};assert.equal((await api.PUT(send(removed,2))).status,200);
 const [row]=await db.select().from(userStates).where(eq(userStates.userId,owner));assert.equal(stateSchema.parse(JSON.parse(row.payload)).planner?.gettingStarted?.status,'registered');
 identity=null;assert.equal((await api.PUT(send(app,0))).status,401);
 console.log('PASS real dev DB + authenticated state handler: first plan and milestone round-trip, unknown burden, no actual facts/rewards, deletion keeps history, stale revision/owner/origin/auth protection.');
}finally{for(const userId of [owner,other])await db.delete(userStates).where(eq(userStates.userId,userId));await db.$client.end();}
