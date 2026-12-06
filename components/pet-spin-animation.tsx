"use client";
import { useEffect, useRef, useState } from "react";
import { CIRCLE_DURATION,circleMotion } from "@/lib/pet-circle-motion";
import { PET_ART_PATH,PetAnimator } from "./pet-animator";
import { paintPetDirt,petPoseBounds } from "@/lib/pet-dirt";
import type { DirtLevel } from "@/lib/pet-hygiene";

export const PET_SPIN_SOURCE="/pet/samoyed-puppy/reactions/snack-circle-run-v3.png";
export function PetSpinAnimation({name,baseState="idle",reducedMotion,dirtLevel=0,onDone,onError}:{name:string;baseState?:"idle"|"tired";reducedMotion:boolean;dirtLevel?:DirtLevel;onDone:()=>void;onError?:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),done=useRef(onDone),failure=useRef(onError),dirt=useRef(dirtLevel);
 const [ready,setReady]=useState(false);
 done.current=onDone;failure.current=onError;dirt.current=dirtLevel;
 useEffect(()=>{
  const node=canvas.current,ctx=node?.getContext("2d");if(!node||!ctx)return;
  let disposed=false,raf=0,start:number|null=null,painted=false;
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  const img=new Image();
  const fail=()=>{if(!disposed)(failure.current??done.current)();};
  img.onerror=fail;
  img.onload=async()=>{
   if(disposed)return;
   const poster=new Image(),happy=new Image(),sizeReference=baseState==="idle"?poster:new Image();
   poster.src=`${PET_ART_PATH}/poster-${baseState}.webp`;happy.src=`${PET_ART_PATH}/happy.webp`;
   if(sizeReference!==poster)sizeReference.src=`${PET_ART_PATH}/poster-idle.webp`;
   try{await Promise.all([poster.decode(),happy.decode(),sizeReference.decode()]);}catch{fail();return;}
   if(disposed)return;
   const cellWidth=Math.floor(img.naturalWidth/6),cellHeight=Math.floor(img.naturalHeight/4);
   // Generated poses do not stop exactly at grid lines. Include a small gutter
   // so an outstretched paw stays with its dog rather than the preceding cell.
   const windows=Array.from({length:24},(_,i)=>{
    const x=Math.max(0,(i%6)*cellWidth-12),y=Math.max(0,Math.floor(i/6)*cellHeight-12);
    return [x,y,Math.min(img.naturalWidth,(i%6+1)*cellWidth+12)-x,Math.min(img.naturalHeight,(Math.floor(i/6)+1)*cellHeight+12)-y];
   });
   const sampleCanvas=document.createElement("canvas");
   const sample=sampleCanvas.getContext("2d",{willReadFrequently:true});if(!sample){fail();return;}
   const bounds=windows.map(([x,y,w,h])=>{
    sampleCanvas.width=w;sampleCanvas.height=h;sample.drawImage(img,x,y,w,h,0,0,w,h);
    const pixels=sample.getImageData(0,0,w,h).data,seen=new Uint8Array(w*h),queue=new Int32Array(w*h);
    let largest=0,left=w,top=h,right=0,bottom=0;
    // Measure the connected body, not every opaque pixel: frame 17 otherwise
    // includes a sliver of frame 18's paw. Keep soft fur around the body bounds.
    for(let pixel=0;pixel<w*h;pixel++){
     if(seen[pixel]||pixels[pixel*4+3]<=128)continue;
     let head=0,tail=1,l=w,t=h,r=0,b=0;queue[0]=pixel;seen[pixel]=1;
     while(head<tail){
      const p=queue[head++],col=p%w,row=Math.floor(p/w);l=Math.min(l,col);r=Math.max(r,col+1);t=Math.min(t,row);b=Math.max(b,row+1);
      for(const next of [col>0?p-1:-1,col<w-1?p+1:-1,row>0?p-w:-1,row<h-1?p+w:-1]){
       if(next<0||seen[next]||pixels[next*4+3]<=128)continue;
       seen[next]=1;queue[tail++]=next;
      }
     }
     if(tail>largest){largest=tail;left=l;top=t;right=r;bottom=b;}
    }
    const crop={left:Math.max(0,left-8),top:Math.max(0,top-8),right:Math.min(w,right+8),bottom:Math.min(h,bottom+8)};
    // A separate surface also prevents interpolation from sampling the atlas's
    // adjacent pose at a source-rectangle edge.
    const frame=document.createElement("canvas");frame.width=crop.right-crop.left;frame.height=crop.bottom-crop.top;
    frame.getContext("2d")!.drawImage(img,x+crop.left,y+crop.top,frame.width,frame.height,0,0,frame.width,frame.height);
    return {...crop,bodyHeight:bottom-top,bodyBottom:bottom,frame};
   });
   // A lying pose is shorter, not a smaller dog. Always calibrate against idle,
   // then fit every running pose rather than only the atlas's first frame.
   sampleCanvas.width=560;sampleCanvas.height=560;sample.drawImage(sizeReference,0,0,560,560);
   const reference=sample.getImageData(0,0,560,560).data;let referenceTop=560,referenceBottom=0;
   for(let y=0;y<560;y++)for(let x=0;x<560;x++)if(reference[(y*560+x)*4+3]>128){referenceTop=Math.min(referenceTop,y);referenceBottom=Math.max(referenceBottom,y+1);}
   const referenceHeight=referenceBottom-referenceTop;
   const frameScales=bounds.map(b=>referenceHeight/Math.max(1,b.bodyHeight));
   const safeFit=Math.min(1,...bounds.map((b,i)=>460/((b.right-b.left)*frameScales[i])));
   const targetHeight=referenceHeight*safeFit;
   const paint=(now:number)=>{
    if(disposed)return;if(start===null)start=now;
    const elapsed=now-start,reduced=reducedMotion||media.matches;
    const motion=circleMotion(elapsed,reduced);
    if(motion.done){done.current();return;}
    const b=bounds[motion.frame],scale=frameScales[motion.frame]*safeFit,width=(b.right-b.left)*scale,height=(b.bottom-b.top)*scale;
    ctx.clearRect(0,0,560,560);
    // A fixed camera sees a ground-plane circle as an ellipse. Never rotate the scene.
    const positionY=referenceBottom+(b.bottom-b.bodyBottom)*scale+motion.y-500;
    const blend=reduced||elapsed<250?1:elapsed<450?1-(elapsed-250)/200:elapsed>3150?Math.min(1,(elapsed-3150)/(CIRCLE_DURATION-3150)):0;
    if(motion.jumpFrame!==null){
     // Reuse the original aligned jump at its native size, with the same floor
     // and stage as idle. Stay seated between run/jump; lie down only at the end.
     ctx.save();ctx.globalAlpha=1-motion.jumpOpacity;ctx.drawImage(motion.phase==="finish"?poster:sizeReference,0,0,560,560);ctx.restore();
     ctx.save();ctx.globalAlpha=motion.jumpOpacity;
     ctx.drawImage(happy,motion.jumpFrame*560,0,560,560,0,0,560,560);ctx.restore();
    }else{
    ctx.save();ctx.globalAlpha=1-blend;ctx.translate(motion.x,positionY+3);ctx.scale(1,.2);
    const shadow=ctx.createRadialGradient(0,0,0,0,0,55);
    shadow.addColorStop(0,"rgba(75,58,47,.13)");shadow.addColorStop(1,"rgba(75,58,47,0)");
    ctx.fillStyle=shadow;ctx.beginPath();ctx.arc(0,0,55,0,2*Math.PI);ctx.fill();ctx.restore();
    ctx.save();ctx.globalAlpha=1-blend;
    ctx.drawImage(b.frame,motion.x-width/2,positionY-height-motion.bounce,width,height);ctx.restore();
    if(blend>0){ctx.save();ctx.globalAlpha=Math.min(1,blend);ctx.drawImage(elapsed>3150?sizeReference:poster,0,0,560,560);ctx.restore();}
    }
    const dirtBounds=motion.jumpFrame!==null?petPoseBounds(motion.phase==="finish"?baseState:"happy",motion.jumpFrame):blend>.5?petPoseBounds(elapsed>3150?"idle":baseState):{left:motion.x-width/2,top:positionY-height-motion.bounce,right:motion.x+width/2,bottom:positionY-motion.bounce};
    paintPetDirt(ctx,dirt.current,dirtBounds);
    node.dataset.bodyHeight=(b.bodyHeight*scale).toFixed(1);node.dataset.referenceHeight=String(referenceHeight);
    node.dataset.targetHeight=targetHeight.toFixed(1);node.dataset.referencePose="idle";
    node.dataset.frame=String(motion.frame+1);node.dataset.phase=motion.phase;
    node.dataset.jumpFrame=motion.jumpFrame===null?"":String(motion.jumpFrame+1);
    node.dataset.lap=motion.lap.toFixed(4);node.dataset.position=`${motion.x.toFixed(2)},${motion.y.toFixed(2)}`;
    if(!painted){painted=true;setReady(true);}
    raf=requestAnimationFrame(paint);
   };
   raf=requestAnimationFrame(paint);
  };
  img.src=PET_SPIN_SOURCE;
  return()=>{disposed=true;cancelAnimationFrame(raf);img.onload=null;img.onerror=null;};
 },[reducedMotion,baseState]);
 return <div className="pet-stage pet-spin-stage pet-circle-stage"><div hidden={ready}><PetAnimator baseState={baseState} name={name} reducedMotion dirtLevel={dirtLevel}/></div><canvas ref={canvas} width={560} height={560} className={ready?"ready":""} role="img" aria-label={`${name} · 작은 원형 경로를 따라 시계방향으로 한 바퀴 뛴 뒤 행복하게 점프하고 쉬어요`}/></div>;
}
