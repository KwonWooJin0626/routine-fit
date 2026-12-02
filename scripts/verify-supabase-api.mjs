// Read-only HTTP auth checks. Optional cookies must belong to separate disposable test accounts.
import assert from "node:assert/strict";
const origin=process.env.AUTH_TEST_ORIGIN??"http://127.0.0.1:5173";
const url=new URL(origin);assert.ok(url.protocol==="https:"||url.hostname==="127.0.0.1"||url.hostname==="localhost");
const paths=["/api/state","/api/pet","/api/supplements","/api/sleep","/api/recommendations","/api/recommendations/training","/api/media?kind=book&key=reading","/api/supplement-label?name=vitamin"];
const request=(path,headers={},method="GET",body)=>fetch(origin+path,{method,headers,...(body?{body:JSON.stringify(body)}:{}),redirect:"manual",signal:AbortSignal.timeout(30000)});
for(const path of paths){
 assert.equal((await request(path)).status,401,path+" requires authentication");
 assert.equal((await request(path,{Authorization:"Bearer forged-token","x-user-id":"victim","oai-authenticated-user-id":"victim"})).status,401,path+" rejects caller identity");
}
const cookies=[process.env.SUPABASE_TEST_COOKIE_A,process.env.SUPABASE_TEST_COOKIE_B];
if(cookies.every(Boolean)){
 for(const cookie of cookies){
   for(const path of paths.slice(0,6))assert.equal((await request(path,{Cookie:cookie})).status,200,path+" accepts a verified session");
   assert.equal((await request("/api/state",{Cookie:cookie,Origin:"https://other.example","Content-Type":"application/json"},"PUT",{})).status,403);
   assert.equal((await request("/api/state",{Cookie:cookie,Origin:origin,"Content-Type":"application/json"},"PUT",{userId:"victim",revision:0,state:{}})).status,400);
 }
 console.log("PASS two supplied Supabase sessions: protected reads, cross-origin rejection, forged owner rejection. Read-only; no test users created.");
}else console.log("Authenticated-cookie checks skipped: supply SUPABASE_TEST_COOKIE_A and B for two disposable accounts. No sign-in was simulated.");
console.log("PASS protected API routes: unauthenticated and forged-identity requests rejected.");
