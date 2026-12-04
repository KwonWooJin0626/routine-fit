"use client";
import { useEffect,useRef,useState } from "react";
import { brushMotion } from "@/lib/pet-brush-motion";
import { PET_ART_PATH,PetAnimator } from "./pet-animator";
import { paintPetDirt,petPoseBounds } from "@/lib/pet-dirt";
import type { DirtLevel } from "@/lib/pet-hygiene";

export const PET_BRUSH_SOURCE="/pet/samoyed-puppy/reactions/brush-nuzzle-v1.png";
export function PetBrushAnimation({name,baseState="idle",reducedMotion,dirtLevel=0,onDone,onError}:{name:string;baseState?:"idle"|"tired";reducedMotion:boolean;dirtLevel?:DirtLevel;onDone:()=>void;onError?:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),done=useRef(onDone),failure=useRef(onError),dirt=useRef(dirtLevel);
 const [ready,setReady]=useState(false);
 done.current=onDone;failure.current=onError;dirt.current=dirtLevel;
 useEffect(()=>{
  const node=canvas.current,ctx=node?.getContext("2d");if(!node||!ctx)return;
  let disposed=false,raf=0,start:number|null=null,painted=false;
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  const atlas=new Image(),poster=new Image(),referencePoster=baseState==="idle"?poster:new Image();
  atlas.src=PET_BRUSH_SOURCE;poster.src=`${PET_ART_PATH}/poster-${baseState}.webp`;
  if(referencePoster!==poster)referencePoster.src=`${PET_ART_PATH}/poster-idle.webp`;
  const fail=()=>{if(!disposed)(failure.current??done.current)();};
  void Promise.all([atlas.decode(),poster.decode(),referencePoster.decode()]).then(()=>{
   if(disposed)return;
   const cell=atlas.naturalWidth/4;
   const sampleCanvas=document.createElement("canvas");sampleCanvas.width=Math.ceil(cell);sampleCanvas.height=Math.ceil(cell);
   const sample=sampleCanvas.getContext("2d",{willReadFrequently:true});if(!sample){fail();return;}
   const bounds=Array.from({length:16},(_,i)=>{
    sample.clearRect(0,0,sampleCanvas.width,sampleCanvas.height);
    sample.drawImage(atlas,i%4*cell,Math.floor(i/4)*cell,cell,cell,0,0,cell,cell);
    const pixels=sample.getImageData(0,0,sampleCanvas.width,sampleCanvas.height).data;
    let left=cell,top=cell,right=0,bottom=0;
    for(let y=0;y<cell;y++)for(let x=0;x<cell;x++)if(pixels[(y*sampleCanvas.width+x)*4+3]>128){left=Math.min(left,x);right=Math.max(right,x+1);top=Math.min(top,y);bottom=Math.max(bottom,y+1);}
    return {left:Math.max(0,left-8),top:Math.max(0,top-8),right:Math.min(cell,right+8),bottom:Math.min(cell,bottom+8)};
   });
   sampleCanvas.width=560;sampleCanvas.height=560;sample.drawImage(referencePoster,0,0,560,560);
   const reference=sample.getImageData(0,0,560,560).data;let top=560,bottom=0;
   for(let y=0;y<560;y++)for(let x=0;x<560;x++)if(reference[(y*560+x)*4+3]>128){top=Math.min(top,y);bottom=Math.max(bottom,y);}
   // One scale for all poses: lying lowers the puppy naturally, never zooms it.
   const scale=Math.min((bottom-top)/Math.max(1,bounds[0].bottom-bounds[0].top-16),440/Math.max(...bounds.map(b=>b.right-b.left)),440/Math.max(...bounds.map(b=>b.bottom-b.top)));
   const floor=bottom+8*scale;
   const paint=(now:number)=>{
    if(disposed)return;if(start===null)start=now;
    const motion=brushMotion(now-start,reducedMotion||media.matches);
    if(motion.done){done.current();return;}
    ctx.clearRect(0,0,560,560);
    const b=bounds[motion.frame],width=(b.right-b.left)*scale,height=(b.bottom-b.top)*scale;
    ctx.save();ctx.globalAlpha=1-motion.opacity;ctx.drawImage(poster,0,0,560,560);ctx.restore();
    if(motion.opacity>0){
     ctx.save();ctx.globalAlpha=motion.opacity;
     ctx.drawImage(atlas,motion.frame%4*cell+b.left,Math.floor(motion.frame/4)*cell+b.top,b.right-b.left,b.bottom-b.top,280-width/2,floor-height,width,height);ctx.restore();
    }
    paintPetDirt(ctx,dirt.current,motion.opacity<.5?petPoseBounds(baseState):{left:280-width/2,top:floor-height,right:280+width/2,bottom:floor});
    if(motion.brushOpacity>0){
     // The brush is a separate prop, so the original fur and poses stay intact.
     ctx.save();ctx.globalAlpha=motion.brushOpacity;ctx.translate(355+motion.stroke*24,floor-height*.73-8+motion.stroke*3);ctx.rotate(-.22+motion.stroke*.08);
     ctx.strokeStyle="#e9d6be";ctx.lineWidth=3;ctx.lineCap="round";
     for(let x=-18;x<=18;x+=6){ctx.beginPath();ctx.moveTo(x,8);ctx.lineTo(x,19);ctx.stroke();}
     ctx.fillStyle="#c78e64";ctx.beginPath();ctx.roundRect(-27,-9,54,22,10);ctx.fill();
     ctx.fillStyle="#e6ba91";ctx.beginPath();ctx.roundRect(-22,-7,44,13,7);ctx.fill();
     ctx.fillStyle="#b5805c";ctx.beginPath();ctx.roundRect(22,-3,29,9,4);ctx.fill();ctx.restore();
    }
    node.dataset.frame=String(motion.frame+1);node.dataset.phase=motion.phase;
    node.dataset.brush=String(motion.brushOpacity>0);node.dataset.scale=scale.toFixed(4);
    node.dataset.floor=String(bottom);node.dataset.bodyHeight=((bounds[0].bottom-bounds[0].top-16)*scale).toFixed(1);node.dataset.referenceHeight=String(bottom-top);
    if(!painted){painted=true;setReady(true);}
    raf=requestAnimationFrame(paint);
   };
   raf=requestAnimationFrame(paint);
  }).catch(fail);
  return()=>{disposed=true;cancelAnimationFrame(raf);};
 },[baseState,reducedMotion]);
 return <div className="pet-stage pet-brush-stage"><div hidden={ready}><PetAnimator baseState={baseState} name={name} reducedMotion dirtLevel={dirtLevel}/></div><canvas ref={canvas} width={560} height={560} className={ready?"ready":""} role="img" aria-label={`${name} · 빗질을 받으며 앞발을 쭉 뻗고 엎드려 행복하게 부비부비해요`}/></div>;
}
