"use client";
import { useEffect,useRef,useState } from "react";
import { PET_HAPPY_MOTION } from "@/lib/pet-happy-motion";
import { paintPetDirt,petPoseBounds } from "@/lib/pet-dirt";
import type { DirtLevel } from "@/lib/pet-hygiene";

type Motion="idle"|"bark"|"happy"|"tired";
const config={idle:{ms:230,frames:[0,1,2,3,4,3,2,1]},bark:{ms:180,frames:[1,2,3,2,1]},happy:PET_HAPPY_MOTION,tired:{ms:440,frames:[0,1,2,3,2,1]}};
export const PET_ART_PATH="/pet/samoyed-puppy/aligned-v3";
const path=PET_ART_PATH;
export function PetAnimator({baseState="idle",reactionId,reducedMotion=false,name="사모예드",celebrateOnMount=false,dirtLevel=0}:{baseState?:"idle"|"tired";reactionId?:string;reducedMotion?:boolean;name?:string;celebrateOnMount?:boolean;dirtLevel?:DirtLevel}){
  const canvas=useRef<HTMLCanvasElement>(null),live=useRef({baseState,reactionId,reducedMotion,dirtLevel}),lastReaction=useRef(celebrateOnMount?undefined:reactionId),happyUntil=useRef(0);
  const [ready,setReady]=useState(false);live.current={baseState,reactionId,reducedMotion,dirtLevel};
  useEffect(()=>{if(reactionId&&lastReaction.current!==reactionId)happyUntil.current=performance.now()+2520;lastReaction.current=reactionId;},[reactionId]);
  useEffect(()=>{
    const node=canvas.current;if(!node)return;const ctx=node.getContext("2d");if(!ctx)return;
    let active=true,raf=0,visible=true,lastFrame="",motion:Motion="idle",motionStart=0,nextBark=performance.now()+12000+Math.random()*10000,barkUntil=0;
    const media=window.matchMedia("(prefers-reduced-motion: reduce)"),images={} as Record<Motion,HTMLImageElement>;
    const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;});observer.observe(node);
    const paint=(now:number)=>{
      if(!active)return;raf=requestAnimationFrame(paint);if(!visible||document.hidden)return;
      const reduced=live.current.reducedMotion||media.matches;
      let next:Motion=live.current.baseState;
      if(!reduced&&now<happyUntil.current)next="happy";
      else if(!reduced&&next==="idle"){
        if(now>=nextBark&&now>=barkUntil){barkUntil=now+1080;nextBark=barkUntil+12000+Math.random()*10000;}
        if(now<barkUntil)next="bark";
      }
      if(next!==motion){motion=next;motionStart=now;}
      const c=config[motion],frame=reduced?0:c.frames[Math.floor((now-motionStart)/c.ms)%c.frames.length],key=`${motion}:${frame}:${live.current.dirtLevel}`;
      if(key===lastFrame)return;const img=images[motion];if(!img?.complete||!img.naturalWidth)return;lastFrame=key;
      ctx.clearRect(0,0,560,560);ctx.drawImage(img,frame*560,0,560,560,0,0,560,560);paintPetDirt(ctx,live.current.dirtLevel,petPoseBounds(motion,frame));node.dataset.dirtLevel=String(live.current.dirtLevel);
    };
    Promise.all((Object.keys(config) as Motion[]).map(state=>new Promise<void>((resolve,reject)=>{const img=new Image();images[state]=img;img.onload=()=>resolve();img.onerror=reject;img.src=`${path}/${state==="bark"?"idle":state}.webp`;}))).then(()=>{if(active){setReady(true);raf=requestAnimationFrame(paint);}}).catch(()=>{setReady(false);});
    return()=>{active=false;cancelAnimationFrame(raf);observer.disconnect();};
  },[]);
  return <div className="pet-stage"><img className={ready?"pet-poster ready":"pet-poster"} src={`${path}/poster-${baseState}.webp`} alt=""/><canvas className={ready?"ready":""} ref={canvas} width={560} height={560} role="img" aria-label={`빨간 스카프를 두른 아기 사모예드 ${name} · ${baseState==="tired"?"쉬고 있어요":"꼬리를 흔들고 있어요"}`}/></div>;
}
