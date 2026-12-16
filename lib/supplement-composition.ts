import { intakeColumnIncomplete,nutrientKey,supplementIntake } from "./supplement-intake";

type Intake=ReturnType<typeof supplementIntake>;
type Column=Intake["columns"][number];

/** A composition is always one normalized nutrient and unit, never mixed nutrients. */
export function supplementComposition(intake:Intake,column:Column){
 const key=nutrientKey(column);
 const contributions=intake.rows.flatMap(row=>{
  const amount=row.amounts[key];
  return Number.isFinite(amount)&&amount>0?[{id:row.id,name:row.name,amount}]:[];
 }).sort((a,b)=>b.amount-a.amount||a.id.localeCompare(b.id));
 const total=contributions.reduce((sum,row)=>sum+row.amount,0);
 return {key,total,incomplete:intakeColumnIncomplete(intake.rows,column),contributions:contributions.map(row=>({...row,percent:total>0?row.amount/total*100:0}))};
}

const colors=["#6086bd","#a286bd","#5f9e99","#c99859","#bc8498","#83994e","#828eb2"];
export function supplementProductColor(id:string){
 let hash=0;for(const char of id)hash=(Math.imul(hash,31)+char.charCodeAt(0))|0;
 return colors[(hash>>>0)%colors.length];
}

export function compositionSlices(composition:ReturnType<typeof supplementComposition>){
 const visible=composition.contributions.slice(0,5).map(row=>({...row,color:supplementProductColor(row.id)}));
 const remaining=composition.contributions.slice(5),amount=remaining.reduce((sum,row)=>sum+row.amount,0);
 if(remaining.length)visible.push({id:"composition-other",name:`기타 ${remaining.length}개 제품`,amount,percent:amount/composition.total*100,color:"#a6b2bf"});
 return visible;
}
