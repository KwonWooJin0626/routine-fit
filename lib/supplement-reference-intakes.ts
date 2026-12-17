import { intakeColumnIncomplete,nutrientKey,supplementIntake } from "./supplement-intake";
import { normalizedNutrient } from "./supplement-nutrients";
import { scopeSupplementIntake,nutrientShareColor } from "./supplement-nutrient-composition";
import type { UpperTarget } from "./supplement-upper-limits";

type Intake=ReturnType<typeof supplementIntake>;
type Column=Intake["columns"][number];
type Values=number|readonly [number,number,number,number,number,number];
type Rule={unit:string;kind:"RNI"|"AI";male:Values;female:Values;page:string;pregnant?:number;lactating?:number};
export const intakeReferenceSource={name:"2025 한국인 영양소 섭취기준",publisher:"보건복지부·한국영양학회",url:"https://www.kns.or.kr/fileroom/fileroom_view.asp?BoardID=Kdr&idx=167",version:"2025.12.29",sha256:"605FF8431EA7B6C465165BB5335ABA580DCD4D56BA13A69583E62D163A7CC0C2"};
// Values are RNI (권장섭취량) or AI (충분섭취량), never EAR, DV or UL.
// Tuple order: 15–18, 19–29, 30–49, 50–64, 65–74, 75+ years.
// Maternal values are additions to the age-specific female reference (PDF footnote 1).
const rules:Record<string,Rule>={
 vitamin_a:{unit:"μg RAE",kind:"RNI",male:[850,800,800,750,700,700],female:[650,650,650,600,600,600],page:"xii",pregnant:70,lactating:490},
 vitamin_d:{unit:"μg",kind:"AI",male:[10,10,10,10,15,15],female:[10,10,10,10,15,15],page:"xii",pregnant:0,lactating:0},
 vitamin_e:{unit:"mg α-TE",kind:"AI",male:12,female:12,page:"xii",pregnant:0,lactating:3},
 vitamin_k:{unit:"μg",kind:"AI",male:[80,75,75,75,75,75],female:65,page:"xii",pregnant:0,lactating:0},
 vitamin_c:{unit:"mg",kind:"RNI",male:100,female:100,page:"xiii",pregnant:10,lactating:40},
 vitamin_b1:{unit:"mg",kind:"RNI",male:[1.3,1.2,1.2,1.2,1.1,1.1],female:[1.1,1.1,1.1,1.1,1,.8],page:"xiii",pregnant:.4,lactating:.4},
 vitamin_b2:{unit:"mg",kind:"RNI",male:[1.7,1.5,1.5,1.5,1.4,1.4],female:[1.2,1.2,1.2,1.2,1.1,1],page:"xiii",pregnant:.4,lactating:.5},
 vitamin_b3:{unit:"mg NE",kind:"RNI",male:[16,14,14,14,13,12],female:[13,13,13,13,12,11],page:"xiii",pregnant:4,lactating:3},
 vitamin_b6:{unit:"mg",kind:"RNI",male:1.5,female:1.4,page:"xiv",pregnant:.8,lactating:.8},
 folate:{unit:"μg DFE",kind:"RNI",male:400,female:400,page:"xiv",pregnant:220,lactating:150},
 vitamin_b12:{unit:"μg",kind:"RNI",male:2.4,female:2.4,page:"xiv",pregnant:.2,lactating:.4},
 pantothenic_acid:{unit:"mg",kind:"AI",male:5,female:5,page:"xiv",pregnant:1,lactating:2},
 biotin:{unit:"μg",kind:"AI",male:30,female:30,page:"xiv",pregnant:0,lactating:5},
 choline:{unit:"mg",kind:"AI",male:480,female:390,page:"xv",pregnant:80,lactating:110},
 calcium:{unit:"mg",kind:"RNI",male:800,female:[700,650,650,750,750,750],page:"xvi",pregnant:0,lactating:0},
 phosphorus:{unit:"mg",kind:"RNI",male:[1100,650,650,650,650,650],female:[1000,650,650,650,650,650],page:"xvi",pregnant:0,lactating:0},
 sodium:{unit:"mg",kind:"AI",male:[1500,1500,1500,1500,1300,1200],female:[1500,1500,1500,1500,1300,1200],page:"xvi",pregnant:0,lactating:0},
 potassium:{unit:"mg",kind:"AI",male:3500,female:3500,page:"xvi",pregnant:0,lactating:400},
 magnesium:{unit:"mg",kind:"RNI",male:[410,360,380,380,380,380],female:[340,280,280,280,280,280],page:"xvi",pregnant:40,lactating:0},
 iron:{unit:"mg",kind:"RNI",male:[11,8,8,8,8,7],female:[12,12,12,7,6,6],page:"xvii",pregnant:9,lactating:0},
 zinc:{unit:"mg",kind:"RNI",male:[10,10,10,10,9,9],female:[9,8,8,8,7,7],page:"xvii",pregnant:2.5,lactating:5},
 copper:{unit:"μg",kind:"RNI",male:[900,850,850,850,800,800],female:[750,650,650,650,600,600],page:"xvii",pregnant:130,lactating:480},
 fluoride:{unit:"mg",kind:"AI",male:[3.2,3.5,3.4,3.2,3.1,3],female:[2.7,2.8,2.7,2.6,2.5,2.3],page:"xvii",pregnant:0,lactating:0},
 manganese:{unit:"mg",kind:"AI",male:4,female:3.5,page:"xvii",pregnant:0,lactating:0},
 iodine:{unit:"μg",kind:"RNI",male:[140,150,150,150,150,150],female:[140,150,150,150,150,150],page:"xvii",pregnant:90,lactating:190},
 selenium:{unit:"μg",kind:"RNI",male:[65,60,60,60,60,60],female:[65,60,60,60,60,60],page:"xviii",pregnant:4,lactating:10},
 molybdenum:{unit:"μg",kind:"RNI",male:[40,30,30,30,30,25],female:[25,25,25,25,25,20],page:"xviii",pregnant:0,lactating:5},
 chromium:{unit:"μg",kind:"AI",male:[35,30,30,30,25,25],female:20,page:"xviii",pregnant:5,lactating:20},
 carbohydrates:{unit:"g",kind:"RNI",male:130,female:130,page:"ix",pregnant:45,lactating:70},
 fiber:{unit:"g",kind:"AI",male:[25,30,30,30,30,30],female:[20,20,20,25,25,25],page:"ix",pregnant:5,lactating:5},
 protein:{unit:"g",kind:"RNI",male:[65,65,65,60,60,60],female:[55,55,50,50,50,50],page:"x",lactating:25},
};
export const referenceAges=["15-18","19-29","30-49","50-64","65-74","75+"] as const;
export const intakeReferenceLabel=(kind:"RNI"|"AI")=>kind==="RNI"?"권장섭취량":"충분섭취량";
export function intakeTargetIssue(target:UpperTarget){
 if(!referenceAges.includes(target.age as typeof referenceAges[number])||target.sex==="all")return "연령과 성별을 선택하면 기준 대비 섭취율을 계산해요.";
 if(target.stage!=="general"&&(target.sex!=="female"||!["19-29","30-49"].includes(target.age)))return "임신·수유 기준은 19–49세 여성 대상으로 선택해 주세요.";
 return "";
}
export function recommendedIntake(column:{name:string;unit:string},target:UpperTarget):{value?:number;unit?:string;kind?:"RNI"|"AI";page?:string;reason:string}{
 const fact=normalizedNutrient(column),rule=rules[fact.nutrientId];
 if(!rule)return {reason:"권장·충분섭취량 비교 기준 없음"};
 const issue=intakeTargetIssue(target);if(issue)return {reason:issue};
 const values=target.sex==="male"?rule.male:rule.female;
 let value=typeof values==="number"?values:values[referenceAges.indexOf(target.age as typeof referenceAges[number])];
 if(target.stage!=="general"){
  const extra=rule[target.stage];if(extra===undefined)return {reason:"임신 분기 등 추가 정보가 필요해 비교를 보류해요."};
  value+=extra;
 }
 return {value,unit:rule.unit,kind:rule.kind,page:rule.page,reason:""};
}
const scale:Record<string,number>={g:1000000,mg:1000,"μg":1};
// Plain mass can be scaled; RAE, DFE, NE, α-TE and IU must match their own basis.
function referenceAmount(amount:number,from:string,to:string){
 const unit=from.normalize("NFKC").replaceAll("µ","μ").replace(/^mcg/,"μg").replace(/\s+/g," ").trim();
 if(unit===to)return amount;
 if(scale[unit]&&scale[to])return amount*scale[unit]/scale[to];
 return undefined;
}
export type ReferenceEntry={key:string;column:Column;amount:number|undefined;reference:ReturnType<typeof recommendedIntake>;ratio:number|undefined;share:number|undefined;incomplete:boolean;reason:string};
export function referenceNutrientComposition(intake:Intake,productId:string|null,target:UpperTarget){
 const scope=scopeSupplementIntake(intake,productId),observed=new Set(scope.rows.flatMap(row=>[...row.knownKeys,...row.uncertainKeys]));
 const entries:ReferenceEntry[]=scope.columns.filter(c=>observed.has(nutrientKey(c))).map(column=>{
  const key=nutrientKey(column),amount=scope.totals[key],reference=recommendedIntake(column,target),incomplete=intakeColumnIncomplete(scope.rows,column);
  const converted=amount===undefined||!reference.unit?undefined:referenceAmount(amount,column.unit,reference.unit);
  const reason=reference.reason||(amount===undefined?"함량·복용량 미확인":converted===undefined?`단위·형태 확인 필요 · ${reference.unit} 기준`:"");
  const ratio=reason||converted===undefined||!reference.value?undefined:converted/reference.value*100;
  return {key,column,amount,reference,ratio,share:undefined,incomplete,reason};
 });
 // Independent nutrient ratios, not grams. No averaging, capping or UL-dependent weighting.
 const totalRatio=entries.reduce((sum,e)=>sum+(e.ratio??0),0);
 for(const entry of entries)if(entry.ratio!==undefined&&totalRatio>0)entry.share=entry.ratio/totalRatio*100;
 const compared=entries.filter(e=>e.ratio!==undefined),separate=entries.filter(e=>e.ratio===undefined);
 return {scope,entries,compared,separate,totalRatio,missingProducts:scope.missingCount,issue:intakeTargetIssue(target)};
}
export function referenceCompositionSlices(composition:ReturnType<typeof referenceNutrientComposition>){
 const sorted=composition.compared.filter(e=>(e.share??0)>0).toSorted((a,b)=>b.share!-a.share!);
 const slices=sorted.slice(0,5).map(e=>({key:e.key,name:e.column.name,percent:e.share!,color:nutrientShareColor(e.column),other:false}));
 const rest=sorted.slice(5);
 if(rest.length)slices.push({key:"reference-other",name:`기타 ${rest.length}종`,percent:rest.reduce((sum,e)=>sum+e.share!,0),color:"#a6b2bf",other:true});
 return slices;
}
