import test from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { defaultAnswers,defaultSchedule,type AppState } from "../lib/model";
import { emptyNutritionProfile } from "../lib/nutrition-profile";
import { applySupplementCommand,emptySupplementJournal,supplementProductSchema,supplementOccurrences,supplementIngredientQuery,supplementPlannedAt,iherbUrlSchema,type SupplementProduct } from "../lib/supplement-journal";
import { createSupplementHandlers,type SupplementRepository } from "../lib/supplement-api";
import { SupplementChecks,SupplementProductDialog } from "../components/supplement-workspace";
import { lookupSupplementLabel,searchSupplementCatalog } from "../lib/supplement-label";
import { bilateralUpperStatus,usUpperStatus,upperLimit,type UpperTarget } from "../lib/supplement-upper-limits";
import { intakeStatus,intakeColumnIncomplete,servingCount,supplementIntake,nutrientKey } from "../lib/supplement-intake";
import { parseSupplementPhoto } from "../lib/supplement-label-photo";
import type { SupplementStore } from "../components/use-supplement-journal";
import { updateManualSupplementLabel } from "../lib/supplement-manual-label";
import { SupplementIntakeTable } from "../components/supplement-intake-table";
import { canonicalNutrientKey,normalizedNutrient } from "../lib/supplement-nutrients";
import { parseDailyLabelUse,labelDefaultDose } from "../lib/supplement-serving";
import { compositionSlices,supplementComposition } from "../lib/supplement-composition";
import { productNutrientComposition,nutrientMassSlices,nutrientShareColor } from "../lib/supplement-nutrient-composition";
import { recommendedIntake,referenceNutrientComposition,referenceCompositionSlices,referenceAges } from "../lib/supplement-reference-intakes";
const date="2026-11-09",now=new Date(`${date}T20:00:00+09:00`);
const app:AppState={version:1,consentAt:now.toISOString(),consentVersion:"2026-10-growth-v1",answers:defaultAnswers,schedule:defaultSchedule,days:[],inbody:[],planner:{setupComplete:true,blocks:[],templates:[]}};
const product=(patch:Partial<SupplementProduct>={})=>supplementProductSchema.parse({id:"vitamin",name:"등록 제품",dose:"1캡슐",startDate:"2026-11-01",weekdays:[0,1,2,3,4,5,6],slots:[{id:"morning",anchor:"fixed",time:"09:00",offset:0}],...patch});
const registered=()=>applySupplementCommand(emptySupplementJournal(),{action:"save",product:product()},app,now);

const referenceTarget:UpperTarget={age:"19-29",sex:"male",stage:"general"};
test("권장·충분섭취량은 EAR·UL이 아닌 2025 KDRI의 연령·성별 값을 선택한다",()=>{
 const c=(name:string,unit="mg")=>({name,unit});
 assert.equal(recommendedIntake(c("Magnesium"),referenceTarget).value,360);
 assert.equal(recommendedIntake(c("Magnesium"),{...referenceTarget,age:"30-49"}).value,380);
 assert.equal(recommendedIntake(c("Magnesium"),{...referenceTarget,sex:"female"}).value,280);
 assert.equal(recommendedIntake(c("Vitamin A","μg RAE"),referenceTarget).value,800);
 assert.equal(recommendedIntake(c("Vitamin A","μg RAE"),{...referenceTarget,sex:"female"}).value,650);
 assert.equal(recommendedIntake(c("Vitamin D","μg"),{...referenceTarget,age:"65-74"}).value,15);
 assert.equal(recommendedIntake(c("Vitamin D","μg"),referenceTarget).kind,"AI");
 assert.equal(recommendedIntake(c("Iron"),{...referenceTarget,sex:"female",age:"50-64"}).value,7);
 assert.equal(recommendedIntake(c("Protein","g"),referenceTarget).value,65);
 assert.equal(recommendedIntake(c("Fiber","g"),{...referenceTarget,sex:"female",age:"50-64"}).value,25);
 for(const age of referenceAges)for(const sex of ["male","female"] as const)for(const name of ["Vitamin A","Vitamin C","Vitamin D","Vitamin E","Vitamin K","Thiamin","Riboflavin","Niacin","Vitamin B6","Folate","Vitamin B12","Biotin","Pantothenic Acid","Choline","Calcium","Phosphorus","Sodium","Potassium","Magnesium","Iron","Zinc","Copper","Fluoride","Manganese","Iodine","Selenium","Molybdenum","Chromium","Carbohydrates","Fiber","Protein"]){
  const ref=recommendedIntake(c(name),{age,sex,stage:"general"});assert.ok(ref.value!>0,`${name} ${age} ${sex}`);assert.ok(ref.page);assert.ok(ref.kind);
 }
});

test("임의의 공통·성별 기준을 적용하지 않고 임신·수유 부가량과 분기 보류를 구분한다",()=>{
 const c={name:"Vitamin C",unit:"mg"};
 assert.equal(recommendedIntake(c,{...referenceTarget,age:"adult"}).value,undefined);
 assert.equal(recommendedIntake(c,{...referenceTarget,sex:"all"}).value,undefined);
 const pregnant:UpperTarget={...referenceTarget,sex:"female",stage:"pregnant"};
 assert.equal(recommendedIntake(c,pregnant).value,110);
 assert.equal(recommendedIntake({name:"Folate",unit:"μg DFE"},pregnant).value,620);
 assert.equal(recommendedIntake({name:"Magnesium",unit:"mg"},pregnant).value,320);
 assert.equal(recommendedIntake({name:"Protein",unit:"g"},pregnant).value,undefined);
 assert.equal(recommendedIntake(c,{...pregnant,sex:"male"}).value,undefined);
 assert.equal(recommendedIntake(c,{...pregnant,age:"15-18"}).value,undefined);
 assert.equal(recommendedIntake(c,{...pregnant,age:"65-74"}).value,undefined);
 assert.equal(recommendedIntake({name:"Protein",unit:"g"},{...pregnant,stage:"lactating"}).value,80);
});

test("단백질의 질량 대신 각 기준 대비 비율을 독립 계산하고 도넛에서만 다시 정규화한다",()=>{
 const p=product({dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"Protein",amount:32.5,unit:"g",dailyValuePercent:null},{name:"Vitamin C",amount:50,unit:"mg",dailyValuePercent:null},{name:"Vitamin D",amount:5,unit:"μg",dailyValuePercent:null}]}});
 const result=referenceNutrientComposition(supplementIntake({products:[p],records:[]},app,date,"plan"),null,referenceTarget);
 assert.equal(result.compared.length,3);assert.ok(result.compared.every(e=>e.ratio===50));
 assert.ok(result.compared.every(e=>Math.abs(e.share!-100/3)<1e-9));
 assert.ok(Math.abs(referenceCompositionSlices(result).reduce((sum,s)=>sum+s.percent,0)-100)<1e-9);
});

test("전체·개별 제품과 실제 기록의 제공량을 구분하고 과거 스냅샷을 사용한다",()=>{
 const a=product({id:"a",dose:"2",label:{servingSize:2,servingUnit:"정",facts:[{name:"Vitamin C",amount:100,unit:"mg",dailyValuePercent:null}]}}),b=product({id:"b",dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"비타민 C",amount:.3,unit:"g",dailyValuePercent:null}]}});
 let journal={products:[a,b],records:[] as ReturnType<typeof emptySupplementJournal>["records"]};
 const plan=supplementIntake(journal,app,date,"plan");
 assert.equal(referenceNutrientComposition(plan,null,referenceTarget).compared[0].ratio,400);
 assert.equal(referenceNutrientComposition(plan,"a",referenceTarget).compared[0].ratio,100);
 journal=applySupplementCommand(journal,{action:"record",productId:"a",date,slotId:"morning",status:"taken",dose:"1"},app,now);
 journal.products=[];
 const actual=referenceNutrientComposition(supplementIntake(journal,app,date,"actual"),null,referenceTarget);
 assert.equal(actual.compared[0].ratio,50);assert.equal(actual.scope.rows[0].id,"a");
 assert.equal(referenceNutrientComposition(plan,"missing",referenceTarget).compared.length,0);
});

test("RAE·DFE·NE·α-TE를 질량과 혼동하지 않고 무기질만 질량 단위를 환산한다",()=>{
 const facts=([{name:"Vitamin A",amount:800,unit:"μg RAE"},{name:"Folate",amount:400,unit:"μg DFE"},{name:"Niacin",amount:14,unit:"mg NE"},{name:"Copper",amount:.85,unit:"mg"},{name:"Vitamin E",amount:12,unit:"mg α-TE"},{name:"Vitamin D",amount:400,unit:"IU"},{name:"Lutein",amount:20,unit:"mg"}] as const).map(f=>({...f,dailyValuePercent:null}));
 const p=product({dose:"1",label:{servingSize:1,servingUnit:"정",facts}});
 const result=referenceNutrientComposition(supplementIntake({products:[p],records:[]},app,date,"plan"),null,referenceTarget);
 assert.equal(result.compared.length,5);assert.ok(result.compared.every(e=>Math.abs(e.ratio!-100)<1e-9));assert.equal(result.separate.length,2);
 const plain=product({dose:"1",label:{servingSize:1,servingUnit:"정",facts:([{name:"Vitamin A",amount:800,unit:"μg"},{name:"Folate",amount:400,unit:"μg"},{name:"Vitamin E",amount:12,unit:"mg"},{name:"Niacin",amount:14,unit:"mg"},{name:"EPA",amount:250,unit:"mg"},{name:"DHA",amount:250,unit:"mg"}] as const).map(f=>({...f,dailyValuePercent:null}))}});
 const held=referenceNutrientComposition(supplementIntake({products:[plain],records:[]},app,date,"plan"),null,referenceTarget);assert.equal(held.compared.length,0);assert.equal(held.separate.length,6);
});

test("권장량 100% 초과를 상한 경고로 바꾸지 않고 실제 상한 초과를 유지한다",()=>{
 const p=product({dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"Vitamin C",amount:1000,unit:"mg",dailyValuePercent:null}]}});
 const intake=supplementIntake({products:[p],records:[]},app,date,"plan"),entry=referenceNutrientComposition(intake,null,referenceTarget).compared[0];
 assert.equal(entry.ratio,1000);assert.equal(entry.share,100);
 assert.notEqual(bilateralUpperStatus(entry.column,1000,false,referenceTarget).level,"high");
 assert.equal(bilateralUpperStatus(entry.column,2500,false,referenceTarget).level,"high");
});

test("미확인 제품의 누락과 0 함량을 도넛의 확정된 0% 또는 완성된 합계로 오인하지 않는다",()=>{
 const a=product({id:"a",dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"Vitamin C",amount:100,unit:"mg",dailyValuePercent:null}]}}),unknown=product({id:"unknown",label:undefined});
 const result=referenceNutrientComposition(supplementIntake({products:[a,unknown],records:[]},app,date,"plan"),null,referenceTarget);
 assert.equal(result.missingProducts,1);assert.equal(result.compared[0].incomplete,true);assert.equal(result.compared[0].ratio,100);
 const zero=product({...a,label:{...a.label!,facts:[{...a.label!.facts[0],amount:0}]}});
 const z=referenceNutrientComposition(supplementIntake({products:[zero],records:[]},app,date,"plan"),null,referenceTarget);
 assert.equal(z.compared[0].ratio,0);assert.equal(z.compared[0].share,undefined);assert.deepEqual(referenceCompositionSlices(z),[]);
});

test("개별 제품은 성분별 무게 비중을 보이고 전체에서는 같은 영양소를 합산한다",()=>{
 const a=product({id:"a",dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"Vitamin C",amount:100,unit:"mg",dailyValuePercent:null},{name:"Magnesium",amount:50,unit:"mg",dailyValuePercent:null},{name:"Zinc",amount:10,unit:"mg",dailyValuePercent:null}]}});
 const b=product({id:"b",dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"비타민 C",amount:300,unit:"mg",dailyValuePercent:null}]}});
 const intake=supplementIntake({products:[a,b],records:[]},app,date,"plan"),single=productNutrientComposition(intake,"a"),all=productNutrientComposition(intake);
 assert.equal(single.totalMilligrams,160);assert.deepEqual(single.included.map(e=>e.percent),[62.5,31.25,6.25]);
 assert.equal(all.totalMilligrams,460);assert.equal(all.included.find(e=>e.key==="vitamin_c|mg")?.amount,400);
 assert.ok(Math.abs(all.included.reduce((sum,e)=>sum+e.percent!,0)-100)<1e-9);
 assert.equal(productNutrientComposition(intake,"b").included[0].percent,100);
 assert.equal(productNutrientComposition(intake,"missing").totalMilligrams,0);
 assert.equal(nutrientShareColor({name:"Vitamin C",unit:"g"}),nutrientShareColor({name:"비타민 C",unit:"mg"}));
 assert.notEqual(nutrientShareColor({name:"Vitamin E",unit:"mg"}),nutrientShareColor({name:"Vitamin B6",unit:"mg"}));
});

test("포함관계를 모르는 혼합물 총량을 개별 성분과 임의로 합산하지 않는다",()=>{
 const p=product({dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"Proprietary herbal blend",amount:500,unit:"mg",dailyValuePercent:null},{name:"Vitamin C",amount:100,unit:"mg",dailyValuePercent:null}]}});
 const result=productNutrientComposition(supplementIntake({products:[p],records:[]},app,date,"plan"));
 assert.equal(result.totalMilligrams,100);assert.equal(result.separate.length,1);assert.match(result.separate[0].reason,/포함관계 확인/);
});

test("질량은 환산하되 활성·등가·균수·열량 단위와 미확인 성분은 비율에 임의 합산하지 않는다",()=>{
 const p=product({dose:"1",label:{servingSize:1,servingUnit:"정",facts:[
  {name:"Vitamin C",amount:.1,unit:"g",dailyValuePercent:null},{name:"Vitamin D",amount:25,unit:"μg",dailyValuePercent:null},
  {name:"Vitamin A",amount:1500,unit:"μg RAE",dailyValuePercent:null},{name:"Folate",amount:400,unit:"μg DFE",dailyValuePercent:null},
  {name:"Niacin",amount:20,unit:"mg NE",dailyValuePercent:null},{name:"Vitamin E",amount:100,unit:"IU",dailyValuePercent:null},
  {name:"유산균",amount:1e9,unit:"CFU",dailyValuePercent:null},{name:"Calories",amount:20,unit:"kcal",dailyValuePercent:null},
  {name:"Zinc",amount:0,unit:"mg",dailyValuePercent:null}]}});
 const intake=supplementIntake({products:[p,product({id:"unknown",label:undefined})],records:[]},app,date,"plan"),composition=productNutrientComposition(intake);
 assert.equal(composition.totalMilligrams,100.025);assert.equal(composition.included.length,2);assert.equal(composition.separate.length,7);
 assert.equal(composition.missingProducts,1);assert.ok(composition.separate.every(e=>e.percent===undefined));
 assert.equal(productNutrientComposition(intake,"unknown").entries.length,0);
});

test("상위·하위 성분은 같은 제공량 안에서만 중복 제외하며 다른 제품의 성분은 유지한다",()=>{
 const oil=product({id:"oil",dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"Omega-3",amount:1000,unit:"mg",dailyValuePercent:null},{name:"EPA",amount:600,unit:"mg",dailyValuePercent:null},{name:"DHA",amount:300,unit:"mg",dailyValuePercent:null}]}});
 const epa=product({id:"epa",dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"EPA",amount:200,unit:"mg",dailyValuePercent:null}]}});
 const composition=productNutrientComposition(supplementIntake({products:[oil,epa],records:[]},app,date,"plan"));
 assert.equal(composition.totalMilligrams,1200);
 const combined=composition.included.find(e=>e.key==="epa|mg")!;
 assert.equal(combined.amount,800);assert.equal(combined.includedAmount,200);assert.equal(combined.excludedAmount,600);
 assert.equal(composition.separate.find(e=>e.key==="dha|mg")?.amount,300);
 const protein=product({id:"protein",dose:"1",label:{servingSize:1,servingUnit:"스쿱",facts:[{name:"Protein",amount:10,unit:"g",dailyValuePercent:null},{name:"L-Leucine",amount:2,unit:"g",dailyValuePercent:null}]}});
 const leucine=product({id:"leucine",dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"L-Leucine",amount:3,unit:"g",dailyValuePercent:null}]}});
 assert.equal(productNutrientComposition(supplementIntake({products:[protein,leucine],records:[]},app,date,"plan")).totalMilligrams,13000);
});

test("같은 제품의 서로 다른 기록 성분표도 각각 중복을 판별하며 과거 기록을 바꾸지 않는다",()=>{
 const p=product({id:"changing",dose:"1",slots:[{id:"morning",anchor:"fixed",time:"09:00",offset:0},{id:"evening",anchor:"fixed",time:"18:00",offset:0}],label:{servingSize:1,servingUnit:"정",facts:[{name:"Omega-3",amount:1000,unit:"mg",dailyValuePercent:null},{name:"EPA",amount:600,unit:"mg",dailyValuePercent:null}]}});
 let journal=applySupplementCommand({products:[p],records:[]},{action:"record",productId:p.id,date,slotId:"morning",status:"taken"},app,new Date(`${date}T10:00:00+09:00`));
 journal=applySupplementCommand(journal,{action:"save",product:{...p,label:{servingSize:1,servingUnit:"정",facts:[{name:"EPA",amount:200,unit:"mg",dailyValuePercent:null}]}}},app,now);
 journal=applySupplementCommand(journal,{action:"record",productId:p.id,date,slotId:"evening",status:"taken"},app,now);
 const original=JSON.stringify(journal),intake=supplementIntake(journal,app,date,"actual"),composition=productNutrientComposition(intake);
 assert.equal(intake.rows.length,1);assert.equal(intake.portions.length,2);assert.equal(intake.totals["epa|mg"],800);
 assert.equal(composition.totalMilligrams,1200);assert.equal(composition.included.find(e=>e.key==="epa|mg")?.includedAmount,200);
 assert.equal(JSON.stringify(journal),original);
 assert.equal(productNutrientComposition(supplementIntake(journal,app,"2026-11-10","actual")).entries.length,0);
});

test("기타 성분 묶음은 무게와 비율을 보존하며 같은 라벨의 별칭 중복은 분모에서 제외한다",()=>{
 const p=product({dose:"1",label:{servingSize:1,servingUnit:"정",facts:Array.from({length:8},(_,i)=>({name:`성분 ${i}`,amount:i+1,unit:"mg" as const,dailyValuePercent:null}))}});
 const composition=productNutrientComposition(supplementIntake({products:[p],records:[]},app,date,"plan")),slices=nutrientMassSlices(composition);
 assert.equal(slices.length,6);assert.equal(slices.at(-1)?.name,"기타 3종");assert.equal(slices.at(-1)?.amount,6);assert.ok(Math.abs(slices.reduce((sum,s)=>sum+s.percent,0)-100)<1e-9);
 const duplicate=product({dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"Vitamin C",amount:100,unit:"mg",dailyValuePercent:null},{name:"비타민 C",amount:100,unit:"mg",dailyValuePercent:null}]}});
 const result=productNutrientComposition(supplementIntake({products:[duplicate],records:[]},app,date,"plan"));
 assert.equal(result.totalMilligrams,0);assert.equal(result.entries.length,1);assert.equal(result.entries[0].percent,undefined);
});

test("제품별 비중은 같은 영양소·단위로 환산하고 다른 성분이나 미확인 제품을 분모에 섞지 않는다",()=>{
 const a=product({id:"a",dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"Vitamin C",amount:100,unit:"mg",dailyValuePercent:null},{name:"Vitamin D",amount:25,unit:"μg",dailyValuePercent:null}]}});
 const b=product({id:"b",dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"비타민 C",amount:0.1,unit:"g",dailyValuePercent:null}]}});
 const unknown=product({id:"unknown",dose:"1"});
 const intake=supplementIntake({products:[a,b,unknown],records:[]},app,date,"plan"),column=intake.columns.find(c=>nutrientKey(c)==="vitamin_c|mg")!;
 const composition=supplementComposition(intake,column);
 assert.equal(composition.total,200);assert.equal(composition.incomplete,true);
 assert.deepEqual(composition.contributions.map(c=>[c.id,c.amount,c.percent]),[["a",100,50],["b",100,50]]);
});

test("비중 차트도 실제 복용 당시의 성분·복용량을 사용하고 빈 날짜와 0은 빈 구성으로 남긴다",()=>{
 const p=product({id:"snapshot",dose:"2",label:{servingSize:2,servingUnit:"정",facts:[{name:"Vitamin C",amount:470,unit:"mg",dailyValuePercent:null},{name:"Zinc",amount:0,unit:"mg",dailyValuePercent:null}]}});
 let journal=applySupplementCommand({products:[p],records:[]},{action:"record",productId:p.id,date,slotId:p.slots[0].id,status:"taken",dose:"1"},app,now);
 journal=applySupplementCommand(journal,{action:"save",product:{...p,label:{...p.label!,facts:[{name:"Vitamin C",amount:999,unit:"mg",dailyValuePercent:null}]}}},app,now);
 const actual=supplementIntake(journal,app,date,"actual"),c=actual.columns.find(c=>nutrientKey(c)==="vitamin_c|mg")!;
 assert.equal(supplementComposition(actual,c).total,235);
 assert.equal(supplementComposition(supplementIntake(journal,app,date,"plan"),c).total,999);
 assert.equal(supplementComposition(supplementIntake(journal,app,"2026-11-10","actual"),c).contributions.length,0);
 const zinc=actual.columns.find(c=>nutrientKey(c)==="zinc|mg")!;
 assert.deepEqual(supplementComposition(actual,zinc).contributions,[]);
 assert.equal(supplementComposition(actual,zinc).incomplete,false);
});

test("제품이 많아도 기타 묶음은 나머지 함량을 보존하고 구성비 합계가 100%다",()=>{
 const products=Array.from({length:8},(_,i)=>product({id:`p${i}`,dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"Vitamin C",amount:(i+1)*10,unit:"mg",dailyValuePercent:null}]}}));
 const intake=supplementIntake({products,records:[]},app,date,"plan"),composition=supplementComposition(intake,intake.columns[0]),slices=compositionSlices(composition);
 assert.equal(slices.length,6);assert.equal(slices.at(-1)?.name,"기타 3개 제품");assert.equal(slices.at(-1)?.amount,60);
 assert.equal(slices.reduce((sum,s)=>sum+s.amount,0),composition.total);assert.ok(Math.abs(slices.reduce((sum,s)=>sum+s.percent,0)-100)<1e-9);
});

test("확인한 성분표는 표시량을 기본 적용하고 조회 모드에서 미표기·미확인을 대시로 표시한다",()=>{
  const known=product({id:"known",name:"조회 성공",dose:"",label:{servingSize:1,servingUnit:"정",facts:[{name:"비타민 C",amount:100,unit:"mg",dailyValuePercent:null}]}});
  const unknown=product({id:"unknown",name:"조회 실패",label:undefined});
  const journal={products:[known,unknown],records:[]};
  const result=supplementIntake(journal,app,date,"plan");
  assert.equal(result.rows[0].unconfirmed,false);assert.equal(result.rows[0].doseUnknown,false);assert.equal(result.rows[0].amounts["vitamin_c|mg"],100);
  assert.equal(result.rows[1].unconfirmed,true);assert.ok(result.columns.some(c=>c.name==="비타민 A"));
  const html=renderToStaticMarkup(<SupplementIntakeTable journal={journal} app={app} onSaveProduct={async()=>{}} onEditProduct={()=>{}}/>);
  assert.match(html,/<td[^>]*>-<\/td>/);
  assert.match(html,/aria-label="조회 실패 영양소 수정"/);
  assert.doesNotMatch(html,/직접 입력"[^>]*value=""/);
  assert.doesNotMatch(html,/>입력 저장<|>계산용 개수 변경</);
  assert.doesNotMatch(html,/aria-label="조회 성공 비타민 A/);
});

test("직접 입력은 0과 빈칸을 구분해 저장하고 복용 개수·횟수로 합산하며 과거 성분표를 보존한다",()=>{
  const p=product({label:undefined,dose:"2"});
  const edited=updateManualSupplementLabel(p,{"비타민 C|mg":"100","아연|mg":"0"},"스쿱","2");
  assert.equal(edited.label?.source,"manual");assert.equal(edited.label?.partial,true);
  let journal=applySupplementCommand(emptySupplementJournal(),{action:"save",product:edited},app,now);
  const result=supplementIntake(journal,app,date,"plan");assert.equal(result.totals["vitamin_c|mg"],200);assert.equal(result.totals["zinc|mg"],0);assert.equal(result.totals["vitamin_a|μg RAE"],undefined);
  journal=applySupplementCommand(journal,{action:"record",productId:p.id,date,slotId:p.slots[0].id,status:"taken"},app,now);
  const snapshot=structuredClone(journal.records[0].snapshot);
  const cleared=updateManualSupplementLabel(edited,{"비타민 C|mg":""},"정","1");
  journal=applySupplementCommand(journal,{action:"save",product:cleared},app,now);
  assert.deepEqual(journal.records[0].snapshot,snapshot);assert.equal(journal.products[0].label?.facts.length,1);
  assert.equal(journal.products[0].label?.servingUnit,"스쿱");
  for(const value of ["-1","NaN","Infinity","abc"]){assert.throws(()=>updateManualSupplementLabel(p,{"비타민 C|mg":value},"정","1"));}
  const imported=product({label:{servingSize:1,servingUnit:"정",partial:true,facts:[{name:"비타민 C",amount:100,unit:"mg",dailyValuePercent:null}]}});
  assert.throws(()=>updateManualSupplementLabel(imported,{"비타민 C|mg":"999"},"정","1"));
  assert.equal(updateManualSupplementLabel(imported,{"아연|mg":"10"},"정","1").label?.facts.length,2);
});
test("사진 성분표는 제공량과 단위를 가져오고 확인되지 않은 행을 표시한다",()=>{
  const url="https://kr.iherb.com/pr/example/1234";
  const result=parseSupplementPhoto(`Supplement Facts
Serving Size: 2 Scoops (20 g)
Servings Per Container 30
Amount Per Serving % Daily Value
Magnesium (as citrate) 100 mg 24%
Vitamin D3 25 mcg 125%
Protein 12 g
L-leucine amount unavailable
Other Ingredients: Natural flavor`,url);
  assert.ok(result);
  assert.equal(result.label.productId,"1234");
  assert.equal(result.label.servingUnit,"스쿱");
  assert.equal(result.label.servingSize,2);
  assert.equal(result.label.partial,true);
  assert.equal(result.omitted,1);
  assert.deepEqual(result.label.facts.map(f=>[f.name,f.amount,f.unit]),[
    ["마그네슘",100,"mg"],["비타민 D3",25,"μg"],["Protein",12,"g"],
  ]);
  assert.equal(parseSupplementPhoto("Vitamin D3 25 mcg 125%",url),null);
});
test("1일 섭취표는 제공량을 환산하고 계획과 실제 복용을 구분한다",()=>{
  const url="https://kr.iherb.com/pr/example/137715",label=lookupSupplementLabel(url)!.label;
  const p=product({url,label,dose:"1",slots:[product().slots[0],{id:"evening",anchor:"fixed",time:"19:00",offset:0}]});
  assert.equal(servingCount("2",label),1);
  assert.equal(servingCount("1정",label),0.5);
  assert.equal(servingCount("1스쿱",label),null);
  assert.equal(servingCount("1.5",{...label,servingUnit:"스쿱",servingSize:1}),1.5);
  let journal=applySupplementCommand(emptySupplementJournal(),{action:"save",product:p},app,now);
  journal=applySupplementCommand(journal,{action:"record",productId:p.id,date,slotId:"morning",status:"taken"},app,now);
  journal=applySupplementCommand(journal,{action:"record",productId:p.id,date,slotId:"evening",status:"skipped"},app,now);
  assert.equal(supplementIntake(journal,app,date,"plan").totals["magnesium|mg"],100);
  assert.equal(supplementIntake(journal,app,date,"actual").totals["magnesium|mg"],50);
  const manual=product({id:"manual",dose:"1정",label:{servingSize:1,servingUnit:"정",facts:[{name:"마그네슘",amount:30,unit:"mg",dailyValuePercent:null}]}});
  journal=applySupplementCommand(journal,{action:"save",product:manual},app,now);
  assert.equal(supplementIntake(journal,app,date,"plan").totals["magnesium|mg"],130);
  journal=applySupplementCommand(journal,{action:"save",product:{...p,dose:""}},app,now);
  const planned=supplementIntake(journal,app,date,"plan");
  assert.equal(planned.totals["magnesium|mg"],230);
  assert.equal(planned.missingCount,0);
  assert.equal(supplementIntake(journal,app,date,"actual").totals["magnesium|mg"],50);
  assert.equal(intakeStatus({name:"마그네슘",unit:"mg"},30,true).level,"below");
  assert.equal(intakeStatus({name:"비타민 D3",unit:"μg"},101,false).level,"high");
});
test("확인된 iHerb 상품의 라벨 25개를 채우고 이름이 같은 다른 상품과 구분한다",()=>{
  const url="https://kr.iherb.com/pr/life-extension-two-per-day-multivitamin-120-tablets/137715?rcode=example";
  const imported=lookupSupplementLabel(url)!;
  assert.equal(imported.label.servingSize,2);
  assert.equal(imported.label.facts.length,25);
  assert.equal(imported.label.facts.find(row=>row.name==="비오틴(B7)")?.unit,"μg");
  const saved=applySupplementCommand(emptySupplementJournal(),{action:"save",product:product({url,label:imported.label})},app,now);
  assert.deepEqual(saved.products[0].label,imported.label);
  assert.match(renderToStaticMarkup(<SupplementProductDialog product={product({url,label:imported.label})} busy={false} onSave={async()=>{}} onClose={()=>{}}/>),/성분표 25개 가져옴/);
  assert.equal(lookupSupplementLabel(url.replace("137715","86454")),null);
  const [goldC]=searchSupplementCatalog("Gold C 1000mg 240캡슐");
  assert.equal(goldC.label.servingUnit,"캡슐");
  assert.equal(goldC.label.facts[0].amount,1000);
  assert.equal(searchSupplementCatalog("Gold C 1000mg 60캡슐").length,0);
  const lutein=lookupSupplementLabel("https://kr.iherb.com/pr/i/95888");
  assert.equal(lutein?.label.servingUnit,"소프트젤");
  assert.deepEqual(searchSupplementCatalog("루테인 제아잔틴 60정")[0].label.facts.map(f=>f.amount),[20,1]);
  assert.equal(lookupSupplementLabel("https://kr.iherb.com/pr/i/94824"),null);
  for(const [id,count] of [["71026",1],["71031",15],["136132",11]] as const){
    const known=lookupSupplementLabel(`https://kr.iherb.com/pr/example/${id}`);
    assert.equal(known?.label.servingUnit,"스쿱");
    assert.equal(known?.label.facts.length,count);
  }
  assert.throws(()=>product({url:url.replace("137715","86454"),label:imported.label}));
});
test("제품 입력은 빈 폼으로 열리고 잘못된 주소·반복·시간은 거절한다",()=>{
  assert.match(renderToStaticMarkup(<SupplementProductDialog busy={false} onSave={async()=>{}} onClose={()=>{}}/>),/정확한 제품명/);
  for(const url of ["javascript:alert(1)","https://iherb.com.evil.example/pr/1","https://user@kr.iherb.com/pr/1","http://kr.iherb.com"])assert.equal(iherbUrlSchema.safeParse(url).success,false);
  assert.ok(iherbUrlSchema.safeParse("https://kr.iherb.com/pr/example/1").success);
  assert.throws(()=>product({weekdays:[1,1]}));assert.throws(()=>product({endDate:"2026-10-01"}));
});
test("복용은 같은 날짜·제품·시간에 하나이며 수정·취소가 다른 기록과 앱 상태를 변경하지 않는다",()=>{
  const before=JSON.stringify(app);let j=registered();
  const record={action:"record" as const,productId:"vitamin",date,slotId:"morning",status:"taken" as const};
  j=applySupplementCommand(j,record,app,now);j=applySupplementCommand(j,record,app,now);assert.equal(j.records.length,1);
  const snapshot=structuredClone(j.records[0].snapshot),recordedAt=j.records[0].recordedAt;
  j=applySupplementCommand(j,{action:"save",product:product({name:"수정된 제품",dose:"2캡슐",slots:[{id:"evening",anchor:"fixed",time:"19:00",offset:0}]})},app,now);
  assert.deepEqual(j.records[0].snapshot,snapshot);assert.equal(j.records[0].recordedAt,recordedAt);
  j=applySupplementCommand(j,{action:"archive",productId:"vitamin",active:false},app,now);
  assert.equal(supplementOccurrences(j,date,app).length,1);assert.equal(supplementOccurrences(j,date,app)[0].product.name,"등록 제품");
  j=applySupplementCommand(j,{...record,status:"unknown"},app,now);assert.equal(j.records[0].actualAt,null);assert.equal(j.records[0].dose,"");
  j=applySupplementCommand(j,{action:"clear",recordId:j.records[0].id},app,now);assert.equal(j.records.length,0);assert.equal(JSON.stringify(app),before);
});
test("미래·오래된 기록을 거절하고 과거 복용에는 실제 시각을 받는다",()=>{
  const j=registered(),r={action:"record" as const,productId:"vitamin",slotId:"morning",status:"taken" as const};
  assert.throws(()=>applySupplementCommand(j,{...r,date:"2026-11-10"},app,now));
  assert.throws(()=>applySupplementCommand(j,{...r,date:"2026-07-01"},app,now));
  assert.throws(()=>applySupplementCommand(j,{...r,date:"2026-11-08"},app,now));
  assert.throws(()=>applySupplementCommand(j,{...r,date,actualAt:"2026-11-10T00:00:00Z"},app,now));
  const past=applySupplementCommand(j,{...r,date:"2026-11-08",actualAt:"2026-11-08T00:00:00Z"},app,now);assert.equal(past.records.length,1);
  const skipped=applySupplementCommand(j,{...r,date,status:"skipped"},app,now);assert.equal(skipped.records[0].actualAt,null);
});
test("KST 식사·운동·취침 기준과 자정 이동, 반복 요일을 반영한다",()=>{
  const p=product(),s={id:"night",anchor:"bed" as const,time:"23:30",offset:120};
  const a={...app,schedule:{...defaultSchedule,bed:"23:30",breakfast:"08:00"}};
  assert.equal(supplementPlannedAt(p,s,date,a),"2026-11-09T16:30:00.000Z");
  assert.equal(supplementPlannedAt(p,{...s,anchor:"breakfast",offset:30},date,a),"2026-11-08T23:30:00.000Z");
  assert.equal(supplementOccurrences({products:[product({weekdays:[2]})],records:[]},date,app).length,0);
});
test("저장된 알레르기·유당·식단 정보는 질문 없이 단백질 검색에 반영된다",()=>{
  const a={...app,nutrition:{...emptyNutritionProfile(),allergens:["milk" as const,"soy" as const]}};
  assert.equal(supplementIngredientQuery("protein","whey protein",a),"rice protein");
  assert.equal(supplementIngredientQuery("protein","whey protein",{...app,nutrition:{...emptyNutritionProfile(),lactose:"discomfort"}}),"whey protein isolate lactose free");
});
test("계정 API는 인증·동일출처·충돌·사용자 입력과 서버 오류를 구분한다",async()=>{
  let result={journal:registered(),revision:1};let owner="";
  const repository:SupplementRepository={read:async u=>{owner=u;return result;},mutate:async(u,r,apply)=>{owner=u;if(r!==result.revision)return null;result={journal:apply(result.journal,app),revision:r+1};return result;}};
  const h=createSupplementHandlers(async()=>"account-A",repository,()=>now),anon=createSupplementHandlers(async()=>null,repository,()=>now);
  assert.equal((await anon.GET()).status,401);assert.equal((await h.GET()).headers.get("cache-control"),"private, no-store");assert.equal(owner,"account-A");
  const req=(revision:number,date:string,origin="https://routine.test")=>new Request("https://routine.test/api/supplements",{method:"POST",headers:{origin},body:JSON.stringify({revision,command:{action:"record",productId:"vitamin",date,slotId:"morning",status:"taken"}})});
  assert.equal((await h.POST(req(1,date,"https://evil.test"))).status,403);assert.equal((await h.POST(req(0,date))).status,409);
  assert.equal((await h.POST(req(1,"2026-11-10"))).status,400);assert.equal((await h.POST(req(1,date))).status,200);assert.equal(result.journal.records.length,1);
  const failed=createSupplementHandlers(async()=>"account-A",{...repository,mutate:async()=>{throw Error("database down");}});assert.equal((await failed.POST(req(2,date))).status,503);
});
test("오늘 체크는 미래에 복용을 기록할 수 없고 등록·추천을 복용 완료로 취급하지 않는다",()=>{
  const store={journal:registered(),busy:false,loading:false,error:"",revision:1,reload:async()=>{},mutate:async()=>{},clear:()=>{}} satisfies SupplementStore;
  const html=renderToStaticMarkup(<SupplementChecks app={app} store={store} date="2099-11-09"/>);
  assert.match(html,/미리보기/);assert.match(html,/disabled=""/);assert.match(html,/0\/1/);
});

 test("KDRI 상한 비율의 경계와 DV를 구분하고 실제 B6 초과를 유지한다",()=>{
  for(const [percent,level] of [[0,"below"],[50,"below"],[89.9,"below"],[90,"near"],[99.9,"near"],[100,"at"],[100.1,"high"],[200,"high"]] as const){
    const status=intakeStatus({name:"비타민 C",unit:"mg"},2000*percent/100,false);assert.equal(status.level,level,String(percent));assert.ok(Math.abs(status.percent!-percent)<.00001);
  }
  assert.equal(intakeStatus({name:"Vitamin C",unit:"g"},1.47,true).percent,73.5);
  assert.equal(intakeStatus({name:"비타민 C",unit:"mg"},1470,false).level,"below");
  assert.equal(intakeStatus({name:"비타민 B6",unit:"mg"},75,false).level,"high");
  assert.equal(intakeStatus({name:"Lutein",unit:"mg"},20,false).percent,undefined);
  assert.equal(intakeStatus({name:"비타민 D",unit:"μg"},101,false).level,"high");
  assert.equal(intakeStatus({name:"Calcium",unit:"mg"},650,false).percent,undefined);
 });
 test("KDRI 대상별 상한은 성별 연령 및 임신 수유의 미설정을 반영한다",()=>{
   const male:UpperTarget={age:"19-29",sex:"male",stage:"general"},female:UpperTarget={...male,sex:"female"};
   const ref=(name:string,t:UpperTarget)=>upperLimit({name,unit:"mg"},t).reference;
   for(const [name,m,f] of [["칼슘",3000,2500],["콜린",3000,2500],["몰리브데넘",650,500]] as const){assert.equal(ref(name,male),m);assert.equal(ref(name,female),f);}
   assert.equal(ref("칼슘",{...female,age:"30-49"}),2000);
   assert.equal(ref("몰리브데넘",{...female,age:"75+"}),450);
   assert.equal(ref("인",{...male,age:"75+"}),3000);
   assert.equal(ref("요오드",{...female,stage:"pregnant"}),undefined);
   assert.equal(ref("요오드",{...female,stage:"lactating"}),undefined);
   assert.equal(ref("인",{...female,stage:"pregnant"}),3000);
   assert.equal(ref("비타민 C",{...male,age:"15-18"}),1600);
   assert.equal(ref("마그네슘",{...male,age:"15-18"}),330);
   assert.equal(ref("비타민 B6",{...male,age:"15-18"}),45);
   assert.match(upperLimit({name:"칼슘",unit:"mg"}).text,/2,000~3,000/);
 });
 test("KDRI 상한의 형태 단위 급원을 보호하고 상한 미설정을 0이나 DV로 대체하지 않는다",()=>{
   for(const name of ["비타민 B1","비타민 B2","비타민 B12","비타민 K","칼륨","단백질","나트륨","크로뮴"]){const s=intakeStatus({name,unit:"mg"},999999,false);assert.equal(s.level,"unknown");assert.equal(s.reference,undefined);}
   for(const [name,unit] of [["비타민 A","μg RAE"],["비타민 E","mg"],["엽산","μg DFE"],["비타민 B3","mg NE"],["비타민 D","IU"]])assert.equal(intakeStatus({name,unit},99999,false).percent,undefined);
   assert.equal(intakeStatus({name:"비타민 E",unit:"mg α-TE"},540,false).level,"at");
   assert.equal(intakeStatus({name:"Folic Acid",unit:"μg"},1001,false).level,"high");
   assert.equal(intakeStatus({name:"Magnesium",unit:"mg"},350,false).scope,"식품 외 급원");
   assert.equal(intakeStatus({name:"Copper",unit:"μg"},10000,false).level,"at");
   assert.match(upperLimit({name:"비타민 B3",unit:"mg NE"}).text,/35.*850/);
 });
 test("하루 안내와 제공량을 구분하고 고정 안내만 기본값으로 적용하며 분할할 수 없는 정제를 나누지 않는다",()=>{
  assert.equal(parseDailyLabelUse("Suggested Usage: Take 1 softgel daily, with food.","소프트젤"),1);
  for(const text of ["Take 1 or 2 softgels daily", "Take 1 softgel twice daily", "Take 1 softgel daily or as directed", "Children: Take 1 softgel daily", "Take 1 softgel daily. Take 2 softgels daily."])assert.equal(parseDailyLabelUse(text,"소프트젤"),undefined);
  const label={servingSize:2,servingUnit:"정" as const,facts:[{name:"비타민 C",amount:90,unit:"mg" as const,dailyValuePercent:null}]};
  assert.equal(labelDefaultDose(label),"2");assert.equal(labelDefaultDose({...label,dailyUnits:1}),"1");
  assert.equal(labelDefaultDose({...label,dailyUnits:1},2),"");assert.equal(labelDefaultDose({...label,dailyUnits:4},2),"2");
  const html=renderToStaticMarkup(<SupplementProductDialog product={product({dose:"",label})} busy={false} onSave={async()=>{}} onClose={()=>{}}/>);
  assert.match(html,/2정 · 시간대당/);assert.match(html,/표시량 변경/);assert.doesNotMatch(html,/계획한 1회 복용량/);
 });

 test("일부 누락 라벨도 확인된 성분의 비율은 표시하고 다른 미확인 제품이 있으면 그 성분의 합계만 보류한다",()=>{
  const column={name:"마그네슘",unit:"mg" as const};
  const p=product({dose:"",label:{servingSize:2,servingUnit:"소프트젤",partial:true,facts:[{name:"마그네슘",amount:250,unit:"mg",dailyValuePercent:null}]}});
  const one=supplementIntake({products:[p],records:[]},app,date,"plan");
  assert.equal(intakeColumnIncomplete(one.rows,column),false);assert.equal(intakeStatus(column,one.totals["magnesium|mg"],intakeColumnIncomplete(one.rows,column)).level,"below");
  const two=supplementIntake({products:[p,product({id:"unknown",label:undefined})],records:[]},app,date,"plan");assert.equal(intakeColumnIncomplete(two.rows,column),true);
 });

test("영문·한국어 기존 기록은 성분 ID와 환산 단위 기준으로 한 컬럼에 합산하며 원본을 보존한다",()=>{
  const a=product({id:"english",name:"영문 제품",dose:"1",label:{source:"dsld",servingSize:1,servingUnit:"스쿱",facts:[{name:"Protein",amount:27,unit:"g",dailyValuePercent:null},{name:"Calcium",amount:.13,unit:"g",dailyValuePercent:null}]}});
  const b=product({id:"korean",name:"한국어 제품",dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"단백질",amount:10,unit:"g",dailyValuePercent:null},{name:"칼슘",amount:100,unit:"mg",dailyValuePercent:null}]}});
  const journal={products:[a,b,product({id:"unknown-label",label:undefined})],records:[]},original=structuredClone(journal);
  const result=supplementIntake(journal,app,date,"plan");
  assert.equal(result.columns.filter(c=>c.name==="단백질").length,1);assert.equal(result.columns.filter(c=>c.name==="칼슘").length,1);
  assert.equal(result.totals["protein|g"],37);assert.equal(result.totals["calcium|mg"],230);assert.deepEqual(journal,original);
  const html=renderToStaticMarkup(<SupplementIntakeTable journal={journal} app={app}/>);
  assert.match(html,/단백질/);assert.doesNotMatch(html,/>Protein<|>Calcium</);
  assert.equal(canonicalNutrientKey({name:"Thiamine",unit:"mg"}),canonicalNutrientKey({name:"티아민(B1)",unit:"mg"}));
});
test("같은 제품 안의 별칭 중복은 두 번 더하지 않고 미확인으로 남기며 다른 영양 형태는 분리한다",()=>{
  const duplicate=product({dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"Calcium",unit:"mg",amount:100,dailyValuePercent:null},{name:"칼슘",unit:"mg",amount:100,dailyValuePercent:null}]}});
  const result=supplementIntake({products:[duplicate],records:[]},app,date,"plan");assert.equal(result.totals["calcium|mg"],undefined);assert.equal(result.rows[0].missing,true);
  assert.notEqual(canonicalNutrientKey({name:"Total Sugars",unit:"g"}),canonicalNutrientKey({name:"Added Sugars",unit:"g"}));
  assert.notEqual(canonicalNutrientKey({name:"Vitamin A",unit:"μg"}),canonicalNutrientKey({name:"Vitamin A",unit:"μg RAE"}));
  assert.notEqual(canonicalNutrientKey({name:"Folate",unit:"μg DFE"}),canonicalNutrientKey({name:"Folic Acid",unit:"μg"}));
  assert.equal(normalizedNutrient({name:"Vitamin D3",unit:"IU",amount:1000}).unit,"IU");
});
test("수동 수정은 기존 영어 항목과 환산 단위를 찾아 갱신하고 가져온 값은 별칭으로 덮어쓰지 않는다",()=>{
  const p=product({dose:"1",label:{source:"manual",partial:true,servingSize:1,servingUnit:"정",facts:[{name:"Calcium",unit:"g",amount:.1,dailyValuePercent:null,manual:true}]}});
  const edited=updateManualSupplementLabel(p,{"calcium|mg":"150"},"정","1");assert.equal(edited.label?.facts.length,1);assert.equal(edited.label?.facts[0].amount,150);assert.equal(edited.label?.facts[0].unit,"mg");
  const imported=structuredClone(p);imported.label!.facts[0].manual=false;
  assert.throws(()=>updateManualSupplementLabel(imported,{"calcium|mg":"200"},"정","1"));
  const unknown=updateManualSupplementLabel(product({dose:"1"}),{[canonicalNutrientKey({name:"Example compound",unit:"mg"})]:"2"},"정","1");
  assert.equal(canonicalNutrientKey(unknown.label!.facts[0]),canonicalNutrientKey({name:"Example compound",unit:"mg"}));
});
test("과거 실제 복용의 영문·한국어 스냅샷도 통합 표시하되 원본 스냅샷은 변경하지 않는다",()=>{
  let journal=registered();journal.products[0]=product({dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"Protein",amount:27,unit:"g",dailyValuePercent:null}]}});
  journal=applySupplementCommand(journal,{action:"record",productId:"vitamin",date,slotId:"morning",status:"taken"},app,now);
  const snapshot=structuredClone(journal.records);
  const result=supplementIntake(journal,app,date,"actual");assert.equal(result.totals["protein|g"],27);assert.equal(result.columns[0].name,"단백질");assert.deepEqual(journal.records,snapshot);
});

test("미확인 제품이 있어도 확인된 합계의 비율 색상을 유지하고 미확인 안내를 별도로 표시한다",()=>{
  for(const amount of [0,30,54,63,81,86,1470]){
    const partial=intakeStatus({name:"비타민 C",unit:"mg"},amount,true),complete=intakeStatus({name:"비타민 C",unit:"mg"},amount,false);
    assert.equal(partial.level,complete.level);assert.equal(partial.incomplete,true);assert.equal(partial.percent,complete.percent);
  }
  assert.equal(intakeStatus({name:"비타민 C",unit:"mg"},undefined,true).level,"unknown");
  const known=product({id:"known",dose:"1",label:{servingSize:1,servingUnit:"정",facts:[{name:"비타민 C",unit:"mg",amount:1470,dailyValuePercent:null}]}});
  const html=renderToStaticMarkup(<SupplementIntakeTable journal={{products:[known,product({id:"unknown"})],records:[]}} app={app}/>);
  assert.match(html,/한국 상한 미만 · 미국 상한 미만/);assert.match(html,/일부 미확인 · 최종 합계 미확정/);assert.match(html,/≥ 1,470/);
});

test("요약표 성인 공통 상한 및 니아신 형태별 수치를 원문과 대조한다",()=>{
  for(const [name,amount,unit] of [["비타민 A",3000,"μg RAE"],["비타민 C",2000,"mg"],["비타민 D",100,"μg"],["비타민 E",540,"mg α-TE"],["비타민 B6",50,"mg"],["Folic Acid",1000,"μg"],["마그네슘",350,"mg"],["철분",45,"mg"],["아연",35,"mg"],["구리",10,"mg"],["불소",10,"mg"],["망간",11,"mg"],["요오드",2400,"μg"],["셀레늄",400,"μg"]] as const){const limit=upperLimit({name,unit});assert.equal(limit.reference,amount,name);assert.equal(limit.unit,unit,name);}
  assert.equal(upperLimit({name:"비타민 B3",unit:"mg NE"},{age:"15-18",sex:"all",stage:"general"}).text,"니코틴산 30 / 니코틴아미드 650 mg");
  const maternal={age:"15-18",sex:"female",stage:"pregnant"} as const;
  assert.match(intakeStatus({name:"비타민 B3",unit:"mg NE"},10,false,maternal).label,/개별 확인/);
});

test("한미 상한 판정을 독립 표시하고 한국 경고 색상을 유지한다",()=>{
 const b6=bilateralUpperStatus({name:"Vitamin B6",unit:"mg"},75,false);
 assert.equal(b6.label,"한국 상한 초과 · 미국 상한 미만");assert.equal(b6.level,"high");
 assert.equal(bilateralUpperStatus({name:"Iodine",unit:"μg"},1500,false).label,"한국 상한 미만 · 미국 상한 초과");
 assert.equal(bilateralUpperStatus({name:"Vitamin C",unit:"mg"},2000,false).label,"한국 상한 도달 · 미국 상한 도달");
 assert.equal(usUpperStatus({name:"Vitamin B6",unit:"mg"},75,{age:"15-18",sex:"all",stage:"general"}).label,"미국 연령별 기준 확인 필요");
 assert.equal(usUpperStatus({name:"Vitamin D",unit:"IU"},4000).label,"미국 단위 확인 필요");
});

test("상품 제거는 미래 계획에서 제외하되 복용 기록과 실제 합계 스냅샷을 유지한다",()=>{
 let j=registered();j=applySupplementCommand(j,{action:"record",productId:"vitamin",date,slotId:"morning",status:"taken"},app,now);
 const records=structuredClone(j.records);const removed=applySupplementCommand(j,{action:"remove",productId:"vitamin"},app,now);
 assert.equal(removed.products.length,0);assert.deepEqual(removed.records,records);
 assert.equal(supplementOccurrences(removed,"2026-11-10",app).length,0);
 assert.equal(supplementOccurrences(removed,date,app)[0].record?.snapshot.name,records[0].snapshot.name);
 const edit=renderToStaticMarkup(<SupplementProductDialog product={product()} busy={false} onSave={async()=>{}} onRemove={async()=>{}} onClose={()=>{}}/>);assert.match(edit,/상품 제거/);
 const create=renderToStaticMarkup(<SupplementProductDialog busy={false} onSave={async()=>{}} onClose={()=>{}}/>);assert.doesNotMatch(create,/상품 제거/);
});
