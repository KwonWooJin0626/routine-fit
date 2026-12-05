import test from "node:test";
import assert from "node:assert/strict";
import { plannerCategories,type PlannerBlock } from "../lib/planner-model";
import { plannerColorTokens,plannerSwatch } from "../lib/planner-colors";

function luminance(hex:string){return hex.slice(1).match(/../g)!.map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((sum,v,i)=>sum+v*[.2126,.7152,.0722][i],0);}
function contrast(a:string,b:string){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
const categories=Object.keys(plannerCategories) as PlannerBlock["category"][];

test("모든 기본 블록의 강조 단계는 일반 글자 4.5:1과 식별선 3:1 대비를 유지한다",()=>{
 for(const category of categories)for(const shade of [1,2,3]){
  const c=plannerColorTokens(category,shade);
  assert.ok(contrast(c.text,c.background)>=4.5,`${category}/${shade} title`);
  assert.ok(contrast(c.muted,c.background)>=4.5,`${category}/${shade} secondary`);
  assert.ok(contrast(c.accent,c.background)>=3,`${category}/${shade} category`);
  assert.ok(contrast("#ffffff",c.accent)>=3,`${category}/${shade} completion check`);
 }
});
test("사용자 색상 0~359도와 기존 강조 단계를 보존하며 흰 바탕에서도 읽을 수 있다",()=>{
 for(let hue=0;hue<360;hue++)for(const shade of [1,2,3]){
  const colors={study:hue},before=JSON.stringify(colors),c=plannerColorTokens("study",shade,colors),style=plannerSwatch("study",shade,colors) as Record<string,string|number>;
  assert.equal(style["--block-hue"],hue);assert.equal(JSON.stringify(colors),before);
  assert.ok(contrast(c.muted,c.background)>=4.5,`hue ${hue}/${shade}`);
  assert.ok(contrast(c.accent,c.background)>=3,`hue ${hue}/${shade}`);
 }
 assert.notDeepEqual(plannerColorTokens("study",2),plannerColorTokens("task",2));
});
