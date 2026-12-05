import { localDate } from "./model";
import { executionSegments } from "./pet-execution";
import { petHygiene } from "./pet-hygiene";
import { PetError,type PetDocument,type PetExecution,type PetCommand } from "./pet-model";

export const PET_ITEMS={bone:{name:"바삭 뼈다귀 쿠키",price:5,affinity:3,fullness:10},meat:{name:"말랑 고기 큐브",price:8,affinity:5,fullness:20},star:{name:"반짝 별 쿠키",price:12,affinity:8,fullness:30},soap:{name:"보송 비누",price:10,affinity:0,fullness:0}} as const;
export type PetItemId=keyof typeof PET_ITEMS;
export type SnackId=Exclude<PetItemId,"soap">;
export type CareKind="feed"|"brush"|"bath";
export type CareSession={id:string;kind:CareKind;item?:SnackId;startedAt:string;expiresAt:string};
export type CareEvent={id:string;requestKey:string;kind:"buy"|CareKind;item?:PetItemId;at:string;coins:number;affinity:number};
export type PetCareState={version:1;startedAt:string;inventory:Record<PetItemId,number>;spentCoins:number;affinity:number;earnedByDay:Record<string,number>;minutesByDay:Record<string,number>;events:CareEvent[];pending:CareSession|null};
export function newPetCare(now:Date):PetCareState{return {version:1,startedAt:now.toISOString(),inventory:{bone:1,meat:1,star:1,soap:1},spentCoins:0,affinity:0,earnedByDay:{},minutesByDay:{},events:[],pending:null};}
export const earnedCoins=(care:PetCareState)=>Object.values(care.earnedByDay).reduce((a,b)=>a+b,0);
export const careBalance=(care:PetCareState)=>Math.max(0,20+earnedCoins(care)-care.spentCoins);
const DAY=86400000;
/** Canonical facts settle their dates again; older totals without source records survive compaction. */
export function reconcilePetCare(doc:PetDocument,records:PetExecution[],now:Date):PetDocument{
 const care=doc.care??newPetCare(now),since=Date.parse(care.startedAt),at=now.getTime(),cutoff=localDate(new Date(at-90*DAY));
 const intervals=new Map<string,{start:number;end:number}[]>(),completed=new Set<string>(),knownDays=new Set<string>();
 for(const r of new Map(records.map(r=>[r.id,r])).values()){
  const end=Date.parse(r.end);if(end<since||end>at)continue;
  const day=localDate(new Date(end));knownDays.add(day);if(!r.cancelled)completed.add(day);
  if(r.type==="meal"||r.type==="sleep")continue;
  for(const segment of executionSegments(r)){
   let cursor=Math.max(since,segment.start);
   while(cursor<segment.end){const date=localDate(new Date(cursor)),midnight=Date.parse(date+"T00:00:00+09:00")+DAY,until=Math.min(segment.end,midnight);
    knownDays.add(date);if(!r.cancelled){const list=intervals.get(date)??[];list.push({start:cursor,end:until});intervals.set(date,list);}cursor=until;
   }
  }
 }
 const earnedByDay=Object.fromEntries(Object.entries(care.earnedByDay).filter(([d])=>d<cutoff&&!knownDays.has(d))),minutesByDay=Object.fromEntries(Object.entries(care.minutesByDay).filter(([d])=>d<cutoff&&!knownDays.has(d)));
 for(const day of [...new Set([...completed,...intervals.keys()])].sort()){
  let total=0,end=0;for(const r of (intervals.get(day)??[]).sort((a,b)=>a.start-b.start)){if(r.end>end){total+=r.end-Math.max(end,r.start);end=r.end;}}
  const minutes=total/60000;minutesByDay[day]=minutes;earnedByDay[day]=Math.min(30,(completed.has(day)?3:0)+Math.floor((minutes+1e-8)/30));
 }
 const pending=care.pending&&Date.parse(care.pending.expiresAt)>at?care.pending:null;
 return {...doc,care:{...care,earnedByDay,minutesByDay,pending}};
}
export function petCareView(doc:PetDocument,now=new Date()){
 const care=doc.care??newPetCare(now),today=localDate(now),events=care.events.filter(e=>localDate(new Date(e.at))===today),todayEarned=care.earnedByDay[today]??0,todayMinutes=care.minutesByDay[today]??0;
 const level=care.affinity>=150?3:care.affinity>=50?2:1;
 return {balance:careBalance(care),earnedCoins:earnedCoins(care),spentCoins:care.spentCoins,adjustmentDebt:Math.max(0,care.spentCoins-20-earnedCoins(care)),todayEarned,todayMinutes,nextCoinMinutes:todayEarned>=30?0:Math.max(1,Math.ceil(30-todayMinutes%30)),
  inventory:care.inventory,affinity:care.affinity,level,title:level===3?"찰떡단짝":level===2?"꼬리 살랑 친구":"반가운 친구",nextGoal:level===3?null:level===2?150:50,
  feedsLeft:Math.max(0,3-events.filter(e=>e.kind==="feed").length),brushAvailable:!events.some(e=>e.kind==="brush"),bathAvailable:petHygiene(doc,now).canBathe,
  pending:care.pending&&Date.parse(care.pending.expiresAt)>now.getTime()?care.pending:null,history:care.events.slice(-10).reverse(),startedAt:care.startedAt};
}
function available(doc:PetDocument,kind:CareKind,item:SnackId|undefined,now:Date){
 const care=doc.care!,view=petCareView(doc,now);
 if(kind==="feed"){
  if(!item||!(item in PET_ITEMS)||item===("soap" as string))throw new PetError("먹일 간식을 선택해주세요.");
  if(!view.feedsLeft)throw new PetError("오늘 간식은 3번 모두 줬어요. 내일 다시 만나요.",409);
  if(care.inventory[item]<1)throw new PetError("간식이 없어요. 먼저 구매해주세요.",409);
 }else{
  if(item)throw new PetError("돌봄 도구를 다시 확인해주세요.");
  if(kind==="brush"&&!view.brushAvailable)throw new PetError("오늘 빗질은 완료했어요.",409);
  if(kind==="bath"){
   if(!view.bathAvailable)throw new PetError("목욕은 24시간 뒤에 다시 할 수 있어요.",409);
   if(care.inventory.soap<1)throw new PetError("비누가 없어요. 먼저 구매해주세요.",409);
  }
 }
}
function complete(doc:PetDocument,session:CareSession,key:string,now:Date){
 const care=doc.care!;available(doc,session.kind,session.item,now);
 const affinity=session.kind==="feed"?PET_ITEMS[session.item!].affinity:session.kind==="brush"?3:6;
 const item=session.kind==="feed"?session.item:session.kind==="bath"?"soap":undefined;
 if(item)care.inventory[item]--;
 care.affinity+=affinity;care.events.push({id:session.id,requestKey:key,kind:session.kind,item,at:now.toISOString(),coins:0,affinity});care.pending=null;
 if(session.kind==="bath")doc.lastBathedAt=now.toISOString();
}
export function applyCareCommand(doc:PetDocument,cmd:PetCommand,key:string,now:Date){
 const care=doc.care??=newPetCare(now);
 const old=care.events.find(e=>e.requestKey===key);if(old){if(cmd.action==="buy"&&old.kind==="buy"&&old.item===cmd.item||cmd.action==="bathe"&&old.kind==="bath"||cmd.action==="care_complete"&&old.id===cmd.id)return;throw new PetError("이미 사용한 요청 ID예요.",409);}
 if(care.pending&&Date.parse(care.pending.expiresAt)<=now.getTime())care.pending=null;
 if(cmd.action==="buy"){
  if(care.pending)throw new PetError("진행 중인 돌봄을 먼저 마쳐주세요.",409);
  const price=PET_ITEMS[cmd.item].price;if(careBalance(care)<price)throw new PetError("코인이 부족해요. 실제 실천을 확인하면 코인을 모을 수 있어요.",409);
  care.spentCoins+=price;care.inventory[cmd.item]++;care.events.push({id:key,requestKey:key,kind:"buy",item:cmd.item,at:now.toISOString(),coins:price,affinity:0});
 }
 if(cmd.action==="care_start"){
  const used=care.events.find(e=>e.id===cmd.id);if(used)throw new PetError("이미 완료한 돌봄이에요.",409);
  if(care.pending){if(care.pending.id===cmd.id&&care.pending.kind===cmd.kind&&care.pending.item===cmd.item)return;throw new PetError("진행 중인 돌봄을 이어 하거나 취소해주세요.",409);}
  available(doc,cmd.kind,cmd.item,now);care.pending={id:cmd.id,kind:cmd.kind,item:cmd.item,startedAt:now.toISOString(),expiresAt:new Date(now.getTime()+120000).toISOString()};
 }
 if(cmd.action==="care_cancel"){if(care.pending&&care.pending.id!==cmd.id)throw new PetError("진행 중인 돌봄을 다시 확인해주세요.",409);care.pending=null;}
 if(cmd.action==="care_complete"){
  if(care.events.some(e=>e.id===cmd.id&&e.kind!=="buy"))return;
  if(!care.pending||care.pending.id!==cmd.id)throw new PetError("돌봄 시간이 만료됐어요. 아이템은 사용되지 않았어요.",409);
  complete(doc,care.pending,key,now);
 }
 if(cmd.action==="bathe"){
  if(care.pending&&care.pending.kind!=="bath")throw new PetError("다른 돌봄을 먼저 마쳐주세요.",409);
  complete(doc,care.pending??{id:key,kind:"bath",startedAt:now.toISOString(),expiresAt:now.toISOString()},key,now);
 }
}
