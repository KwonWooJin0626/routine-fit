import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";
import pg from "pg";
import { accountTables,emailDigest,moveAccountOwner,resolveAccountOwner } from "../lib/account-migration";

const env=parseEnv(await readFile(".env.production.local","utf8"));
assert.ok(process.env.DATABASE_URL&&new URL(process.env.DATABASE_URL).hostname!==new URL(env.DATABASE_URL!).hostname,"Separate development DB required");
const url=new URL(process.env.DATABASE_URL!);url.searchParams.set("sslmode","verify-full");
const pool=new pg.Pool({connectionString:url.href,max:3}),sources:string[]=[],targets:string[]=[],emails:string[]=[];
const at=new Date().toISOString(),payload=JSON.stringify({fixture:true,unchanged:"원본"});
async function fixture(){const source="import_fixture_"+randomUUID(),target=randomUUID();sources.push(source);targets.push(target);
 await pool.query("insert into user_states values($1,$2,7,$3)",[source,payload,at]);
 for(const table of ["pet_companions","supplement_journals","recommendation_profiles"])await pool.query(`insert into ${table}(user_id,payload,revision,updated_at) values($1,$2,4,$3)`,[source,payload,at]);
 await pool.query("insert into sleep_profiles(user_id,settings,email,revision,updated_at) values($1,$2,'fixture@example.test',3,$3)",[source,payload,at]);
 await pool.query("insert into sleep_records(id,user_id,session_date,kind,planned_at,checked_at,actual_at,method,updated_at) values($1,$2,'2026-12-02','bed',$3,$3,$3,'web',$3)",[randomUUID(),source,at]);
 await pool.query("insert into sleep_deliveries(id,user_id,revision,session_date,kind,planned_at,status,attempted_at) values($1,$2,3,'2026-12-02','bed',$3,'sent',$3)",[randomUUID(),source,at]);
 return {source,target};
}
try{
 const {source,target}=await fixture(),tx=await pool.connect();
 try{await tx.query("begin");await moveAccountOwner(tx,source,target);await tx.query("rollback");}catch(e){await tx.query("rollback");throw e;}finally{tx.release();}
 assert.equal((await pool.query("select * from user_states where user_id=$1",[source])).rows[0].payload,payload);
 assert.equal((await pool.query("select * from user_states where user_id=$1",[target])).rowCount,0);
 const migrated=await pool.connect();try{await migrated.query("begin");await moveAccountOwner(migrated,source,target);await migrated.query("commit");}catch(e){await migrated.query("rollback");throw e;}finally{migrated.release();}
 for(const table of accountTables){assert.equal((await pool.query(`select * from ${table} where user_id=$1`,[source])).rowCount,0);assert.equal((await pool.query(`select * from ${table} where user_id=$1`,[target])).rowCount,1);}
 const parent=(await pool.query("select * from user_states where user_id=$1",[target])).rows[0];assert.equal(parent.payload,payload);assert.equal(parent.revision,7);assert.equal(parent.updated_at,at);
 await assert.rejects(pool.query("insert into user_states values($1,$2,1,$3)",[source,payload,at]),/retired/);
 const pending=await fixture(),email="verified-"+randomUUID()+"@example.test",digest=emailDigest(email);emails.push(digest);
 await pool.query("insert into account_recovery_claims(email_digest,source_owner_id) values($1,$2)",[digest,pending.source]);
 assert.equal(await resolveAccountOwner(pool,{authUserId:pending.target,email,verified:false}),pending.target);
 assert.equal((await pool.query("select * from user_states where user_id=$1",[pending.source])).rowCount,1);
 const identity={authUserId:pending.target,email:email.toUpperCase(),verified:true};
 assert.deepEqual(await Promise.all([resolveAccountOwner(pool,identity),resolveAccountOwner(pool,identity)]),[pending.target,pending.target]);
 assert.equal((await pool.query("select claimed_by from account_recovery_claims where email_digest=$1",[digest])).rows[0].claimed_by,pending.target);
 const collision=await fixture(),collisionEmail=randomUUID()+"@example.test",collisionDigest=emailDigest(collisionEmail);emails.push(collisionDigest);
 await pool.query("insert into user_states values($1,$2,1,$3)",[collision.target,"existing",at]);await pool.query("insert into account_recovery_claims(email_digest,source_owner_id) values($1,$2)",[collisionDigest,collision.source]);
 assert.equal(await resolveAccountOwner(pool,{authUserId:collision.target,email:collisionEmail,verified:true}),collision.target);
 assert.equal((await pool.query("select payload from user_states where user_id=$1",[collision.target])).rows[0].payload,"existing");
 assert.equal((await pool.query("select payload from user_states where user_id=$1",[collision.source])).rows[0].payload,payload);
 assert.equal((await pool.query("select claimed_by from account_recovery_claims where email_digest=$1",[collisionDigest])).rows[0].claimed_by,null);
 const grants=await pool.query("select * from information_schema.role_table_grants where table_name in ('account_identities','account_recovery_claims') and grantee='PUBLIC'");assert.equal(grants.rowCount,0);
 console.log("PASS account cutover DB: all seven tables preserved, rollback, revision/payload preservation, retired owner blocked, verified-email-only recovery, concurrent login, collision keeps both datasets, private ledgers.");
}finally{
 await pool.query("delete from account_recovery_claims where email_digest=any($1::text[])",[emails]);
 await pool.query("delete from user_states where user_id=any($1::text[])",[[...sources,...targets]]);
 await pool.query("delete from account_identities where auth_user_id=any($1::uuid[])",[targets]);await pool.end();
}
