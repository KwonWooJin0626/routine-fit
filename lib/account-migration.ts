import { createHash } from "node:crypto";
import type { Pool,PoolClient } from "pg";

export const accountTables=["user_states","pet_companions","supplement_journals","recommendation_profiles","sleep_profiles","sleep_records","sleep_deliveries"] as const;
export const emailDigest=(email:string)=>createHash("sha256").update(email.trim().toLowerCase()).digest("hex");
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export class AccountMigrationConflict extends Error{constructor(){super("기존 기록과 현재 계정에 각각 데이터가 있어 자동으로 합치지 않았어요.");}}

/** Caller owns the transaction. Preserve payloads, IDs, timestamps and revisions byte-for-byte. */
export async function moveAccountOwner(tx:PoolClient,source:string,target:string){
  if(!uuid.test(target)||!source||source===target)throw new Error("Invalid account migration target");
  const rows=(await tx.query("select user_id from user_states where user_id=any($1::text[]) order by user_id for update",[[source,target]])).rows;
  if(rows.some(r=>r.user_id===target))throw new AccountMigrationConflict();
  if(!rows.some(r=>r.user_id===source))throw new Error("Source account missing");
  await tx.query("select user_id from sleep_profiles where user_id=$1 for update",[source]);
  await tx.query("insert into user_states(user_id,payload,revision,updated_at) select $2,payload,revision,updated_at from user_states where user_id=$1",[source,target]);
  // Copy the sleep parent before moving its children, then remove only the empty old parent.
  await tx.query("insert into sleep_profiles(user_id,settings,email,revision,updated_at) select $2,settings,email,revision,updated_at from sleep_profiles where user_id=$1",[source,target]);
  for(const table of ["pet_companions","supplement_journals","recommendation_profiles","sleep_records","sleep_deliveries"]){
    await tx.query(`update ${table} set user_id=$2 where user_id=$1`,[source,target]);
  }
  await tx.query("delete from sleep_profiles where user_id=$1",[source]);
  await tx.query("delete from user_states where user_id=$1",[source]);
  await tx.query("insert into account_identities(auth_user_id,data_owner_id,previous_owner_id,migrated_at) values($1::uuid,$1::text,$2,$3) on conflict(auth_user_id) do update set data_owner_id=excluded.data_owner_id,previous_owner_id=excluded.previous_owner_id,migrated_at=excluded.migrated_at",[target,source,new Date().toISOString()]);
}

/** A pre-verified import claim can be redeemed only by the verified Auth email. */
export async function resolveAccountOwner(pool:Pool,identity:{authUserId:string;email:string;verified:boolean}){
  const id=identity.authUserId;
  if(!uuid.test(id))throw new Error("Invalid authenticated identity");
  const existing=(await pool.query("select data_owner_id from account_identities where auth_user_id=$1",[id])).rows[0];
  if(existing)return existing.data_owner_id as string;
  if(!identity.verified||!identity.email)return id;
  const digest=emailDigest(identity.email);
  // Most logins have no import claim and need no write transaction.
  const pending=(await pool.query("select source_owner_id from account_recovery_claims where email_digest=$1 and claimed_by is null",[digest])).rows[0];
  if(!pending)return id;
  const tx=await pool.connect();
  try{
    await tx.query("begin");
    await tx.query("select pg_advisory_xact_lock(hashtextextended($1,0))",[id]);
    const link=(await tx.query("select data_owner_id from account_identities where auth_user_id=$1",[id])).rows[0];
    if(link){await tx.query("commit");return link.data_owner_id as string;}
    const claim=(await tx.query("select source_owner_id from account_recovery_claims where email_digest=$1 and claimed_by is null for update",[digest])).rows[0];
    if(!claim){await tx.query("commit");return id;}
    await moveAccountOwner(tx,claim.source_owner_id,id);
    await tx.query("update account_recovery_claims set claimed_by=$2,claimed_at=$3 where email_digest=$1",[digest,id,new Date().toISOString()]);
    await tx.query("commit");return id;
  }catch(e){await tx.query("rollback");if(e instanceof AccountMigrationConflict)return id;throw e;}finally{tx.release();}
}
