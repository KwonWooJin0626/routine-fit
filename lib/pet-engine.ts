import { localDate } from "./model";
import { initialPetStats,PET_SLEEP_FULLNESS_DECAY_PER_MINUTE,PET_FULLNESS_DECAY_PER_HOUR,PET_IDLE_STAMINA_PER_HOUR,PET_IDLE_STRESS_PER_HOUR,PET_IDLE_RECOVERY_MINUTES_PER_DAY,type EffectType,type PetDocument,type PetEffect,type PetExecution,type PetStats,type PetView } from "./pet-model";
import { executionSegments } from "./pet-execution";
import { petHygiene } from "./pet-hygiene";
import { newPetCare,petCareView,PET_ITEMS } from "./pet-care";
import { PET_SLEEP_STAMINA_PER_HOUR,PET_SLEEP_RECOVERY_MINUTES_PER_DAY,PET_SLEEP_FULL_RATE_MINUTES,PET_SLEEP_EXTRA_STAMINA_PER_HOUR } from "./pet-model";

const MINUTE=60000,DAY=86400000;
export const petActivityRates:Record<EffectType,readonly [stamina:number,stress:number,learningXP:number,fitnessXP:number]>={study:[-3,5,5,0],work:[-4,8,4,0],exercise:[-8,5,0,6],growth:[-2,2,4,0],social:[-3,-3,0,0],sleep:[PET_SLEEP_STAMINA_PER_HOUR/2,-2,0,0],rest:[4,-2,0,0],leisure:[2,-1.5,0,0],none:[0,0,0,0],meal:[0,0,0,0],commute:[-2,2,0,0]};
export function petGrowthRates(r:PetExecution):[number,number]{
  if(r.growthKind==="task")return [6,0];
  if(r.growthKind==="reading")return [4,0];
  if(r.growthKind==="walk")return [0,2];
  if(r.growthKind==="cardio")return [0,5];
  const rates=petActivityRates[r.type];
  const physical=r.burden?.actual?.physical??r.burden?.planned?.physical;
  // Only physically active work contributes; high mental burden never boosts XP.
  return [rates[2],r.type==="work"&&physical!==undefined&&physical>=3?3:rates[3]];
}
export const petIntensityFactors={light:.75,moderate:1,high:1.25} as const;
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const copy=(s:PetStats):PetStats=>({...s});
export function petBaseState(fullness:number,stress:number,stamina=100,maxStamina=100):"idle"|"tired"{return fullness<=30||stress>=80||stamina<=maxStamina*.25?"tired":"idle";}
export function sleepRecoveryPoints(minutes:number){return Math.min(minutes,PET_SLEEP_FULL_RATE_MINUTES)*PET_SLEEP_STAMINA_PER_HOUR/60+Math.max(0,Math.min(minutes,PET_SLEEP_RECOVERY_MINUTES_PER_DAY)-PET_SLEEP_FULL_RATE_MINUTES)*PET_SLEEP_EXTRA_STAMINA_PER_HOUR/60;}
function addGrowth(s:PetStats,fitness:number,learning:number){
  s.fitnessTotalXP+=fitness;s.learningTotalXP+=learning;s.fitnessXP+=fitness;s.learningXP+=learning;
  const grows=Math.floor((s.fitnessXP+1e-9)/50);s.fitnessXP=Math.max(0,s.fitnessXP-grows*50);s.maxStamina=Math.min(150,s.maxStamina+grows*5);
  while(s.learningXP+1e-9>=100+20*(s.learningLevel-1)){s.learningXP=Math.max(0,s.learningXP-(100+20*(s.learningLevel-1)));s.learningLevel++;}
}
export function calculatePet(doc:PetDocument,now=new Date()):PetView&{lastEvidenceAt:string}{
  const at=Math.max(new Date(doc.seed.at).getTime(),now.getTime()),begin=new Date(doc.seed.at).getTime(),s=copy(doc.seed.stats);
  let lastEvidence=new Date(doc.seed.lastEvidenceAt).getTime();
  const records=doc.records.filter(r=>!r.cancelled&&new Date(r.end).getTime()>=begin&&new Date(r.start).getTime()<at+1).sort((a,b)=>a.end.localeCompare(b.end)||a.id.localeCompare(b.id));
  const segments=new Map(records.map(r=>[r.id,executionSegments(r)]));
  const snacks=(doc.care?.events??[]).filter(e=>e.kind==="feed"&&e.item&&e.item!=="soap"&&(Date.parse(e.at)>begin||begin===Date.parse(doc.adoptedAt)&&Date.parse(e.at)===begin)&&Date.parse(e.at)<=at);
  const points=new Set<number>([begin,at,...snacks.map(e=>Date.parse(e.at))]);
  for(const r of records){points.add(clamp(new Date(r.start).getTime(),begin,at));points.add(clamp(new Date(r.end).getTime(),begin,at));for(const pause of r.breaks??[]){points.add(clamp(Date.parse(pause.start),begin,at));points.add(clamp(Date.parse(pause.end),begin,at));}}
  let midnight=new Date(`${localDate(new Date(begin))}T00:00:00+09:00`).getTime()+DAY;
  while(midnight<at){points.add(midnight);midnight+=DAY;}
  const bounds=[...points].sort((a,b)=>a-b),fitnessByDate:Record<string,number>={},learningByDate:Record<string,number>={},growthMinutes=new Map<string,number>(),sleepByDate:Record<string,number>={...doc.seed.sleepMinutesByWakeDate},idleByDate:Record<string,number>={},effects=new Map<string,PetEffect>();
  function effect(r:PetExecution){let e=effects.get(r.id);if(!e){e={id:r.id,title:r.title,type:r.type,end:r.end,stamina:0,stress:0,fitnessXP:0,learningXP:0,requestedFitnessXP:0};effects.set(r.id,e);}return e;}
  for(const r of records.filter(r=>r.type==="sleep")){const key=localDate(new Date(r.end));sleepByDate[key]=(sleepByDate[key]??0)+segments.get(r.id)!.reduce((n,v)=>n+Math.max(0,Math.min(begin,v.end)-v.start)/MINUTE,0);}
  const appliedSnacks=new Set<string>(),appliedMeals=new Set<string>(),appliedFeelings=new Set<string>();
  function instantaneous(time:number){for(const r of records){if(new Date(r.end).getTime()!==time)continue;
    if(r.type==="meal"&&!appliedMeals.has(r.id)){const e=effect(r),old=s.stress;s.fullness=r.fullness??60;s.stress=clamp(s.stress-1,0,100);e.stress+=s.stress-old;e.fullness=s.fullness;lastEvidence=Math.max(lastEvidence,time);appliedMeals.add(r.id);}
    if(!appliedFeelings.has(r.id)&&r.feeling!=="same"){const old=s.stress;s.stress=clamp(s.stress+(r.feeling==="fresh"?-3:3),0,100);effect(r).stress+=s.stress-old;appliedFeelings.add(r.id);}
  }for(const e of snacks)if(Date.parse(e.at)===time&&!appliedSnacks.has(e.id)){const item=e.item! as "bone"|"meat"|"star";s.fullness=clamp(s.fullness+PET_ITEMS[item].fullness,0,100);appliedSnacks.add(e.id);}}
  instantaneous(begin);
  for(let i=1;i<bounds.length;i++){
    const from=bounds[i-1],until=bounds[i],minutes=(until-from)/MINUTE,date=localDate(new Date(from));
    const active=records.find(r=>r.type!=="meal"&&segments.get(r.id)!.some(s=>s.start<=from&&s.end>=until));
    if(active){
      const e=effect(active),rate=petActivityRates[active.type],factor=petIntensityFactors[active.intensity];
      const burdenFactor=(axis:"mental"|"physical")=>{
        const rating=active.burden?.actual?.[axis]??active.burden?.planned?.[axis];
        return rating===undefined?factor:(rating+2)/5;
      };
      let effective=minutes;
      let sleepGain=0;if(active.type==="sleep"){const wakeDate=localDate(new Date(active.end)),prior=sleepByDate[wakeDate]??0;effective=Math.min(minutes,Math.max(0,PET_SLEEP_RECOVERY_MINUTES_PER_DAY-prior));sleepGain=sleepRecoveryPoints(prior+minutes)-sleepRecoveryPoints(prior);sleepByDate[wakeDate]=prior+minutes;}
      const staminaBefore=s.stamina,stressBefore=s.stress;
      s.stamina=clamp(s.stamina+(active.type==="sleep"?sleepGain:rate[0]*effective/30*(rate[0]<0?burdenFactor("physical"):1)),0,s.maxStamina);
      s.stress=clamp(s.stress+rate[1]*effective/30*(rate[1]>0?burdenFactor("mental"):1),0,100);
      e.stamina+=s.stamina-staminaBefore;e.stress+=s.stress-stressBefore;
      const [learningRate,fitnessRate]=petGrowthRates(active),prior=growthMinutes.get(active.id)??0;
      const weighted=(m:number)=>Math.min(m,60)+Math.max(0,m-60)*.5;
      const growthTime=weighted(prior+minutes)-weighted(prior);growthMinutes.set(active.id,prior+minutes);
      const requested=fitnessRate*growthTime/30,fitness=Math.min(requested,Math.max(0,30-(fitnessByDate[date]??0))),learning=Math.min(learningRate*growthTime/30,Math.max(0,60-(learningByDate[date]??0)));
      learningByDate[date]=(learningByDate[date]??0)+learning;
      fitnessByDate[date]=(fitnessByDate[date]??0)+fitness;e.requestedFitnessXP+=requested;e.fitnessXP+=fitness;e.learningXP+=learning;
      addGrowth(s,fitness,learning);s.fullness=clamp(s.fullness-minutes*(active.type==="sleep"?PET_SLEEP_FULLNESS_DECAY_PER_MINUTE:PET_FULLNESS_DECAY_PER_HOUR/60),0,100);lastEvidence=until;
    }else{
      const autoMinutes=Math.max(0,Math.min(until,lastEvidence+DAY)-from)/MINUTE;
      const recoveryMinutes=Math.min(autoMinutes,Math.max(0,PET_IDLE_RECOVERY_MINUTES_PER_DAY-(idleByDate[date]??0)));
      idleByDate[date]=(idleByDate[date]??0)+recoveryMinutes;
      s.stamina=clamp(s.stamina+recoveryMinutes*PET_IDLE_STAMINA_PER_HOUR/60,0,s.maxStamina);s.stress=clamp(s.stress-recoveryMinutes*PET_IDLE_STRESS_PER_HOUR/60,0,100);s.fullness=clamp(s.fullness-autoMinutes*PET_FULLNESS_DECAY_PER_HOUR/60,0,100);
    }
    instantaneous(until);
  }
  const reasons=[s.stamina<=s.maxStamina*.25?"기록 기준 체력이 낮아요":"",s.fullness<=30?"포만감 기록이 낮아요":"",s.stress>=80?"기록 기준 스트레스가 높아요":""].filter(Boolean);
  return {profile:{name:doc.name,visible:doc.visible,reducedMotion:doc.reducedMotion,adoptedAt:doc.adoptedAt,archivedCount:doc.archivedCount},stats:s,hygiene:petHygiene(doc,now),care:petCareView(doc,now),
    baseState:petBaseState(s.fullness,s.stress,s.stamina,s.maxStamina),reasons,evaluatedAt:new Date(at).toISOString(),changes:[...effects.values()].sort((a,b)=>b.end.localeCompare(a.end)),todayFitnessXP:fitnessByDate[localDate(now)]??0,pausedByGap:at-lastEvidence>=DAY,lastEvidenceAt:new Date(lastEvidence).toISOString()};
}
export function newPetDocument(name:string,id:string,now:Date):PetDocument{const at=now.toISOString();return {version:1,ruleVersion:"2026-12-pet-v3",lifecycleId:id,adoptedAt:at,care:newPetCare(now),name,visible:true,reducedMotion:false,records:[],seed:{at,lastEvidenceAt:at,stats:initialPetStats()},archivedCount:0,receipts:[]};}
export function compactPet(doc:PetDocument,now:Date):PetDocument{
  const cutoff=new Date(`${localDate(new Date(now.getTime()-90*DAY))}T00:00:00+09:00`);
  if(cutoff.getTime()<=new Date(doc.seed.at).getTime())return {...doc,ruleVersion:"2026-12-pet-v3"};
  const seed=calculatePet(doc,cutoff),keep=doc.records.filter(r=>new Date(r.end)>cutoff),removed=doc.records.length-keep.length;
  const date=localDate(cutoff),sleepMinutesByWakeDate=Object.fromEntries(Object.entries(doc.seed.sleepMinutesByWakeDate??{}).filter(([d])=>d>=date));
  for(const r of doc.records.filter(r=>!r.cancelled&&r.type==="sleep"&&Date.parse(r.end)<=cutoff.getTime()&&localDate(new Date(r.end))>=date)){const d=localDate(new Date(r.end));sleepMinutesByWakeDate[d]=(sleepMinutesByWakeDate[d]??0)+executionSegments(r).reduce((n,s)=>n+(s.end-s.start)/MINUTE,0);}
  return {...doc,ruleVersion:"2026-12-pet-v3",records:keep,seed:{at:cutoff.toISOString(),lastEvidenceAt:seed.lastEvidenceAt,stats:seed.stats,...(Object.keys(sleepMinutesByWakeDate).length?{sleepMinutesByWakeDate}:{})},archivedCount:doc.archivedCount+removed};
}
