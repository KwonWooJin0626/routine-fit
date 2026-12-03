"use client";
import { useEffect, useRef, useState } from "react";
import { PetAnimator } from "./pet-animator";

// A new 4x4 animation sheet. Food is intentionally not baked into the frames.
// Viewed from above: front -> dog's right (viewer left) -> rear -> left -> front.
// Skip the redundant frontal pose and the hop so the turn remains in place.
const sequence=[0,1,2,3,5,6,7,8,9,10,11,12,14,15];
const turnFrames=[3,5,6,7,8,9,10,11,12];
const durations=[160,180,140,80,70,70,70,70,70,70,70,90,100,180];
export const PET_SPIN_SOURCE="/pet/samoyed-puppy/reactions/snack-happy-turn-v2.png";

export function PetSpinAnimation({name,reducedMotion,onDone,onError}:{name:string;reducedMotion:boolean;onDone:()=>void;onError?:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),done=useRef(onDone),failure=useRef(onError);
 const [ready,setReady]=useState(false);
 done.current=onDone;failure.current=onError;
 useEffect(()=>{
  const node=canvas.current,ctx=node?.getContext("2d");if(!node||!ctx)return;
  let disposed=false,raf=0,start:number|null=null,last=-1;
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  const img=new Image();
  const finish=()=>{if(!disposed)done.current();};
  img.onerror=()=>{if(!disposed)(failure.current??done.current)();};
  img.onload=()=>{
   if(disposed)return;
   // Locate the subject inside each display window, leaving generous margins.
   const cellWidth=Math.floor(img.naturalWidth/4),cellHeight=Math.floor(img.naturalHeight/4);
   const windows=Array.from({length:16},(_,frame)=>[(frame%4)*cellWidth,Math.floor(frame/4)*cellHeight,cellWidth,cellHeight]);
   const measure=document.createElement("canvas");measure.width=cellWidth;measure.height=cellHeight;
   const sample=measure.getContext("2d",{willReadFrequently:true});
   if(!sample){finish();return;}
   const bounds=windows.map(([x,y,w,h])=>{
    sample.clearRect(0,0,cellWidth,cellHeight);sample.drawImage(img,x,y,w,h,0,0,w,h);
    const pixels=sample.getImageData(0,0,w,h).data;let left:number=w,top:number=h,right=0,bottom=0;
    for(let row=0;row<h;row++)for(let col=0;col<w;col++){const i=(row*w+col)*4;
     if(pixels[i+3]>128){left=Math.min(left,col);right=Math.max(right,col);top=Math.min(top,row);bottom=Math.max(bottom,row);}}
    // Anchor at the paws, not the tail-dependent outline center.
    let weightedX=0,weight=0;
    for(let row=Math.max(0,bottom-30);row<=bottom;row++)for(let col=left;col<=right;col++){
     const alpha=pixels[(row*w+col)*4+3];if(alpha>128){weightedX+=col*alpha;weight+=alpha;}}
    const pivot=weight?weightedX/weight:(left+right)/2;
    return {pivot,left:Math.max(0,left-10),top:Math.max(0,top-10),right:Math.min(w,right+10),bottom:Math.min(h,bottom+8)};
   });
   const reach=Math.max(...bounds.map(b=>Math.max(b.pivot-b.left,b.right-b.pivot)));
   const scale=Math.min(240/reach,470/Math.max(...bounds.map(b=>b.bottom-b.top)));
   const total=durations.reduce((a,b)=>a+b,0);
   const paint=(now:number)=>{
    if(disposed)return;if(start===null)start=now;
    const elapsed=now-start,reduced=reducedMotion||media.matches;
    if(elapsed>=(reduced?900:total)){finish();return;}
    let index=0,until=durations[0];while(index<sequence.length-1&&elapsed>=until){index++;until+=durations[index];}
    const frame=reduced?15:sequence[index];
    if(frame!==last){last=frame;const [x,y,w,h]=windows[frame],b=bounds[frame];
     ctx.clearRect(0,0,560,560);
     ctx.drawImage(img,x+b.left,y+b.top,b.right-b.left,b.bottom-b.top,280-(b.pivot-b.left)*scale,530-(b.bottom-b.top)*scale,(b.right-b.left)*scale,(b.bottom-b.top)*scale);
     const turnIndex=turnFrames.indexOf(frame);
     node.dataset.yaw=turnIndex<0?"":String(turnIndex*45);
     node.dataset.pivot="280,530";
     node.dataset.frame=String(frame+1);node.dataset.phase=frame<2?"receive":frame===2?"chew":frame<13?"turn":"happy";setReady(true);
    }
    raf=requestAnimationFrame(paint);
   };
   raf=requestAnimationFrame(paint);
  };
  img.src=PET_SPIN_SOURCE;
  return()=>{disposed=true;cancelAnimationFrame(raf);img.onload=null;img.onerror=null;};
 },[reducedMotion]);
 return <div className="pet-stage pet-spin-stage"><div hidden={ready}><PetAnimator name={name} reducedMotion/></div><canvas ref={canvas} width={560} height={560} className={ready?"ready":""} role="img" aria-label={`${name} · 간식 후 같은 자리에서 시계방향으로 한 바퀴 도는 반응`}/></div>;
}
