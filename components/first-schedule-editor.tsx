"use client";
import {useRef,useState} from "react";
import {firstScheduleBlock,type FirstScheduleDraft} from "@/lib/first-schedule";
import {plannerCategories,type PlannerBlock} from "@/lib/planner-model";
import {weekday,weekdayNames} from "@/lib/planner";
import {Input,Select} from "./forms";
import {PlannerEditorSurface,PlannerSaveFeedback} from "./planner-editor-surface";

export function FirstScheduleEditor({draft,onDraft,inline,busy,onClose,onSave}:{draft:FirstScheduleDraft;onDraft:(d:FirstScheduleDraft)=>void;inline:boolean;busy:boolean;onClose:()=>void;onSave:(b:PlannerBlock)=>Promise<void>}){
 const [error,setError]=useState(""),[working,setWorking]=useState(false),lock=useRef(false),id=useRef(crypto.randomUUID());
 const change=(patch:Partial<FirstScheduleDraft>)=>onDraft({...draft,...patch});
 const save=async()=>{if(busy||lock.current)return;lock.current=true;setWorking(true);setError("");try{await onSave(firstScheduleBlock(draft,id.current));}catch(e){setError(e instanceof Error&&"issues" in e?(e as unknown as {issues:{message:string}[]}).issues[0].message:(e as Error).message);}finally{lock.current=false;setWorking(false);}};
 const locked=busy||working;
 return <PlannerEditorSurface inline={inline} title="일정 등록하기" subtitle="시간이 정해진 일정 하나부터 담아보세요." onClose={()=>{if(!locked)onClose();}} footer={<><PlannerSaveFeedback error={error}/><div className="dialog-actions"><button type="button" className="button secondary" disabled={locked} onClick={onClose}>닫고 나중에 작성</button><button type="submit" form="first-schedule-form" className="button primary" disabled={locked}>{locked?"저장 중…":"일정 등록하기"}</button></div></>}>
  <form id="first-schedule-form" className="first-schedule-form" onSubmit={e=>{e.preventDefault();void save();}}>
   <fieldset disabled={locked}><div className="form-grid">
    <div className="form-span"><Input label="일정 이름" required value={draft.title} placeholder="예: 생화학 수업" onChange={title=>change({title:title.slice(0,60)})}/></div>
    <div className="form-span"><Input label="날짜" type="date" required value={draft.date} onChange={date=>change({date,...(/^\d{4}-\d{2}-\d{2}$/.test(date)&&!draft.repeat?{weekdays:[weekday(date)]}:{})})}/></div>
    <Input label="시작 시간" type="time" required value={draft.start} onChange={start=>change({start})}/><Input label="종료 시간" type="time" required value={draft.end} onChange={end=>change({end})}/>
    <div className="form-span"><Select label="활동 종류" value={draft.category} options={plannerCategories} onChange={category=>change({category:category as PlannerBlock["category"]})}/></div>
   </div>
   {draft.start&&draft.end&&draft.end<draft.start&&<p className="first-schedule-note">종료 시간은 다음 날이에요.</p>}
   <label className="check-choice"><input type="checkbox" checked={draft.repeat} onChange={e=>change({repeat:e.target.checked})}/>매주 반복하기 <small>기본은 이번 한 번이에요.</small></label>
   {draft.repeat&&<section className="first-schedule-repeat" aria-label="반복 설정"><div className="sp-weekdays" role="group" aria-label="반복 요일">{[1,2,3,4,5,6,0].map(day=><label key={day}><input type="checkbox" checked={draft.weekdays.includes(day)} onChange={e=>change({weekdays:e.target.checked?[...draft.weekdays,day]:draft.weekdays.filter(d=>d!==day)})}/>{weekdayNames[day]}</label>)}</div><label className="check-choice"><input type="checkbox" checked={draft.noEnd} onChange={e=>change({noEnd:e.target.checked})}/>종료일 없이 반복</label>{!draft.noEnd&&<Input label="반복 종료일" type="date" required value={draft.until} onChange={until=>change({until})}/>}<p>{draft.date}부터 선택한 요일에 등록해요.</p></section>}
   <details><summary>추가 설정 · 장소·메모·예상 부담</summary><Input label="장소 (선택)" value={draft.location} onChange={location=>change({location:location.slice(0,100)})}/><Input label="메모 (선택)" value={draft.task} onChange={task=>change({task:task.slice(0,300)})}/>{(["mental","physical"] as const).map(key=><Select key={key} label={key==="mental"?"예상 정신적 부담 (선택)":"예상 육체적 피로 (선택)"} value={draft[key]===null?"":String(draft[key])} options={{"":"아직 모르겠어요",1:"1 · 낮음",2:"2 · 조금",3:"3 · 보통",4:"4 · 높음",5:"5 · 매우 높음"}} onChange={value=>change({[key]:value?Number(value):null})}/>)}<p>선택하지 않은 부담은 미확인으로 보관해요.</p></details>
   <p className="first-schedule-note">시간이 아직 정해지지 않았다면 닫고 To-do에 담아도 좋아요. 작성 중 내용은 이 탭에서 이어 쓸 수 있어요.</p>
  </fieldset></form>
 </PlannerEditorSurface>;
}
