"use client";
import { useState } from "react";
import { CalendarDays, CheckCheck, PawPrint, ArrowRight } from "lucide-react";

const steps=[
  {title:"일정·To-do 정리",icon:CalendarDays,heading:"오늘 To-do 하나부터 담아보세요",body:"시간이 정해졌다면 일정으로, 아직 정해지지 않았다면 To-do로 적어요. 매주 같은 일정은 반복 기간을 정해 재사용할 수 있어요.",example:"예: 수업은 매주 반복 · 과제는 To-do로 추가",action:"계획 세우기"},
  {title:"실천 확인",icon:CheckCheck,heading:"실제로 한 시간을 확인해요",body:"실천 체크에서 일정을 누르고 ‘예정대로 했어요’를 선택하거나 실제 시간을 수정해요. 체크만 저장하면 완료 표시는 남지만, 분석과 강아지 성장에는 아직 반영되지 않아요.",example:"체크 완료 · 시간 미확인 → 실제 시간 확인 → 실천 반영 완료",action:"실천 체크 열기"},
  {title:"강아지와 성장",icon:PawPrint,heading:"내 실천이 만든 변화를 만나보세요",body:"강아지와 함께 시작하면 실제로 확인한 활동에 맞춰 체력·스트레스와 반짝 지혜·튼튼 파워가 달라져요. 휴식도 소중한 기록이에요. 강아지 입양은 선택이에요.",example:"게임 속 수치예요. 실제 건강·체력·지능을 평가하지 않아요. 성장에는 활동별 규칙과 하루 한도가 있어요.",action:"강아지 만나기"}
];
export function FirstStepsGuide({onPlan,onChecks,onPet,onSkip}:{onPlan:()=>void;onChecks:()=>void;onPet:()=>void;onSkip:()=>void}){
  const [step,setStep]=useState(0),item=steps[step],Icon=item.icon;
  return <div className="first-steps-guide"><p>일정과 To-do를 정리하고, 실천하며 강아지와 함께 성장해요.</p>
    <div className="first-steps-nav" role="group" aria-label="처음 사용 안내 단계">{steps.map((s,i)=><button type="button" key={s.title} aria-pressed={step===i} onClick={()=>setStep(i)}><span>{i+1}</span>{s.title}</button>)}</div>
    <section className="first-steps-card" aria-live="polite"><Icon size={28} aria-hidden="true"/><h3>{item.heading}</h3><p>{item.body}</p><small>{item.example}</small></section>
    <div className="first-steps-actions"><button type="button" className="button primary" onClick={[onPlan,onChecks,onPet][step]}>{item.action}<ArrowRight size={16}/></button>{step<2&&<button type="button" className="button secondary" onClick={()=>setStep(step+1)}>다음 안내</button>}</div>
    <button type="button" className="text-link" onClick={onSkip}>안내를 닫고 계획부터 시작</button><p className="first-steps-return">상단 ‘서비스 안내’에서 언제든 다시 볼 수 있어요. 이 안내는 기록과 성장 수치를 바꾸지 않아요.</p>
  </div>;
}
