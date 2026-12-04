"use client";
import { useEffect,useRef,useState } from "react";
import { bathMotion } from "@/lib/pet-bath-motion";
import { PET_ART_PATH,PetAnimator } from "./pet-animator";
import { paintPetDirt,petPoseBounds } from "@/lib/pet-dirt";
import type { DirtLevel } from "@/lib/pet-hygiene";

export const PET_BATH_SOURCE="/pet/samoyed-puppy/reactions/bath-wet-dog-shake-v2.png";
function paintWater(ctx:CanvasRenderingContext2D,drops:ReturnType<typeof bathMotion>["droplets"],behind:boolean){
 for(const drop of drops){
  if(drop.behind!==behind)continue;
  ctx.save();ctx.globalAlpha=drop.opacity;ctx.translate(drop.x,drop.y);ctx.rotate(drop.angle);
  ctx.fillStyle="#8bbdd6";ctx.beginPath();ctx.ellipse(0,0,drop.radius*1.4,drop.radius,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle="#f3fcff";ctx.beginPath();ctx.ellipse(-drop.radius*.25,-drop.radius*.25,drop.radius*.55,drop.radius*.4,0,0,Math.PI*2);ctx.fill();ctx.restore();
 }
}
export function PetBathAnimation({name,baseState="idle",reducedMotion,dirtLevel=0,onDone,onError}:{name:string;baseState?:"idle"|"tired";reducedMotion:boolean;dirtLevel?:DirtLevel;onDone:()=>void;onError?:()=>void}){
 const canvas=useRef<HTMLCanvasElement>(null),done=useRef(onDone),failure=useRef(onError),dirt=useRef(dirtLevel);
 const [ready,setReady]=useState(false);
 done.current=onDone;failure.current=onError;dirt.current=dirtLevel;
 useEffect(()=>{
  const node=canvas.current,ctx=node?.getContext("2d");if(!node||!ctx)return;
  let disposed=false,raf=0,start:number|null=null,painted=false;
  const media=window.matchMedia("(prefers-reduced-motion: reduce)");
  const atlas=new Image(),poster=new Image(),referencePoster=baseState==="idle"?poster:new Image();
  atlas.src=PET_BATH_SOURCE;poster.src=`${PET_ART_PATH}/poster-${baseState}.webp`;
  if(referencePoster!==poster)referencePoster.src=`${PET_ART_PATH}/poster-idle.webp`;
  const fail=()=>{if(!disposed)(failure.current??done.current)();};
  void Promise.all([atlas.decode(),poster.decode(),referencePoster.decode()]).then(()=>{
   if(disposed)return;
   const cellWidth=atlas.naturalWidth/4,cellHeight=atlas.naturalHeight/4;
   const sampleCanvas=document.createElement("canvas");sampleCanvas.width=Math.ceil(cellWidth);sampleCanvas.height=Math.ceil(cellHeight);
   const sample=sampleCanvas.getContext("2d",{willReadFrequently:true});if(!sample){fail();return;}
   const bounds=Array.from({length:16},(_,i)=>{
    sample.clearRect(0,0,sampleCanvas.width,sampleCanvas.height);
    sample.drawImage(atlas,i%4*cellWidth,Math.floor(i/4)*cellHeight,cellWidth,cellHeight,0,0,cellWidth,cellHeight);
    const pixels=sample.getImageData(0,0,sampleCanvas.width,sampleCanvas.height).data;
    let left=cellWidth,top=cellHeight,right=0,bottom=0;
    for(let y=0;y<cellHeight;y++)for(let x=0;x<cellWidth;x++)if(pixels[(y*sampleCanvas.width+x)*4+3]>128){left=Math.min(left,x);right=Math.max(right,x+1);top=Math.min(top,y);bottom=Math.max(bottom,y+1);}
    return {left:Math.max(0,left-8),top:Math.max(0,top-8),right:Math.min(cellWidth,right+8),bottom:Math.min(cellHeight,bottom+8)};
   });
   sampleCanvas.width=560;sampleCanvas.height=560;sample.drawImage(referencePoster,0,0,560,560);
   const reference=sample.getImageData(0,0,560,560).data;let top=560,bottom=0;
   for(let y=0;y<560;y++)for(let x=0;x<560;x++)if(reference[(y*560+x)*4+3]>128){top=Math.min(top,y);bottom=Math.max(bottom,y);}
   // Keep one body scale and floor: articulate the dog, never rotate the canvas.
   const scale=Math.min((bottom-top)/Math.max(1,bounds[0].bottom-bounds[0].top-16),440/Math.max(...bounds.map(b=>b.right-b.left)),440/Math.max(...bounds.map(b=>b.bottom-b.top)));
   const floor=bottom+8*scale;
   const paint=(now:number)=>{
    if(disposed)return;if(start===null)start=now;
    const elapsed=now-start,reduced=reducedMotion||media.matches;
    const motion=bathMotion(elapsed,reduced);
    if(motion.done){done.current();return;}
    ctx.clearRect(0,0,560,560);
    const b=bounds[motion.frame],width=(b.right-b.left)*scale,height=(b.bottom-b.top)*scale;
    ctx.save();ctx.globalAlpha=1-motion.opacity;ctx.drawImage(poster,0,0,560,560);ctx.restore();
    paintWater(ctx,motion.droplets,true);
    if(motion.opacity>0){
     ctx.save();ctx.globalAlpha=motion.opacity;
     ctx.drawImage(atlas,motion.frame%4*cellWidth+b.left,Math.floor(motion.frame/4)*cellHeight+b.top,b.right-b.left,b.bottom-b.top,280-width/2,floor-height,width,height);ctx.restore();
    }
    paintPetDirt(ctx,dirt.current,motion.opacity<.5?petPoseBounds(baseState):{left:280-width/2,top:floor-height,right:280+width/2,bottom:floor},reduced?1:Math.max(0,1-elapsed/1800));
    paintWater(ctx,motion.droplets,false);
    node.dataset.frame=String(motion.frame+1);node.dataset.phase=motion.phase;
    node.dataset.droplets=String(motion.droplets.length);node.dataset.scale=scale.toFixed(4);
    node.dataset.floor=String(bottom);node.dataset.bodyHeight=((bounds[0].bottom-bounds[0].top-16)*scale).toFixed(1);node.dataset.referenceHeight=String(bottom-top);
    if(!painted){painted=true;setReady(true);}
    raf=requestAnimationFrame(paint);
   };
   raf=requestAnimationFrame(paint);
  }).catch(fail);
  return()=>{disposed=true;cancelAnimationFrame(raf);};
 },[baseState,reducedMotion]);
 return <div className="pet-stage pet-bath-stage"><div hidden={ready}><PetAnimator baseState={baseState} name={name} reducedMotion dirtLevel={dirtLevel}/></div><canvas ref={canvas} width={560} height={560} className={ready?"ready":""} role="img" aria-label={`${name} · 앞발을 벌려 몸을 낮추고 눈을 꼭 감은 채 푸르르르, 물방울을 사방으로 털어내요`}/></div>;
}
