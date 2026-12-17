import { intakeColumnIncomplete,nutrientKey,supplementIntake } from "./supplement-intake";
import { normalizedNutrient,nutrientOrder } from "./supplement-nutrients";

type Intake=ReturnType<typeof supplementIntake>;
type Column=Intake["columns"][number];
export type NutrientShare={key:string;column:Column;amount:number|undefined;includedAmount:number;milligrams:number;excludedAmount:number;percent:number|undefined;reason:string;incomplete:boolean};
const massScale:Record<string,number>={g:1000,mg:1,"μg":0.001};
const amino=/amino.?acid|\bbcaa\b|\beaa\b|leucine|isoleucine|valine|lysine|methionine|phenylalanine|threonine|tryptophan|histidine|alanine|arginine|asparagine|aspartic|cysteine|glutamine|glutamic|glycine|proline|serine|tyrosine|아미노산|류신|루신|발린|라이신|메티오닌|트립토판|글루타민|아르기닌|글리신|티로신/i;
const oil=/fish\s*oil|krill\s*oil|어유|피쉬\s*오일|크릴\s*오일/i;
const blend=/\bblend\b|\bcomplex\b|\bmatrix\b|\bbcaa\b|\beaa\b|proprietary|혼합물|복합물|블렌드|복합체|필수\s*아미노산|총\s*아미노산/i;
const children:Record<string,string[]>={total_fat:["saturated_fat","trans_fat","omega3","epa","dha"],carbohydrates:["fiber","total_sugars","added_sugars"],total_sugars:["added_sugars"],omega3:["epa","dha"],vitamin_k:["vitamin_k1","vitamin_k2"]};

export function scopeSupplementIntake(intake:Intake,productId:string|null){
 if(productId===null)return intake;
 const rows=intake.rows.filter(row=>row.id===productId),portions=intake.portions.filter(row=>row.id===productId),totals:Record<string,number>={};
 for(const row of rows)for(const [key,amount]of Object.entries(row.amounts))totals[key]=(totals[key]??0)+amount;
 const keys=new Set(rows.flatMap(row=>[...row.knownKeys,...row.uncertainKeys]));
 return {...intake,rows,portions,totals,columns:intake.columns.filter(c=>keys.has(nutrientKey(c))),missingCount:rows.filter(row=>row.missing).length};
}

/** Label nutrient mass only: not capsule weight, %DV, adequacy, or an upper-limit ratio. */
export function productNutrientComposition(intake:Intake,productId:string|null=null){
 const scope=scopeSupplementIntake(intake,productId),observed=new Set(scope.rows.flatMap(row=>[...row.knownKeys,...row.uncertainKeys]));
 const entries:NutrientShare[]=scope.columns.filter(c=>observed.has(nutrientKey(c))).map(column=>({key:nutrientKey(column),column,amount:scope.totals[nutrientKey(column)],includedAmount:0,milligrams:0,excludedAmount:0,percent:undefined,reason:"",incomplete:intakeColumnIncomplete(scope.rows,column)}));
 const byKey=new Map(entries.map(entry=>[entry.key,entry]));
 for(const portion of scope.portions){
  const available=scope.columns.filter(c=>portion.amounts[nutrientKey(c)]!==undefined&&massScale[c.unit]!==undefined);
  for(const column of scope.columns){
   const key=nutrientKey(column),entry=byKey.get(key),amount=portion.amounts[key];if(!entry)continue;
   if(massScale[column.unit]===undefined){entry.reason="단위·성분 형태 확인 필요 · 무게 비중에서 제외";continue;}
   if(amount===undefined){if(portion.knownKeys.includes(key)||portion.uncertainKeys.includes(key))entry.reason="복용량 또는 중복 성분 확인 필요";continue;}
   if(blend.test(column.name)){entry.excludedAmount+=amount;entry.reason="혼합 성분의 포함관계 확인 필요 · 무게 비중에서 제외";continue;}
   const id=normalizedNutrient(column).nutrientId;
   const parent=available.find(c=>{
    if(nutrientKey(c)===key)return false;
    const parentId=normalizedNutrient(c).nutrientId;
    return children[parentId]?.includes(id)||(parentId==="protein"&&amino.test(column.name))||(oil.test(c.name)&&["omega3","epa","dha"].includes(id));
   });
   if(parent){entry.excludedAmount+=amount;entry.reason=`${parent.name}에 포함될 수 있어 중복 합산 제외`;continue;}
   entry.includedAmount+=amount;entry.milligrams+=amount*massScale[column.unit];
  }
 }
 const totalMilligrams=entries.reduce((sum,entry)=>sum+entry.milligrams,0);
 for(const entry of entries){
  if(entry.milligrams>0){entry.percent=entry.milligrams/totalMilligrams*100;if(entry.excludedAmount===0)entry.reason="";}
  else if(entry.amount===0&&massScale[entry.column.unit]!==undefined&&entry.excludedAmount===0){entry.reason="표시된 함량 0 · 도넛 비중 없음";}
 }
 const included=entries.filter(entry=>entry.percent!==undefined).sort((a,b)=>b.milligrams-a.milligrams||a.key.localeCompare(b.key));
 const separate=entries.filter(entry=>entry.percent===undefined);
 return {scope,entries,included,separate,totalMilligrams,missingProducts:scope.missingCount};
}

const nutrientColors=["#a286bd","#6086bd","#c99859","#b59267","#829b62","#75a3a0","#bf8b7d","#b77f9c","#8d87b0","#a893c0","#7d9cb8","#8caa8a","#c6a46f","#91a4bf","#5f9e99","#b69a58","#aa8fbd","#789cb2","#b99591","#8ca775","#9a97b8","#709895"];
export function nutrientShareColor(column:Column){
 const fact=normalizedNutrient(column),index=nutrientOrder(column.name);
 if(fact.recognized&&index<nutrientColors.length)return nutrientColors[index];
 let hash=2166136261;for(const char of fact.nutrientId)hash=Math.imul(hash^char.charCodeAt(0),16777619);hash=Math.imul(hash^(hash>>>16),2246822507);
 return `hsl(${(hash>>>0)/4294967296*360} 34% 60%)`;
}
export function nutrientMassSlices(composition:ReturnType<typeof productNutrientComposition>){
 const slices=composition.included.slice(0,5).map(entry=>({key:entry.key,name:entry.column.name,percent:entry.percent!,amount:entry.includedAmount,unit:entry.column.unit,color:nutrientShareColor(entry.column),other:false}));
 const rest=composition.included.slice(5),amount=rest.reduce((sum,entry)=>sum+entry.milligrams,0);
 if(rest.length)slices.push({key:"composition-other",name:`기타 ${rest.length}종`,percent:amount/composition.totalMilligrams*100,amount,unit:"mg",color:"#a6b2bf",other:true});
 return slices;
}
