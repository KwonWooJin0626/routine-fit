import type { DirtLevel } from "./pet-hygiene";
export type PetBounds={left:number;top:number;right:number;bottom:number};
// The aligned-v3 sprites share a 560px stage; these bounds keep stains on fur.
export function petPoseBounds(state:"idle"|"tired"|"happy"|"bark",frame=0):PetBounds{
 if(state==="tired")return {left:110,top:295,right:450,bottom:516};
 if(state==="happy"&&frame===2)return {left:113,top:51,right:444,bottom:516};
 return {left:125,top:155,right:435,bottom:516};
}
export function paintPetDirt(ctx:CanvasRenderingContext2D,level:DirtLevel,b:PetBounds,fade=1){
 if(!level||fade<=0)return;
 const width=b.right-b.left,height=b.bottom-b.top;
 const spots=[[.23,.9,.12,.055],[.67,.9,.12,.06],[.83,.61,.15,.12],[.25,.64,.12,.11],[.59,.75,.14,.09],[.75,.46,.1,.09]];
 ctx.save();ctx.globalCompositeOperation="source-atop";ctx.globalAlpha=Math.min(1,fade);
 for(const [x,y,rx,ry] of spots.slice(0,level===1?4:6)){
  ctx.save();ctx.translate(b.left+x*width,b.top+y*height);ctx.scale(rx*width,ry*height);
  const stain=ctx.createRadialGradient(0,0,.1,0,0,1);stain.addColorStop(0,`rgba(125,91,56,${level===1?.48:.62})`);stain.addColorStop(.55,`rgba(155,122,81,${level===1?.32:.44})`);stain.addColorStop(1,"rgba(155,122,81,0)");
  ctx.fillStyle=stain;ctx.beginPath();ctx.arc(0,0,1,0,Math.PI*2);ctx.fill();ctx.restore();
 }
 ctx.restore();
}
