"use client";
import { useEffect, useRef, useState } from "react";
import { PetAnimator } from "./pet-animator";

// Display windows in the user's original sheet. Pixels are not regenerated.
const windows=[
 [45,126,754,462],[818,126,760,462],[1598,126,754,462],
 [45,685,754,475],[818,685,760,475],[1598,685,754,475],
 [45,1256,754,450],[818,1256,760,450],[1598,1256,754,450],
] as const;
const sequence=[0,1,3,4,2,7,5,6,8];
const durations=[150,110,120,110,110,100,110,100,220];
export const PET_SPIN_SOURCE="/pet/samoyed-puppy/reactions/snack-spin-source.png";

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
   const measure=document.createElement("canvas");measure.width=800;measure.height=500;
   const sample=measure.getContext("2d",{willReadFrequently:true});
   if(!sample){finish();return;}
   const bounds=windows.map(([x,y,w,h])=>{
    sample.clearRect(0,0,800,500);sample.drawImage(img,x,y,w,h,0,0,w,h);
    const pixels=sample.getImageData(0,0,w,h).data;let left:number=w,top:number=h,right=0,bottom=0;
    for(let row=0;row<h;row++)for(let col=0;col<w;col++){const i=(row*w+col)*4;
     if(Math.min(pixels[i],pixels[i+1],pixels[i+2])<225){left=Math.min(left,col);right=Math.max(right,col);top=Math.min(top,row);bottom=Math.max(bottom,row);}}
    return {left:Math.max(0,left-24),top:Math.max(0,top-24),right:Math.min(w,right+24),bottom:Math.min(h,bottom+18)};
   });
   const scale=Math.min(490/Math.max(...bounds.map(b=>b.right-b.left)),480/Math.max(...bounds.map(b=>b.bottom-b.top)));
   const total=durations.reduce((a,b)=>a+b,0);
   const paint=(now:number)=>{
    if(disposed)return;if(start===null)start=now;
    const elapsed=now-start,reduced=reducedMotion||media.matches;
    if(elapsed>=(reduced?900:total)){finish();return;}
    let index=0,until=durations[0];while(index<sequence.length-1&&elapsed>=until){index++;until+=durations[index];}
    const frame=reduced?0:sequence[index];
    if(frame!==last){last=frame;const [x,y,w,h]=windows[frame],b=bounds[frame];
     ctx.fillStyle="#fff";ctx.fillRect(0,0,560,560);
     ctx.drawImage(img,x+b.left,y+b.top,b.right-b.left,b.bottom-b.top,280-(b.right-b.left)*scale/2,530-(b.bottom-b.top)*scale,(b.right-b.left)*scale,(b.bottom-b.top)*scale);
     node.dataset.frame=String(frame+1);setReady(true);
    }
    raf=requestAnimationFrame(paint);
   };
   raf=requestAnimationFrame(paint);
  };
  img.src=PET_SPIN_SOURCE;
  return()=>{disposed=true;cancelAnimationFrame(raf);img.onload=null;img.onerror=null;};
 },[reducedMotion]);
 return <div className="pet-stage pet-spin-stage"><div hidden={ready}><PetAnimator name={name} reducedMotion/></div><canvas ref={canvas} width={560} height={560} className={ready?"ready":""} role="img" aria-label={`${name} · 간식 후 즐겁게 한 바퀴 도는 반응`}/></div>;
}
