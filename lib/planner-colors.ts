import type { CSSProperties } from "react";
import { plannerColors,type Planner,type PlannerBlock } from "./planner-model";

export type CategoryColors=NonNullable<Planner["categoryColors"]>;
export const plannerPalette={4:"빨강",20:"코랄",35:"주황",48:"노랑",95:"연두",145:"초록",164:"민트",187:"청록",215:"파랑",245:"남색",270:"보라",326:"분홍"} as const;
export const plannerSoftPalette={
  study:{background:"#EDF2FC",accent:"#6D82B8"},work:{background:"#FAEFE8",accent:"#A76B4F"},
  task:{background:"#F3EDFA",accent:"#8B70B2"},meal:{background:"#FBF5E5",accent:"#967332"},
  growth:{background:"#ECF5EF",accent:"#4D856A"},exercise:{background:"#E9F5F5",accent:"#3E8790"},
  social:{background:"#FAEDF4",accent:"#A96F8B"},rest:{background:"#EFF1F8",accent:"#747EA2"},
  commute:{background:"#F3F2EE",accent:"#7F7A70"}
} satisfies Record<PlannerBlock["category"],{background:string;accent:string}>;

function mix(a:string,b:string,weight:number){return "#"+[0,2,4].map(i=>Math.round(parseInt(a.slice(i+1,i+3),16)*(1-weight)+parseInt(b.slice(i+1,i+3),16)*weight).toString(16).padStart(2,"0")).join("");}
function hueColor(hue:number,s:number,l:number){
  const a=s*Math.min(l,1-l),f=(n:number)=>{const k=(n+hue/30)%12;return Math.round((l-a*Math.max(-1,Math.min(k-3,9-k,1)))*255).toString(16).padStart(2,"0");};
  return `#${f(0)}${f(8)}${f(4)}`;
}
export function plannerColorTokens(category:PlannerBlock["category"],shade=1,colors?:CategoryColors){
  const hue=colors?.[category],base=hue===undefined?plannerSoftPalette[category]:{background:hueColor(hue,.35,.96),accent:hueColor(hue,.28,.40)};
  const level=Math.max(1,Math.min(3,Math.round(shade)));
  return {background:level===1?mix(base.background,"#FFFFFF",.12):level===3?mix(base.background,base.accent,.08):base.background,accent:base.accent,text:"#334155",muted:"#526172"};
}
export function plannerHue(category:PlannerBlock["category"],colors?:CategoryColors){return colors?.[category]??plannerColors[category];}
export function plannerSwatch(category:PlannerBlock["category"],shade=1,colors?:CategoryColors):CSSProperties{
  const tokens=plannerColorTokens(category,shade,colors);
  return {"--block-hue":plannerHue(category,colors),"--block-sat":"35%","--block-light":`${98-Math.max(1,Math.min(3,shade))}%`,"--block-bg":tokens.background,"--block-accent":tokens.accent,"--block-text":tokens.text,"--block-muted":tokens.muted} as CSSProperties;
}
