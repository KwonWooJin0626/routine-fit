"use client";
import { useEffect, useRef, useState } from "react";
import { circleMotion } from "@/lib/pet-circle-motion";
import { PetAnimator } from "./pet-animator";

export const PET_SPIN_SOURCE="/pet/samoyed-puppy/reactions/snack-circle-run-v3.png";
export function PetSpinAnimation({name,reducedMotion,onDone,onError}:{name:string;reducedMotion:boolean;onDone:()=>void;onError?:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),done=useRef(onDone),failure=useRef(onError);
 const [ready,setReady]=useState(false);
 done.current=onDone;failure.current=onError;
 useEffect(()=>{
  const node=canvas.current,ctx=node?.getContext("2d");if(!node||!ctx)return;
  let disposed=false,raf=0,start:number|null=null,painted=false;
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  const img=new Image();
  const fail=()=>{if(!disposed)(failure.current??done.current)();};
  img.onerror=fail;
  img.onload=()=>{
   if(disposed)return;
   const cellWidth=Math.floor(img.naturalWidth/6),cellHeight=Math.floor(img.naturalHeight/4);
   const windows=Array.from({length:24},(_,i)=>[(i%6)*cellWidth,Math.floor(i/6)*cellHeight,cellWidth,cellHeight]);
   const sampleCanvas=document.createElement("canvas");sampleCanvas.width=cellWidth;sampleCanvas.height=cellHeight;
   const sample=sampleCanvas.getContext("2d",{willReadFrequently:true});if(!sample){fail();return;}
   const bounds=windows.map(([x,y,w,h])=>{
    sample.clearRect(0,0,w,h);sample.drawImage(img,x,y,w,h,0,0,w,h);
    const pixels=sample.getImageData(0,0,w,h).data;let left=w,top=h,right=0,bottom=0;
    for(let row=0;row<h;row++)for(let col=0;col<w;col++)if(pixels[(row*w+col)*4+3]>128){left=Math.min(left,col);right=Math.max(right,col);top=Math.min(top,row);bottom=Math.max(bottom,row);}
    return {left:Math.max(0,left-8),top:Math.max(0,top-8),right:Math.min(w,right+8),bottom:Math.min(h,bottom+8)};
   });
   const scale=Math.min(220/Math.max(...bounds.map(b=>b.right-b.left)),260/Math.max(...bounds.map(b=>b.bottom-b.top)));
   const paint=(now:number)=>{
    if(disposed)return;if(start===null)start=now;
    const motion=circleMotion(now-start,reducedMotion||media.matches);
    if(motion.done){done.current();return;}
    const [x,y]=windows[motion.frame],b=bounds[motion.frame],width=(b.right-b.left)*scale,height=(b.bottom-b.top)*scale;
    ctx.clearRect(0,0,560,560);
    // A fixed camera sees a ground-plane circle as an ellipse. Never rotate the scene.
    ctx.save();ctx.translate(motion.x,motion.y+3);ctx.scale(1,.2);
    const shadow=ctx.createRadialGradient(0,0,0,0,0,55);
    shadow.addColorStop(0,"rgba(75,58,47,.13)");shadow.addColorStop(1,"rgba(75,58,47,0)");
    ctx.fillStyle=shadow;ctx.beginPath();ctx.arc(0,0,55,0,2*Math.PI);ctx.fill();ctx.restore();
    ctx.drawImage(img,x+b.left,y+b.top,b.right-b.left,b.bottom-b.top,motion.x-width/2,motion.y-height-motion.bounce,width,height);
    node.dataset.frame=String(motion.frame+1);node.dataset.phase=motion.phase;
    node.dataset.lap=motion.lap.toFixed(4);node.dataset.position=`${motion.x.toFixed(2)},${motion.y.toFixed(2)}`;
    if(!painted){painted=true;setReady(true);}
    raf=requestAnimationFrame(paint);
   };
   raf=requestAnimationFrame(paint);
  };
  img.src=PET_SPIN_SOURCE;
  return()=>{disposed=true;cancelAnimationFrame(raf);img.onload=null;img.onerror=null;};
 },[reducedMotion]);
 return <div className="pet-stage pet-spin-stage pet-circle-stage"><div hidden={ready}><PetAnimator name={name} reducedMotion/></div><canvas ref={canvas} width={560} height={560} className={ready?"ready":""} role="img" aria-label={`${name} · 작은 원형 경로를 따라 시계방향으로 한 바퀴 뛰고 행복하게 앉아요`}/></div>;
}
