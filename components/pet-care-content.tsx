"use client";
import { useEffect,useId,useRef,useState } from "react";
import { PET_ITEMS,petCareView,type CareKind,type CareSession,type PetItemId,type SnackId } from "@/lib/pet-care";
import type { PetCommand,PetResult } from "@/lib/pet-model";
import type { DirtLevel } from "@/lib/pet-hygiene";
import { petTime } from "@/lib/pet-guidance";
import { PET_ART_PATH,PetAnimator } from "./pet-animator";
import { PET_SPIN_SOURCE,PetSpinAnimation } from "./pet-spin-animation";
import { PET_BRUSH_SOURCE,PetBrushAnimation } from "./pet-brush-animation";
import { PET_BATH_SOURCE,PetBathAnimation } from "./pet-bath-animation";

type Phase="feed"|"brush-input"|"brush"|"bath"|null;
async function preload(kind:CareKind){const paths=[`${PET_ART_PATH}/poster-idle.webp`,`${PET_ART_PATH}/poster-tired.webp`,kind==="feed"?PET_SPIN_SOURCE:kind==="brush"?PET_BRUSH_SOURCE:PET_BATH_SOURCE];if(kind==="feed")paths.push(`${PET_ART_PATH}/happy.webp`);try{await Promise.all(paths.map(src=>{const i=new Image();i.src=src;return i.decode();}));}catch{throw Error("강아지 반응을 불러오지 못했어요. 잠시 뒤 다시 시도해주세요.");}}
export function usePetCareActions(pet:PetResult|null,busy:boolean,onCommand:(c:PetCommand)=>Promise<void>){
 const [session,setSession]=useState<CareSession|null>(null),[phase,setPhase]=useState<Phase>(null),[working,setWorking]=useState(false),[ready,setReady]=useState(false),[message,setMessage]=useState("");
 const active=useRef(true),lock=useRef(false);useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
 useEffect(()=>{setSession(null);setPhase(null);setReady(false);setMessage("");},[pet?.document?.lifecycleId]);
 async function run(fn:()=>Promise<void>){if(lock.current||busy)return;lock.current=true;setWorking(true);try{await fn();}catch(e){if(active.current)setMessage((e as Error).message);}finally{lock.current=false;if(active.current)setWorking(false);}}
 async function start(kind:CareKind,item?:SnackId){await run(async()=>{
  await preload(kind);if(!active.current)return;const now=new Date(),next:CareSession={id:crypto.randomUUID(),kind,item,startedAt:now.toISOString(),expiresAt:new Date(now.getTime()+120000).toISOString()};
  await onCommand({action:"care_start",id:next.id,kind,item});if(!active.current)return;
  setSession(next);setReady(false);setPhase(kind==="brush"?"brush-input":kind);setMessage(kind==="feed"?`${PET_ITEMS[item!].name} 냠냠!`:kind==="brush"?"강아지를 좌우로 3번 쓸어주세요.":"목욕하고 푸르르르, 물기를 털어요.");
 });}
 async function resume(pending:CareSession){await run(async()=>{await preload(pending.kind);if(!active.current)return;setSession(pending);setReady(false);setPhase(pending.kind==="brush"?"brush-input":pending.kind);setMessage("이어서 돌보고 있어요.");});}
 async function complete(){if(!session)return;if(lock.current||busy){setReady(true);setPhase(null);setMessage("다른 저장이 끝나면 돌봄 완료 저장을 눌러주세요.");return;}await run(async()=>{
  setReady(true);setMessage("돌봄 완료를 저장하고 있어요.");
  try{await onCommand({action:"care_complete",id:session.id});if(!active.current)return;const affinity=session.kind==="feed"?PET_ITEMS[session.item!].affinity:session.kind==="brush"?3:6;setSession(null);setReady(false);setMessage(`돌봄 완료! 친밀도 +${affinity}${session.kind==="feed"?` · 강아지 포만감 +${PET_ITEMS[session.item!].fullness}`:""}${session.kind==="bath"?" · 보송보송해졌어요.":""}`);}
  catch(e){if(active.current){if(Date.now()>=Date.parse(session.expiresAt)){setSession(null);setReady(false);}setMessage((e as Error).message+" 아이템이 중복 사용되지 않도록 저장만 다시 시도할 수 있어요.");}}
  finally{if(active.current)setPhase(null);}
 });}
 async function cancel(id:string,failed=false){await run(async()=>{await onCommand({action:"care_cancel",id});if(active.current){setSession(null);setPhase(null);setReady(false);setMessage(failed?"반응 이미지를 불러오지 못했어요. 아이템은 사용되지 않았어요.":"돌봄을 취소했어요. 아이템은 그대로예요.");}});}
 async function buy(item:PetItemId){await run(async()=>{await onCommand({action:"buy",item});if(active.current)setMessage(`${PET_ITEMS[item].name} 1개를 구매했어요.`);});}
 return {session,phase,working:working||busy,ready,message,start,resume,complete,cancel,buy,brushReady:()=>setPhase("brush"),imageError:()=>{if(session)void cancel(session.id,true);}};
}
type Controller=ReturnType<typeof usePetCareActions>;
export function PetItemIcon({item}:{item:PetItemId}){
 const id=useId().replace(/:/g,"");return <svg viewBox="0 0 64 64" aria-hidden="true" className={`pet-item-icon ${item}`}><defs><linearGradient id={id} x2="0" y2="1"><stop stopColor={item==="meat"?"#d5996b":item==="star"?"#ffe99c":item==="soap"?"#e9f9fc":"#fffaf0"}/><stop offset="1" stopColor={item==="meat"?"#915737":item==="star"?"#efb743":item==="soap"?"#9fd1d9":"#e7cfa7"}/></linearGradient></defs>{item==="bone"?<path d="M18 12c-6-5-14 2-9 9-7 2-6 13 2 14l20 16c1 8 12 10 15 3 7 5 15-3 10-9 7-3 5-13-3-14L31 16c-1-8-11-10-13-4Z" fill={`url(#${id})`} stroke="#d6bc93" strokeWidth="2"/>:item==="meat"?<g fill={`url(#${id})`} stroke="#9d6544" strokeWidth="1.5"><rect x="10" y="24" width="25" height="26" rx="7" transform="rotate(-10 22 37)"/><rect x="29" y="12" width="25" height="26" rx="7" transform="rotate(12 42 25)"/><path d="m15 31 10-3m10-8 12 2" stroke="#f0c09b" strokeWidth="3"/></g>:item==="star"?<g><path d="m32 6 8 17 18 3-13 13 3 19-16-9-17 9 4-19L5 26l19-3Z" fill={`url(#${id})`} stroke="#d9a84b" strokeWidth="2"/><circle cx="27" cy="30" r="2" fill="#f8d775"/><circle cx="39" cy="37" r="2.5" fill="#f8d775"/></g>:<g><rect x="10" y="24" width="44" height="29" rx="11" fill={`url(#${id})`} stroke="#9cc9d0" strokeWidth="2"/><ellipse cx="30" cy="33" rx="12" ry="3" fill="#fff" opacity=".6"/><g fill="#ecfafc" stroke="#b6dbe0"><circle cx="18" cy="17" r="6"/><circle cx="32" cy="10" r="4"/><circle cx="45" cy="17" r="5"/></g></g>}</svg>;
}
function FeedAnimation({item,...props}:{item:SnackId;name:string;baseState:"idle"|"tired";dirtLevel:DirtLevel;reducedMotion:boolean;onDone:()=>void;onError:()=>void}){
 const [eat,setEat]=useState(true);useEffect(()=>{const reduced=props.reducedMotion||matchMedia("(prefers-reduced-motion: reduce)").matches;const t=setTimeout(()=>setEat(false),reduced?350:900);return()=>clearTimeout(t);},[props.reducedMotion]);
 if(!eat)return <PetSpinAnimation {...props}/>;
 return <div className="pet-stage pet-feed-stage"><div><PetAnimator name={props.name} baseState={props.baseState} dirtLevel={props.dirtLevel} reducedMotion/></div><div className={`pet-snack-bite ${props.baseState}`}><PetItemIcon item={item}/></div><span className="pet-snack-yum">냠냠!</span></div>;
}
function GroomingInput({name,baseState,dirtLevel,onDone}:{name:string;baseState:"idle"|"tired";dirtLevel:DirtLevel;onDone:()=>void}){
 const [strokes,setStrokes]=useState(0),track=useRef({down:false,x:0,direction:0}),finished=useRef(false);
 const stroke=()=>setStrokes(n=>Math.min(3,n+1));useEffect(()=>{if(strokes===3&&!finished.current){finished.current=true;onDone();}},[strokes,onDone]);
 return <div className="pet-stage pet-groom-stage"><div><PetAnimator name={name} baseState={baseState} dirtLevel={dirtLevel} reducedMotion/></div><div className="pet-brush-hit" onPointerDown={e=>{track.current={down:true,x:e.clientX,direction:0};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{const t=track.current;if(!t.down)return;const delta=e.clientX-t.x,threshold=Math.max(15,e.currentTarget.clientWidth*.12);if(Math.abs(delta)<threshold)return;const direction=Math.sign(delta);if(direction!==t.direction){stroke();t.direction=direction;}t.x=e.clientX;}} onPointerUp={()=>{track.current.down=false;}} onPointerCancel={()=>{track.current.down=false;}}/><button type="button" className="pet-brush-keyboard" onClick={stroke} aria-label={`빗질 한 번, ${strokes}/3`}>빗질 한 번 · {strokes}/3</button></div>;
}
export function PetCareArt({controller:c,...props}:{controller:Controller;name:string;baseState:"idle"|"tired";dirtLevel:DirtLevel;reducedMotion:boolean}){
 if(!c.phase||!c.session)return <PetAnimator {...props}/>;
 const common={...props,onDone:()=>void c.complete(),onError:c.imageError};
 if(c.phase==="feed")return <FeedAnimation item={c.session.item!} {...common}/>;
 if(c.phase==="brush-input")return <GroomingInput {...props} onDone={c.brushReady}/>;
 return c.phase==="brush"?<PetBrushAnimation {...common}/>:<PetBathAnimation {...common}/>;
}
export function PetCarePanel({pet,controller:c}:{pet:PetResult;controller:Controller}){
 const [tab,setTab]=useState<"snacks"|"shop"|"history"|null>(null),view=pet.view?.care??petCareView(pet.document!,new Date(pet.view!.evaluatedAt));
 const pending=view.pending,locked=c.working||!!c.session||!!pending;
 return <section className="pet-care-panel" aria-label="강아지 돌봄"><header><div className="pet-wallet"><span>🐾 발바닥 코인</span><strong>{view.balance}<small> 코인</small></strong></div><div className="pet-bond"><span>💗 친밀도 Lv.{view.level} · {view.title}</span><b>{view.affinity}{view.nextGoal?` / ${view.nextGoal}`:" 누적"}</b>{view.nextGoal&&<meter aria-label="강아지와의 친밀도" min={0} max={view.nextGoal} value={view.affinity}/>}</div></header>
  <div className="pet-care-actions"><button className="button secondary" aria-expanded={tab==="snacks"} disabled={locked||view.feedsLeft===0} onClick={()=>setTab(tab==="snacks"?null:"snacks")}>{view.feedsLeft?`간식 주기 · ${view.feedsLeft}회 남음`:"오늘 간식 완료"}</button><button className="button secondary" disabled={locked||!view.brushAvailable} onClick={()=>void c.start("brush")}>{view.brushAvailable?"빗질하기":"오늘 빗질 완료"}</button><button className="button secondary" disabled={locked||!view.bathAvailable} onClick={()=>{if(view.inventory.soap)void c.start("bath");else setTab("shop");}}>{!view.bathAvailable?"목욕 완료":view.inventory.soap?"목욕시키기":"비누 구매 · 10코인"}</button><button className="text-link" aria-expanded={tab==="shop"} disabled={locked} onClick={()=>setTab(tab==="shop"?null:"shop")}>가방·상점</button><button className="text-link" aria-expanded={tab==="history"} onClick={()=>setTab(tab==="history"?null:"history")}>돌봄 기록</button></div>
  {pending&&!c.session&&<div className="pet-care-resume"><span>진행 중이던 돌봄이 있어요. 아이템은 아직 사용되지 않았어요.</span><button className="button secondary" disabled={c.working} onClick={()=>void c.resume(pending)}>이어서 돌보기</button><button className="text-link" disabled={c.working} onClick={()=>void c.cancel(pending.id)}>돌봄 취소</button></div>}
  {c.ready&&c.session&&<button className="button secondary" disabled={c.working} onClick={()=>void c.complete()}>돌봄 완료 저장 다시 시도</button>}
  {c.session&&!c.working&&<button className="text-link" onClick={()=>void c.cancel(c.session!.id)}>돌봄 취소 · 아이템 유지</button>}
  {tab&&<div className="pet-care-drawer">{tab==="history"?<><h4>최근 돌봄·구매 기록</h4>{view.history.length?view.history.map(e=><p key={e.id}>{e.kind==="buy"?`${PET_ITEMS[e.item!].name} 구매 · −${e.coins}코인`:e.kind==="feed"?`${PET_ITEMS[e.item!].name} 냠냠 · 친밀도 +${e.affinity}`:e.kind==="brush"?`빗질 · 친밀도 +${e.affinity}`:`목욕 · 친밀도 +${e.affinity}`}<small>{petTime(e.at)}</small></p>):<p>첫 돌봄을 기다리고 있어요.</p>}</>:<><h4>{tab==="snacks"?"오늘은 어떤 간식을 줄까요?":"내 가방 · 상점"}</h4><div className={`pet-item-grid ${tab}`}>{(tab==="snacks"?["bone","meat","star"]:["bone","meat","star","soap"]).map(key=>{const item=key as PetItemId,info=PET_ITEMS[item],quantity=view.inventory[item];return <article key={item}><PetItemIcon item={item}/><b>{info.name}</b><small>보유 {quantity}개{item!=="soap"?` · 친밀도 +${info.affinity} · 포만감 +${info.fullness}`:" · 목욕 1회"}</small>{tab==="snacks"&&quantity>0?<button className="button primary" disabled={locked||!view.feedsLeft} onClick={()=>void c.start("feed",item as SnackId)}>{info.name} 먹이기</button>:<button className="button secondary" disabled={locked||view.balance<info.price} onClick={()=>void c.buy(item)}>{info.name} 구매 · {info.price}코인</button>}</article>;})}</div></>}</div>}
  <div className="pet-care-foot"><span>오늘 실천 보상 {view.todayEarned}/30코인 · {view.todayEarned>=30?"오늘 코인을 모두 모았어요.":`다음 시간 보상까지 ${view.nextCoinMinutes}분`}</span><span role="status" aria-live="polite">{c.working?"저장 중이에요…":c.message}</span></div>
  {view.adjustmentDebt>0&&<small className="pet-coin-adjustment">기록 정정으로 조정된 {view.adjustmentDebt}코인은 다음 적립에서 반영돼요. 보유 아이템과 친밀도는 유지돼요.</small>}
  <details className="pet-care-rules"><summary>코인·돌봄 규칙</summary><p>확인된 활동 30분당 1코인, 하루 첫 실제 기록 +3코인, 하루 총 30코인까지 모아요. 짧은 활동은 당일 합산하며 식사·수면은 시간 보상 없이 첫 기록 보너스에 참여해요. 기록을 수정·취소하면 코인도 다시 정산돼요.</p><p>시작 선물은 20코인·간식 3종 각 1개·비누 1개예요. 기능을 처음 사용한 이후의 실천부터 적립해요. 간식은 하루 3회, 빗질은 하루 1회, 목욕은 24시간마다 1회예요. 목욕에는 비누 1개를 사용해요. 간식·돌봄은 친밀도만 올리며 실제 기록의 체력·포만감·생활 부담은 바꾸지 않아요.</p></details>
 </section>;
}
