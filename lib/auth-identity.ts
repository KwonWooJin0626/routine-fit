import { z } from "zod";

const authId=z.string().uuid();
type AuthUser={id:string;email?:string;email_confirmed_at?:string;is_anonymous?:boolean;user_metadata?:Record<string,unknown>};
/** Only an Auth-server-verified user enters here. Display metadata never grants access. */
export function verifiedIdentity(user:AuthUser|null,error:unknown){
  if(error||!user||user.is_anonymous||!authId.safeParse(user.id).success)return null;
  const email=user.email??"";
  const name=[user.user_metadata?.full_name,user.user_metadata?.name].find((v):v is string=>typeof v==="string"&&!!v.trim());
  return {authUserId:user.id.toLowerCase(),email,verified:Boolean(email&&user.email_confirmed_at),name:name?.trim().slice(0,100)||email||"사용자"};
}
