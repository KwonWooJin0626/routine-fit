// Administrative cutover only. Plan contains verified mappings; never infer ownership from input headers.
import { readFile,writeFile,mkdir } from "node:fs/promises";
import { parseEnv } from "node:util";
import { createHash } from "node:crypto";
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import pg from "pg";
import assert from "node:assert/strict";

await mkdir("outputs/auth-cutover",{recursive:true});
await build({entryPoints:["lib/account-migration.ts"],bundle:true,platform:"node",format:"esm",packages:"external",outfile:"outputs/auth-cutover/account-migration.mjs"});
const {accountTables,moveAccountOwner}=await import(pathToFileURL(process.cwd()+"/outputs/auth-cutover/account-migration.mjs").href);
const [mode,envFile,planFile]=process.argv.slice(2);
assert.ok(["stage","apply","verify"].includes(mode)&&envFile&&planFile,"Usage: transfer-account-owners.mjs stage|apply|verify ENV_FILE PLAN_FILE");
const plan=JSON.parse(await readFile(planFile,"utf8")),env=parseEnv(await readFile(envFile,"utf8"));
const url=new URL(env.DATABASE_URL);url.searchParams.set("sslmode","verify-full");
assert.equal(url.hostname,plan.databaseHost,"The plan belongs to a different database");
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
assert.equal(new Set(plan.mappings.map(r=>r.target)).size,plan.mappings.length);
for(const r of plan.mappings)assert.ok(uuid.test(r.target)&&r.source!==r.target&&r.verified===true);
for(const r of plan.pending??[])assert.match(r.emailDigest,/^[a-f0-9]{64}$/);
const pool=new pg.Pool({connectionString:url.href,max:1,connectionTimeoutMillis:15000}),tx=await pool.connect();
const snapshot=async(owner)=>{const out={};for(const t of accountTables)out[t]=(await tx.query(`select * from ${t} where user_id=$1 order by ${t==="sleep_records"||t==="sleep_deliveries"?"id":"user_id"}`,[owner])).rows;return out;};
const digest=data=>createHash("sha256").update(JSON.stringify(Object.fromEntries(Object.entries(data).map(([k,rows])=>[k,rows.map(({user_id,...rest})=>rest)])))).digest("hex");
try{
 await tx.query("begin");await tx.query("select pg_advisory_xact_lock(hashtextextended('account-owner-cutover',0))");
 if(mode==="stage"){
   for(const r of plan.mappings){
     const existing=(await tx.query("select * from account_identities where auth_user_id=$1",[r.target])).rows[0];
     if(existing){assert.equal(existing.previous_owner_id,r.source);continue;}
     assert.equal((await tx.query("select user_id from user_states where user_id=$1 for update",[r.source])).rowCount,1);
     assert.equal((await tx.query("select user_id from user_states where user_id=$1",[r.target])).rowCount,0,"Target already has records; manual reconciliation required");
     await tx.query("insert into account_identities(auth_user_id,data_owner_id,previous_owner_id) values($1,$2,$2)",[r.target,r.source]);
   }
   for(const r of plan.pending??[]){
     assert.equal((await tx.query("select user_id from user_states where user_id=$1",[r.source])).rowCount,1);
     const old=(await tx.query("select source_owner_id from account_recovery_claims where email_digest=$1",[r.emailDigest])).rows[0];
     if(old)assert.equal(old.source_owner_id,r.source);else await tx.query("insert into account_recovery_claims(email_digest,source_owner_id) values($1,$2)",[r.emailDigest,r.source]);
   }
 }else if(mode==="apply"){
   const backup={at:new Date().toISOString(),accounts:[]};
   for(const r of plan.mappings){
     const link=(await tx.query("select * from account_identities where auth_user_id=$1 for update",[r.target])).rows[0];assert.ok(link);
     if(link.data_owner_id===r.target){assert.equal(link.previous_owner_id,r.source);continue;}
     assert.equal(link.data_owner_id,r.source);
     await tx.query("select user_id from user_states where user_id=$1 for update",[r.source]);
     await tx.query("select user_id from sleep_profiles where user_id=$1 for update",[r.source]);
     const before=await snapshot(r.source);backup.accounts.push({...r,before,digest:digest(before)});
   }
   // Local backup is written before any account row is moved. No credentials are included.
   const backupPath="outputs/auth-cutover/backup-"+Date.now()+".json";await writeFile(backupPath,JSON.stringify(backup,null,2),{mode:0o600});
   for(const r of backup.accounts){await moveAccountOwner(tx,r.source,r.target);assert.equal(digest(await snapshot(r.target)),r.digest,"Account contents changed during transfer");assert.equal((await snapshot(r.source)).user_states.length,0);}
   await writeFile("outputs/auth-cutover/last-backup-path.txt",backupPath);
 }else{
   for(const r of plan.mappings){const link=(await tx.query("select * from account_identities where auth_user_id=$1",[r.target])).rows[0];assert.equal(link?.data_owner_id,r.target);assert.equal((await snapshot(r.source)).user_states.length,0);assert.equal((await snapshot(r.target)).user_states.length,1);}
 }
 await tx.query("commit");console.log(JSON.stringify({mode,verifiedAccounts:plan.mappings.length,preservedPending:(plan.pending??[]).length,status:"ok"}));
}catch(e){await tx.query("rollback");console.error("Account cutover rolled back: "+(e instanceof assert.AssertionError?e.message:e.code??e.name));process.exitCode=1;}finally{tx.release();await pool.end();}
