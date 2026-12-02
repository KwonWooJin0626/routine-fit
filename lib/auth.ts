import "server-only";
import { cache } from "react";
import { serverSupabaseAuth } from "./supabase-auth";
import { verifiedIdentity } from "./auth-identity";
import { resolveAccountOwner } from "./account-migration";
import { getDb } from "@/db";

export const getSessionUser = cache(async () => {
  const supabase = await serverSupabaseAuth();
  if (!supabase) return null;
  const { data: { user }, error } = await supabase.auth.getUser();
  const identity=verifiedIdentity(user,error);
  if(!identity)return null;
  return {
    userId:await resolveAccountOwner(getDb().$client,identity),
    email:identity.email,
    verified:identity.verified,
    name:identity.name,
  };
});

export async function getCurrentUser() {
  const user = await getSessionUser();
  if (!user) return null;
  return { name: user.name, email: user.email };
}
