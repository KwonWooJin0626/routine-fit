"use client";
import type { RecommendationMemory } from "@/lib/recommendation-model";
import { useVisibleMinute } from "./use-visible-minute";
import { useDayRollover } from "./use-day-rollover";
import { useEffect,useLayoutEffect,useRef,useState,type ReactNode } from "react";
import { CalendarDays,ChevronLeft,ChevronRight,Plus,MapPin,Brain,Activity,Repeat2,Clock3,Trash2,Check,Link2,Palette,Redo2,Undo2,Folder,HelpCircle,X } from "lucide-react";
import { type AppState,type Schedule,localDate,toMinutes,toTime } from "@/lib/model";
import { emptyPlanner,plannerBlockSchema,plannerSchema,plannerCategories,type Planner,type PlannerBlock,type PlannerTemplate,type PlannerTodo } from "@/lib/planner-model";
import { addDate,weekday,mondayOf,weekdayNames,occursOn,blocksForDate,occurrencesInWindow,durationOf,validatePlanner,validatePlannerErrors,scheduleContext } from "@/lib/planner";
import { effectLabels,type EffectType,type PetExecution } from "@/lib/pet-model";
import { blockEffect } from "@/lib/pet-guidance";
import { initialCheckin } from "@/lib/model";
import { Dialog,Input,Select,Scale } from "./forms";
import { BlockRemovalDialog } from "./block-removal-dialog";
import { applyBlockRemoval,removalPlan,type RemovalPlan,type RemovalRequest,type RemovalTarget,type PlannerChange } from "@/lib/planner-removal";
import { BlockEditDialog } from "./block-edit-dialog";
import { applyBlockEdit } from "@/lib/planner-edit";
import { calendarRows } from "@/lib/planner-grid";
import { PlannerRoutineAction } from "./planner-routine-action";
import { RoutinePreviewDialog } from "./routine-preview-dialog";
import { applyPlannerStep,dropPlannerStep,emptyPlannerHistory,movePlannerStep,plannerStep,PlannerHistoryConflict,pushPlannerStep,todoStepLabel,type HistoryDirection } from "@/lib/planner-history";
import { useChapterScroll } from "./use-chapter-scroll";
import { recordOccurrence } from "@/lib/planner-progress";
import { BlockPlacementPanel, PlacementRanges } from "./block-placement-panel";
import { PlannerLibraryBlock } from "./planner-library-block";
import { changePlannerBlock, type PlacementRange } from "@/lib/planner-placement";

import { PlannerTodoEditor,PlannerTodos } from "./planner-todos";
import { PlannerMonthView } from "./planner-month-view";
import { PlannerCalendarBlocks,OverlapDialog } from "./planner-calendar-blocks";
import { calendarSegments,type CalendarSegment } from "@/lib/planner-overlap";
import { plannerSwatch as swatch,type CategoryColors } from "@/lib/planner-colors";
import { PlannerCategoryColors } from "./planner-category-colors";
import { toggleTodo } from "@/lib/planner-todos";
import { applyTimeEdit, plannerTimeExecution, plannerTimeRecord, timeEditConflicts, type TimeEdit, type TimeEditScope } from "@/lib/planner-time-edit";
import { usePlannerTimeDrag } from "./use-planner-time-drag";
import { PlannerActualBlocks } from "./planner-actual-blocks";
import { actualSegmentsForDate } from "@/lib/planner-actual";
import { PlannerEditorSurface,PlannerSaveFeedback } from "./planner-editor-surface";
import { PlannerTimeChangeDialog } from "./planner-time-change-dialog";
import {usePlannerViewport} from "./use-planner-viewport";
import {usePlannerWeekStart} from "./use-planner-week-start";
import {FirstScheduleEditor} from "./first-schedule-editor";
import {FirstScheduleGuide} from "./first-schedule-guide";
import {newFirstScheduleDraft,firstScheduleDate,firstScheduleOccurrence,firstScheduleEnded,type FirstScheduleDraft} from "@/lib/first-schedule";

export type PlannerMark="done"|"partial"|"skipped"|"clear"|"edit";
import { activeGoals } from "@/lib/time-growth";
import { useTimeGrowth } from "./time-growth-context";
type Seed={todo?:PlannerTodo;ranges?:PlacementRange[];date:string;start:string;end:string;category?:PlannerBlock["category"];template?:PlannerTemplate;block?:PlannerBlock};
const plannerViews={month:"월간",week:"주간",day:"하루"} as const;
type PlannerView=keyof typeof plannerViews;
const dateTitle=(date:string)=>new Intl.DateTimeFormat("ko-KR",{month:"long",day:"numeric",weekday:"long",timeZone:"UTC"}).format(new Date(`${date}T12:00Z`));

export function ScheduleWorkspace({firstDraft,onFirstDraft,startGuide=false,onGuideOpened,onPet,onQuickTodo,onEditActual,state,executionRecords,busy,onSave,onGenerate,onSettings,onRecord,onRecordTodo,onTodoChecked,recommendationMemory,dialogOpen=false,initialDate,onChecks}:{firstDraft?:FirstScheduleDraft|null;onFirstDraft?:(d:FirstScheduleDraft|null)=>void;startGuide?:boolean;onGuideOpened?:()=>void;onPet?:()=>void;onQuickTodo?:(date:string)=>void;onEditActual?:(record:PetExecution)=>void;state:AppState;executionRecords?:PetExecution[];initialDate?:string;onChecks?:(date:string)=>void;dialogOpen?:boolean;nutritionGuide?:(date:string)=>ReactNode;recommendationMemory?:RecommendationMemory;busy:boolean;onTodoChecked?:()=>void;onRecordTodo?:(todo:PlannerTodo,date:string)=>void;onRecord?:(b:PlannerBlock,date:string,status:PlannerMark)=>Promise<void>;onSave:(p:Planner,change?:PlannerChange)=>Promise<void>;onGenerate:()=>void;onSettings:()=>void}){
  const planner=state.planner??emptyPlanner(),today=localDate(),now=useVisibleMinute();
  const [localFirstDraft,setLocalFirstDraft]=useState<FirstScheduleDraft|null>(null),[firstOpen,setFirstOpen]=useState(false),[manualGuide,setManualGuide]=useState(false),[highlightId,setHighlightId]=useState<string|null>(null);
  const draft=firstDraft??localFirstDraft,setFirstDraft=onFirstDraft??setLocalFirstDraft,gettingStarted=planner.gettingStarted;
  useEffect(()=>{if(startGuide){setManualGuide(true);onGuideOpened?.();}},[startGuide,onGuideOpened]);
  useEffect(()=>{if(!highlightId)return;const timer=setTimeout(()=>setHighlightId(null),8000);return()=>clearTimeout(timer);},[highlightId]);
  const minute=now?(now.getUTCHours()*60+now.getUTCMinutes()+540)%1440:null;
  const [fullTime,setFullTime]=useState(false);
  const actualRecords=executionRecords??state.activityJournal?.records??[];
  const [weekdaysOnly,setWeekdaysOnly]=useState(false);
  useEffect(()=>{try{setWeekdaysOnly(localStorage.getItem("routine-fit-weekdays-only")==="true");}catch{/* Storage is optional. */}},[]);
  const chooseWeekdays=(value:boolean)=>{setWeekdaysOnly(value);try{localStorage.setItem("routine-fit-weekdays-only",String(value));}catch{/* Storage is optional. */}if(scroller.current)scroller.current.scrollLeft=0;};
  const [editorOpen,setEditorOpen]=useState(true);
  const [monthDisplay,setMonthDisplay]=useState({condensed:true,excludeFixed:false});
  const [showColors,setShowColors]=useState(false);
  const [libraryHelp,setLibraryHelp]=useState(false);
  const [drawerOpen,setDrawerOpen]=useState(false);
  const [desktopPanel,setDesktopPanel]=useState(false);
  const draftDirty=useRef(false);
  const discardDraft=()=>!draftDirty.current||window.confirm("저장하지 않은 변경이 있어요. 변경을 버리고 이동할까요?");
  useEffect(()=>{const query=window.matchMedia("(min-width:1000px)");const sync=()=>setDesktopPanel(query.matches);sync();query.addEventListener("change",sync);return()=>query.removeEventListener("change",sync);},[]);
  const drawerTrigger=useRef<HTMLButtonElement>(null);
  const drawerClose=useRef<HTMLButtonElement>(null);
  const closeDrawer=()=>{setDrawerOpen(false);requestAnimationFrame(()=>drawerTrigger.current?.focus({preventScroll:true}));};
  useEffect(()=>{if(!drawerOpen)return;drawerClose.current?.focus({preventScroll:true});
    const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"&&!document.querySelector("dialog[open],.sp-inline-editor")){setDrawerOpen(false);requestAnimationFrame(()=>drawerTrigger.current?.focus({preventScroll:true}));}};
    window.addEventListener("keydown",escape);return()=>window.removeEventListener("keydown",escape);
  },[drawerOpen]);
  const [mobilePanel,setMobilePanel]=useState<"calendar"|"todos">("calendar");
  const [sideTab,setSideTab]=useState<"todos"|"library">("library");
  const [overlapMemo,setOverlapMemo]=useState<{date:string;segment:CalendarSegment}|null>(null);
  const draggedTodoId=useRef<string|null>(null);
  const todoPointer=useRef<{id:string;x:number;y:number}|null>(null);
  const [selected,setSelected]=useState(initialDate??today),[mode,setMode]=useState<PlannerView>("month"),[filter,setFilter]=useState("all");
  const [todoEditor,setTodoEditor]=useState<{todo:PlannerTodo;date:string;quick?:boolean}|null>(null);
  useEffect(()=>{try{const saved=localStorage.getItem("routine-fit-plan-view");if(saved==="month"||saved==="week"||saved==="day")setMode(saved);else if(window.matchMedia("(max-width:700px)").matches)setMode("month");}catch{/* Browser storage is optional. */}},[]);
  const chooseMode=(value:PlannerView)=>{if(firstOpen)return;if(seed&&(busy||!discardDraft()))return;setSeed(null);draftDirty.current=false;setMode(value);setMobilePanel("calendar");setEditorOpen(value!=="month");try{localStorage.setItem("routine-fit-plan-view",value);}catch{/* Browser storage is optional. */}};
  const [seed,setSeed]=useState<Seed|null>(null),[notice,setNotice]=useState(""),[history,setHistory]=useState(emptyPlannerHistory);
  const [removal,setRemoval]=useState<{target:RemovalTarget;plan:RemovalPlan}|null>(null);
  const [editing,setEditing]=useState<RemovalTarget|null>(null);
  const [previewDate,setPreviewDate]=useState<string|null>(null);
  const [selection,setSelection]=useState<{date:string;start:number;end:number}|null>(null);
  const [dragTemplate,setDragTemplate]=useState<string|null>(null);
  const [placement,setPlacement]=useState<{category:PlannerBlock["category"];template?:PlannerTemplate;todo?:PlannerTodo;ranges:PlacementRange[]}|null>(null);
  const [timeEditing,setTimeEditing]=useState(false),[timeHint,setTimeHint]=useState("");
  const [timeDraft,setTimeDraft]=useState<{edit:TimeEdit;block:PlannerBlock}|null>(null),[timeSaving,setTimeSaving]=useState(false);
  useDayRollover(today,setSelected,dialogOpen||firstOpen||!!seed||!!placement||!!todoEditor||timeEditing);
  const timeSaveLock=useRef(false),historyLock=useRef(false);
  const compact=!fullTime&&!placement&&!timeEditing;
  const drag=useRef<{date:string;start:number}|null>(null),didDrag=useRef(false),scroller=useRef<HTMLDivElement>(null);
  const workspace = useRef<HTMLDivElement>(null);
  useChapterScroll(scroller, `${mode}:${compact}:${selected}:${editorOpen}`, { focusHeading: false });
  const week=Array.from({length:7},(_,n)=>addDate(mondayOf(selected),n)),dates=mode==="week"?(weekdaysOnly?week.slice(0,5):week):[selected];
  const gridRows=calendarRows(planner,selected,compact,actualRecords),gridHeight=gridRows.reduce((n,r)=>n+r.height,0);
  const gaps=gridRows.filter(r=>r.kind==="gap"),emptyWeek=compact&&!gridRows.some(r=>r.kind==="slot");
  const weekStart=mondayOf(selected);
  useEffect(()=>{setFullTime(false);},[mode,selected]);
  useEffect(()=>{setSelection(null);drag.current=null;didDrag.current=false;},[mode,compact,weekStart,selected]);
  usePlannerWeekStart(scroller,mode==="week"&&editorOpen&&week.includes(today)?selected:null,`${weekdaysOnly}`);
  const axisTime=(minute:number)=>minute===1440?"24:00":toTime(minute);
  const context=scheduleContext(state.schedule,planner,selected,initialCheckin(state.answers));
  const entries=blocksForDate(planner,selected),fixed=entries.filter(b=>b.kind==="fixed"),extras=entries.filter(b=>b.kind==="once");
  const occurrences=occurrencesInWindow(planner,selected);
  const doneCount=occurrences.filter(o=>planner.records?.some(r=>r.blockId===o.block.id&&r.date===o.date&&r.status==="done")).length;
  const mark=async(b:PlannerBlock,date:string,status:PlannerMark)=>{try{if(onRecord)await onRecord(b,date,status);else{if(status==="edit")return;const old=planner.records?.find(r=>r.blockId===b.id&&r.date===date);if(status==="clear"){if(old)await commit(recordOccurrence(planner,b,date,old.status,today));}else await commit(recordOccurrence(planner,b,date,status,today));}}catch(e){setNotice((e as Error).message);}};
  const commit=async(next:Planner,change?:PlannerChange)=>{setNotice("");const parsed=plannerSchema.safeParse(next);if(!parsed.success)throw new Error(parsed.error.issues[0].message);const conflicts=validatePlannerErrors(parsed.data);if(conflicts.length)throw new Error(conflicts.join("\n"));await onSave(parsed.data,change);return parsed.data;};
  const remember=(next:Planner,label:string,restoreDays=false)=>setHistory(h=>pushPlannerStep(h,plannerStep(planner,next,label,restoreDays?state.days:undefined)));
  // The notice is replaced by the next saved change, so the latest step is still the removal it names.
  const undoFromNotice=()=>void travelRef.current("undo",true);
  const timeDrag=usePlannerTimeDrag({planner,compact,disabled:busy||timeSaving||!!placement||!!seed||!!timeDraft||dialogOpen,
    context:`${mode}:${weekStart}:${selected}:${weekdaysOnly}`,scroller,onExpand:()=>setTimeEditing(true),onNotice:setTimeHint,onDrop:requestTimeEdit});
  const finishTimeEdit=()=>{timeDrag.cancel();setTimeEditing(false);setTimeDraft(null);};
  useEffect(()=>{if(timeEditing&&!timeDrag.selected&&!timeDraft&&!timeSaving)setTimeEditing(false);},[timeEditing,timeDrag.selected,timeDraft,timeSaving]);
  async function saveTimeEdit(edit:TimeEdit,scope:TimeEditScope,expected:PlannerBlock){
    if(timeSaveLock.current)throw new Error("변경 내용을 저장하고 있어요. 잠시 기다려주세요.");
    if(JSON.stringify(planner.blocks.find(b=>b.id===edit.blockId))!==JSON.stringify(expected))throw new Error("편집 중 일정이 변경됐어요. 취소한 뒤 다시 선택해주세요.");
    timeSaveLock.current=true;setTimeSaving(true);
    try{
      const next=applyTimeEdit(planner,edit,scope,()=>crypto.randomUUID());
      remember(await commit(next),`‘${expected.title}’ 시간 변경`,true);finishTimeEdit();
      setTimeHint(`${expected.title} · ${edit.targetDate} ${edit.start}–${edit.end==="00:00"?"24:00":edit.end}로 변경했어요.`);
    }finally{timeSaveLock.current=false;setTimeSaving(false);}
  }
  function requestTimeEdit(edit:TimeEdit){
    const block=planner.blocks.find(b=>b.id===edit.blockId);if(!block)return;
    try{
      const conflicts=timeEditConflicts(planner,edit,"date");
      if(block.kind==="fixed"||conflicts.length){setTimeDraft({edit,block});return;}
      void saveTimeEdit(edit,"date",block).catch(e=>{finishTimeEdit();setNotice(`변경을 저장하지 못해 원래 일정을 유지했어요. ${(e as Error).message}`);});
    }catch(e){setNotice((e as Error).message);}
  }
  const startNew=(value?:Partial<Seed>)=>{if(seed&&(busy||!discardDraft()))return;draftDirty.current=false;setNotice("");setPlacement(null);setSeed({date:selected,start:"09:00",end:"10:00",...value});};
  const beginPlacement=(category:PlannerBlock["category"],template?:PlannerTemplate,todo?:PlannerTodo)=>{
    setNotice("");setDrawerOpen(desktopPanel);setMobilePanel("calendar");setSeed(null);setMode("week");setEditorOpen(true);setFullTime(false);setPlacement({category,template,todo,ranges:[]});
    requestAnimationFrame(()=>{const heading=workspace.current?.querySelector<HTMLElement>("[data-placement-heading]");heading?.scrollIntoView({block:"start",behavior:"instant"});heading?.focus({preventScroll:true});});
  };
  const selectRange=(range:PlacementRange)=>{
    if(!placement){startNew(range);return;}
    if(range.start===range.end){setNotice("하루 전체를 하나의 블록으로 선택할 수 없어요. 24시간 미만으로 선택해주세요.");return;}
    if(placement.ranges.length>=30){setNotice("한 번에 최대 30개 시간대를 선택할 수 있어요.");return;}
    setNotice("");setPlacement(p=>p?{...p,ranges:[...p.ranges,range]}:p);
  };
  const confirmRemoval=async(target:RemovalTarget,request:RemovalRequest)=>{
    remember(await commit(applyBlockRemoval(planner,request),{remove:request,removed:target.item.title,onUndo:undoFromNotice}),`‘${target.item.title}’ 블록 제거`,true);
    setRemoval(null);
    if(target.kind==="block"){draftDirty.current=false;setSeed(null);}
  };
  // Ask only when there is a real choice; otherwise remove right away and offer undo.
  const requestRemoval=(target:RemovalTarget)=>{
    setNotice("");
    const plan=removalPlan(planner,target,today,(b,date)=>!!plannerTimeRecord(planner,b,date)||!!plannerTimeExecution(actualRecords,b,date));
    if(plan.all||(target.kind==="block"&&plan.one.templateIds.length))setRemoval({target,plan});
    else void confirmRemoval(target,plan.one).catch(e=>setNotice((e as Error).message));
  };
  const blockChange=(block:PlannerBlock,scope:"date"|"all",keep:boolean,ranges?:PlacementRange[])=>{
    const old=seed?.block,groupId=old?.groupId??old?.id??seed?.template?.groupId??seed?.template?.id??block.id;
    return changePlannerBlock(planner,block,{old,date:seed?.date??selected,scope,groupId,keep,ranges:seed?.ranges?ranges??seed.ranges:undefined},()=>crypto.randomUUID());
  };
  const saveBlock=async(block:PlannerBlock,scope:"date"|"all",keep:boolean,ranges?:PlacementRange[])=>{
    const next=blockChange(block,scope,keep,ranges);remember(await commit(next),`‘${block.title}’ 일정 ${seed?.block?"수정":"추가"}`);
    if(seed?.ranges)setSelected((ranges??seed.ranges)[0].date);else if(block.kind==="once")setSelected(block.date);
    setSeed(null);setPlacement(null);
  };
  const openBlock=(b:PlannerBlock,date:string)=>{if(seed&&(busy||!discardDraft()))return;draftDirty.current=false;setSelected(date);setNotice("");setSeed({date,start:b.start,end:b.end,block:b});};
  const addMonthTodo=(date:string|null,end?:string)=>{
    setNotice("");
    if(date)setSelected(date);
    const dates=date&&end&&date!==end?{period:{start:date,end}}:{todayDate:date??undefined};
    setTodoEditor({
      todo:{id:crypto.randomUUID(),title:"",status:"open",location:"",notes:"",checklist:[],...dates},
      date:date??selected,quick:true,
    });
  };
  const saveTodo=async(next:Planner,change?:PlannerChange)=>{const saved=await commit(next,change?.removed?{...change,onUndo:undoFromNotice}:change);remember(saved,todoStepLabel(planner,saved),true);};
  const completeTodo=(id:string)=>void commit(toggleTodo(planner,id)).then(saved=>remember(saved,todoStepLabel(planner,saved))).catch(e=>setNotice(e.message));
  const visibleOverlaps=mode==="month"?[]:dates.flatMap(date=>calendarSegments(planner,date).filter(s=>s.occurrences.length>1).map(segment=>({date,segment})));
  const point=(e:React.PointerEvent<HTMLDivElement>)=>Math.max(0,Math.min(47,Math.floor((e.clientY-e.currentTarget.getBoundingClientRect().top)/24)));
  const placeTemplate=(id:string,date:string,slot:number)=>{const template=planner.templates.find(t=>t.id===id);if(!template)return;const start=slot*30;startNew({date,start:toTime(start),end:toTime(start+durationOf(template)),template});setDragTemplate(null);};
  const placeTodo=(id:string,date:string,slot:number)=>{const todo=planner.todos?.find(t=>t.id===id);if(!todo)return;startNew({date,start:toTime(slot*30),end:toTime(slot*30+(todo.estimate?todo.estimate>720?90:todo.estimate:30)),todo,category:todo.category??"task"});todoPointer.current=null;};
  const dropTodoAt=(id:string,x:number,y:number)=>{
    if(busy||compact||placement)return;
    const column=document.elementFromPoint(x,y)?.closest<HTMLElement>(".sp-day-column");
    if(!column||!workspace.current?.contains(column)||!column.dataset.date)return;
    const slot=Math.max(0,Math.min(47,Math.floor((y-column.getBoundingClientRect().top)/24)));
    placeTodo(id,column.dataset.date,slot);
  };
  useEffect(()=>{
    // Pointer fallback also supports environments that do not deliver HTML drag/drop.
    const finish=(e:PointerEvent)=>{
      const source=todoPointer.current;todoPointer.current=null;
      if(!source||busy||compact||placement||Math.hypot(e.clientX-source.x,e.clientY-source.y)<8)return;
      const column=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>(".sp-day-column");
      if(!column||!workspace.current?.contains(column)||!column.dataset.date)return;
      const slot=Math.max(0,Math.min(47,Math.floor((e.clientY-column.getBoundingClientRect().top)/24)));
      placeTodo(source.id,column.dataset.date,slot);
    };
    const cancel=()=>{todoPointer.current=null;};
    const escape=(e:KeyboardEvent)=>{if(e.key==="Escape"){todoPointer.current=null;draggedTodoId.current=null;}};
    window.addEventListener("pointerup",finish);window.addEventListener("pointercancel",cancel);window.addEventListener("keydown",escape);
    return()=>{window.removeEventListener("pointerup",finish);window.removeEventListener("pointercancel",cancel);window.removeEventListener("keydown",escape);};
  },[planner,busy,compact,placement,selected]);
  const startFirst=()=>{
    if(busy||timeSaving||(seed&&!discardDraft()))return;
    setSeed(null);setPlacement(null);timeDrag.cancel();setTimeEditing(false);setDrawerOpen(false);setNotice("");
    if(!draft)setFirstDraft(newFirstScheduleDraft(selected));setFirstOpen(true);
  };
  const firstBlock=gettingStarted?.status==="registered"?planner.blocks.find(b=>b.id===gettingStarted.blockId):undefined;
  const firstOccurrence=firstBlock&&gettingStarted?.status==="registered"?(occursOn(firstBlock,gettingStarted.date)?gettingStarted.date:firstScheduleOccurrence(firstBlock)):undefined;
  const firstDate=firstOccurrence??selected;
  const firstExecution=firstBlock&&actualRecords.some(r=>!r.cancelled&&r.sources.some(source=>source.kind==="planner"&&source.id===firstBlock.id&&source.date===firstDate));
  const guidePhase=manualGuide||gettingStarted?.status==="active"?"welcome":firstExecution?"executed":"saved";
  const guideVisible=!firstOpen&&!seed&&!placement&&(manualGuide||gettingStarted?.status==="active"||(gettingStarted?.status==="registered"&&!gettingStarted.dismissed&&!!firstBlock&&!!firstOccurrence));
  const deferGuide=()=>{setManualGuide(false);if(gettingStarted?.status==="active")void commit({...planner,gettingStarted:{status:"deferred"}}).catch(e=>setNotice((e as Error).message));};
  const finishGuide=()=>{setManualGuide(false);if(gettingStarted?.status==="registered")void commit({...planner,gettingStarted:{...gettingStarted,dismissed:true}}).catch(e=>setNotice((e as Error).message));};
  const saveFirst=async(block:PlannerBlock)=>{
    const next=changePlannerBlock(planner,block,{date:block.date,scope:"all",groupId:block.id,keep:false},()=>crypto.randomUUID());
    remember(await commit(next),`‘${block.title}’ 일정 추가`);const displayDate=firstScheduleDate(block);setSelected(displayDate);setMode(desktopPanel?"week":"day");setEditorOpen(true);setFullTime(false);if(weekday(displayDate)===0||weekday(displayDate)===6)setWeekdaysOnly(false);
    setFirstOpen(false);setFirstDraft(null);setManualGuide(false);setHighlightId(block.id);
  };
  useEffect(()=>{if(!highlightId)return;const raf=requestAnimationFrame(()=>{const block=Array.from(workspace.current?.querySelectorAll<HTMLElement>(".sp-event[data-block-id]")??[]).find(node=>node.dataset.blockId===highlightId);if(block&&scroller.current){scroller.current.scrollTop=Math.max(0,parseFloat(block.style.top)-70);const rect=block.getBoundingClientRect();if(rect.top<70||rect.bottom>window.innerHeight-80)block.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});block.querySelector<HTMLButtonElement>(".sp-event-open")?.focus({preventScroll:true});}});return()=>cancelAnimationFrame(raf);},[highlightId,mode,selected]);
  usePlannerViewport(scroller,workspace,`${mode}:${compact}:${selected}:${editorOpen}:${firstOpen}:${guideVisible}:${!!placement}:${!!timeHint}:${desktopPanel}:${drawerOpen}`);
  const firstEditor=firstOpen&&draft?<FirstScheduleEditor draft={draft} onDraft={setFirstDraft} inline={desktopPanel} busy={busy} onClose={()=>setFirstOpen(false)} onSave={saveFirst}/>:null;
  const blockEditor=seed?<BlockEditor key={`${seed.block?.id??"new"}:${seed.date}:${seed.start}`} inline={desktopPanel} onDirtyChange={dirty=>{draftDirty.current=dirty;}} categoryColors={planner.categoryColors} todos={planner.todos??[]} previewWarnings={(b,scope,ranges)=>{try{const next=blockChange(b,scope,false,ranges);const affected=new Set(next.blocks.filter(x=>!planner.blocks.some(old=>old.id===x.id)||scope==="all"&&x.id===seed.block?.id).map(x=>x.id));return validatePlanner(next,affected);}catch{return [];}}} seed={seed} busy={busy} error={notice} onClose={()=>{if(!busy&&discardDraft()){draftDirty.current=false;setSeed(null);}}} onSave={saveBlock} onRemove={b=>requestRemoval({kind:"block",item:b,date:seed.date})} onEditAll={b=>{setEditing({kind:"block",item:b,date:seed.date});setSeed(null);}}/>:null;
  const undoStep=history.past.at(-1),redoStep=history.future.at(-1);
  const historyLocked=busy||timeSaving||firstOpen||dialogOpen||!!seed||!!placement||!!timeDraft||!!timeDrag.selected;
  const travel=async(direction:HistoryDirection,fromNotice=false)=>{
    const step=direction==="undo"?undoStep:redoStep;
    if(fromNotice&&historyLocked&&!busy)setNotice("열어 둔 편집을 마친 뒤 위쪽 되돌리기 버튼을 눌러 주세요.");
    if(!step||historyLocked||historyLock.current)return;
    historyLock.current=true;setTimeHint("");
    try{
      const recorded=new Set([...(planner.records??[]).map(r=>r.blockId),...actualRecords.filter(r=>!r.cancelled).flatMap(r=>r.sources.filter(x=>x.kind==="planner").map(x=>x.id))]);
      await commit(applyPlannerStep(planner,step,direction,recorded),{restorePlans:step.plans,message:`${direction==="undo"?"되돌렸어요":"다시 실행했어요"}: ${step.label}`});
      setHistory(h=>movePlannerStep(h,direction,state.days));
    }catch(e){
      if(e instanceof PlannerHistoryConflict){setHistory(h=>dropPlannerStep(h,direction));setNotice(`${step.label}: ${e.message} ${direction==="undo"?"되돌리지":"다시 실행하지"} 않았어요.`);}
      else setNotice((e as Error).message);
    }finally{historyLock.current=false;}
  };
  const travelRef=useRef(travel);
  useLayoutEffect(()=>{travelRef.current=travel;});
  useEffect(()=>{
    const shortcut=(e:KeyboardEvent)=>{
      if(!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing)return;
      const key=e.key.toLowerCase(),direction=key==="z"?e.shiftKey?"redo":"undo":key==="y"&&!e.shiftKey?"redo":null;
      if(!direction||document.querySelector("dialog[open]")||(e.target as HTMLElement|null)?.closest?.("input,textarea,select,[contenteditable=true]"))return;
      e.preventDefault();void travelRef.current(direction);
    };
    window.addEventListener("keydown",shortcut);return()=>window.removeEventListener("keydown",shortcut);
  },[]);
  const viewControls=<div className="sp-view-switch sp-main-view" role="group" aria-label="계획표 보기">
      {(Object.keys(plannerViews) as PlannerView[]).map(view=><button type="button" key={view} disabled={!!placement||firstOpen} aria-pressed={mode===view} onClick={()=>chooseMode(view)}>{plannerViews[view]}</button>)}
    </div>;
  const libraryAction=<button ref={drawerTrigger} type="button" className="button secondary" aria-label="꺼내쓰는 블록 · To-do" title="꺼내쓰는 블록 · To-do" disabled={busy||firstOpen||!!seed} aria-expanded={drawerOpen} aria-controls="sp-block-drawer" onClick={()=>{if(drawerOpen)closeDrawer();else setDrawerOpen(true);}}><Folder size={16}/><span className="sp-top-action-label">꺼내쓰는 블록 · To-do</span></button>;
  return <div className="sp-workspace" data-first-guide={guideVisible?guidePhase:undefined} data-view={mode} ref={workspace}>
    <div className="workspace-purpose"><span>일정과 To-do를 만들고, 원하는 시간에 배치해요.</span><button type="button" className="text-link" disabled={busy||firstOpen||dialogOpen} onClick={startFirst}>일정 등록하기</button></div>
    {guideVisible&&<FirstScheduleGuide phase={guidePhase} resuming={!!draft} canCheck={!!firstBlock&&firstScheduleEnded(firstBlock,firstDate,now??new Date())} busy={busy} onStart={startFirst} onLater={deferGuide} onDone={finishGuide} onChecks={()=>onChecks?.(firstDate)} onPet={onPet}/>}
    {!guideVisible&&!firstOpen&&gettingStarted?.status==="deferred"&&<button className="text-link first-schedule-resume" type="button" disabled={busy} onClick={()=>draft?startFirst():setManualGuide(true)}>{draft?"첫 일정 이어서 작성":"첫 일정 안내 다시 보기"}</button>}
    <div className="sp-topbar" data-time-tools={mode==="month"||editorOpen}>
      <div className="sp-view-group">{viewControls}<div className="sp-history" role="group" aria-label="계획 변경 되돌리기">
        <button type="button" aria-label="되돌리기" title={undoStep?`되돌리기: ${undoStep.label}`:"되돌릴 변경이 없어요"} disabled={historyLocked||!undoStep} onClick={()=>void travel("undo")}><Undo2 size={18}/></button>
        <button type="button" aria-label="다시 실행" title={redoStep?`다시 실행: ${redoStep.label}`:"다시 실행할 변경이 없어요"} disabled={historyLocked||!redoStep} onClick={()=>void travel("redo")}><Redo2 size={18}/></button>
      </div></div>
      {mode==="month"?<div className="sp-toolbar-modes"><div className="month-display-toggles sp-view-switch" role="group" aria-label="월간 일정 표시 설정">
        <button type="button" role="switch" aria-checked={monthDisplay.condensed} onClick={()=>setMonthDisplay(v=>({...v,condensed:!v.condensed}))}><span className="month-switch-track" aria-hidden="true"><i/></span>일정 생략</button>
        <button type="button" role="switch" aria-checked={monthDisplay.excludeFixed} onClick={()=>setMonthDisplay(v=>({...v,excludeFixed:!v.excludeFixed}))}><span className="month-switch-track" aria-hidden="true"><i/></span>고정 스케줄 제외</button>
      </div></div>:editorOpen&&<div className="sp-toolbar-modes"><div className="sp-time-view"><div className="sp-view-switch" role="group" aria-label="시간대 표시 방식"><button disabled={!!placement} aria-pressed={!compact} onClick={()=>setFullTime(true)}>전체 시간 · 계획 편집</button><button disabled={!!placement} aria-pressed={compact} onClick={()=>setFullTime(false)}>빈 시간 숨기기 · 정리 보기</button></div></div></div>}
      <div className="sp-top-actions">{(mode==="month"||editorOpen)&&<>
        {onQuickTodo&&<button type="button" className="button secondary" aria-label="방금 한 To-do 기록" title="방금 한 To-do 기록" disabled={busy||selected>today} onClick={()=>onQuickTodo(selected)}><Clock3 size={15}/><span className="sp-top-action-label">방금 한 To-do 기록</span></button>}
        {mode==="month"?<button type="button" className="button secondary" aria-label="To-do 추가" title="To-do 추가" disabled={busy} onClick={()=>addMonthTodo(selected)}><Plus size={15}/><span className="sp-top-action-label">To-do 추가</span></button>:<button type="button" className="button secondary" aria-label="블록 추가" title="블록 추가" disabled={busy||timeSaving||!!placement||!!timeDrag.selected} onClick={()=>beginPlacement("study")}><Plus size={15}/><span className="sp-top-action-label">블록 추가</span></button>}
      </>}{libraryAction}</div>
    </div>
    <div className="sp-split" data-side-panel={desktopPanel&&(drawerOpen||!!seed||firstOpen)} data-mobile-library={!desktopPanel&&drawerOpen&&!seed}><div className="sp-planning-canvas" inert={firstOpen||undefined}>
    {mode==="month"&&<PlannerMonthView displayOptions={monthDisplay} executionRecords={actualRecords} onEditActual={onEditActual} planner={planner} selected={selected} today={today} busy={busy} onSelect={setSelected} onDay={()=>chooseMode("day")}
      onAdd={addMonthTodo} onEditTodo={(todo,date)=>setTodoEditor({todo,date})}
      onToggleTodo={completeTodo} onEditBlock={openBlock}/>}

    {mode!=="month"&&!editorOpen&&<section className="panel sp-overview" aria-label="주간 계획 요약"><header><div className="sp-date-nav"><button className="icon-button" aria-label="요약 이전 주" onClick={()=>setSelected(addDate(selected,-7))}><ChevronLeft size={16}/></button><b>{week[0].slice(5).replace("-",".")}–{week[6].slice(5).replace("-",".")}</b><button className="icon-button" aria-label="요약 다음 주" onClick={()=>setSelected(addDate(selected,7))}><ChevronRight size={16}/></button><button className="sp-today" onClick={()=>setSelected(today)}>오늘</button></div><div><button className="button secondary" onClick={()=>{setEditorOpen(v=>!v);setPlacement(null);}}>{editorOpen?"하루 요약 보기":"전체 시간표 편집"}</button><button className="button primary" disabled={busy} onClick={()=>{setEditorOpen(true);beginPlacement("study");}}><Plus size={14}/>일정 추가</button></div></header><div className="sp-overview-days" role="group" aria-label="주간 날짜 선택">{week.map(date=><button key={date} aria-pressed={selected===date} onClick={()=>{if(!placement){setSelected(date);setMode("day");}}} disabled={!!placement}><span>{weekdayNames[weekday(date)]}</span><b>{Number(date.slice(8))}</b><small>{occurrencesInWindow(planner,date).length}개</small></button>)}</div><button className="text-link" onClick={()=>{setEditorOpen(true);setSideTab("todos");setDrawerOpen(true);}}>To-do·블록 보관함 열기</button></section>}
    {notice&&<p className="form-error" role="alert">{notice}</p>}
    {visibleOverlaps.length>0&&<details className="sp-overlap-summary"><summary>⚠ 시간이 겹치는 구간 {visibleOverlaps.length}개 · 저장할 수 있어요</summary><p>빨간 테두리나 아래 시간을 누르면 겹친 일정을 모두 확인할 수 있어요.</p>{visibleOverlaps.map(x=><button type="button" className="text-link" key={`${x.date}:${x.segment.from}`} onClick={()=>setOverlapMemo(x)}>{x.date} {toTime(x.segment.from)}–{toTime(x.segment.until)} · {x.segment.occurrences.length}개 일정</button>)}</details>}

    {mode!=="month"&&editorOpen&&<div className="sp-layout" data-mobile-panel={mobilePanel}>
      <section className="sp-calendar" aria-label="주간 및 하루 시간표">
        <header className="sp-toolbar"><span id="sp-time-drag-help" className="sp-actions-instructions">일정을 눌러 수정해요. 꾹 눌러 이동하고 위아래 손잡이로 시간을 조절해요.</span><div className="sp-date-cluster"><div className="sp-date-nav"><button className="icon-button" disabled={!!placement} aria-label={mode==="week"?"이전 주":"이전 날짜"} onClick={()=>setSelected(addDate(selected,mode==="week"?-7:-1))}><ChevronLeft size={18}/></button><div><b>{mode==="week"?`${week[0].slice(5).replace("-",".")} – ${week[6].slice(5).replace("-",".")}`:dateTitle(selected)}</b><small>{selected.slice(0,4)} · 한국 시간 기준</small></div><button className="icon-button" disabled={!!placement} aria-label={mode==="week"?"다음 주":"다음 날짜"} onClick={()=>setSelected(addDate(selected,mode==="week"?7:1))}><ChevronRight size={18}/></button><button className="sp-today" disabled={!!placement} onClick={()=>setSelected(today)}>오늘</button></div><details className="sp-calendar-help" onKeyDown={e=>{if(e.key==="Escape"){e.preventDefault();e.stopPropagation();e.currentTarget.open=false;}}}><summary aria-label="시간표 도움말"><HelpCircle size={14}/><span className="sp-help-label">시간표 도움말</span></summary><div className="sp-calendar-help-content"><p id="sp-time-view-help">{compact?`이 주 7일 모두 비어 있는 시간대를 30분 단위로 숨겼어요. 생략 ${gaps.reduce((n,r)=>n+r.until-r.from,0)/60}시간 · 하루 보기에도 같은 주의 시간축을 사용해요.`:"00:00–24:00의 모든 시간을 표시해요. 빈칸을 드래그해 일정을 추가할 수 있어요."}</p><p>일정은 꾹 눌러 이동하고, 위아래 손잡이로 시간을 조절해요. 짧게 누르면 상세 설정을 열어요. 주간 표는 좌우로 밀어 다른 요일을 볼 수 있고, 평일만 보기에서는 주말 일정을 숨겨요.</p></div></details></div>{mode==="week"&&<button type="button" className="sp-weekdays-toggle" role="switch" aria-checked={weekdaysOnly} disabled={!!placement||timeSaving||!!timeDrag.selected} onClick={()=>chooseWeekdays(!weekdaysOnly)}><span className="month-switch-track" aria-hidden="true"><i/></span>평일만 보기</button>}</header>
        {(timeDrag.selected||timeHint||timeSaving)&&<div className="sp-time-edit-bar" role="status"><span>{timeSaving?"시간 변경을 저장하고 있어요…":timeHint||"블록을 끌어 이동하거나 위·아래 손잡이로 시간을 조절하세요."}</span>{timeDrag.selected&&<><button type="button" className="text-link" disabled={busy||timeSaving} onClick={()=>{const b=planner.blocks.find(b=>b.id===timeDrag.selected?.id);if(b){const date=timeDrag.selected!.date;finishTimeEdit();openBlock(b,date);}}}>시간 직접 입력</button><button type="button" className="text-link" disabled={busy||timeSaving} onClick={()=>{finishTimeEdit();setTimeHint("");}}>편집 마치기</button></>}</div>}
        {placement&&<BlockPlacementPanel title={placement.todo?.title??placement.template?.title??plannerCategories[placement.category]} ranges={placement.ranges} selected={selected} busy={busy} onChange={ranges=>setPlacement(p=>p?{...p,ranges}:p)} onCancel={()=>{setPlacement(null);setNotice("");}} onContinue={()=>{const r=placement.ranges[0];if(r){setNotice("");setSeed({...r,category:placement.category,template:placement.template,todo:placement.todo,ranges:placement.ranges});}}}/>}
        <div className={`sp-scroll ${compact?"compact":""} ${placement?"is-selecting":""}`} ref={scroller} tabIndex={0} aria-label="시간표 · 좌우 및 위아래 스크롤" aria-describedby="sp-time-view-help"><div className={`sp-grid ${mode}`} style={{"--sp-day-count":dates.length} as React.CSSProperties}>
          <div className="sp-grid-head"><span>시간</span>{dates.map(date=><button key={date} className={`${date===today?"today":""} ${date===selected?"selected":""}`} disabled={!!placement} onClick={()=>{setSelected(date);setMode("day");}} aria-label={`${date} 하루 계획 보기`}><small>{weekdayNames[weekday(date)]}</small><b>{Number(date.slice(8))}</b></button>)}</div>
          <div className="sp-grid-body" style={{height:gridHeight}}><div className="sp-hours">{(compact?gridRows.filter(r=>r.kind==="slot"):gridRows.filter(r=>r.from%60===0)).map(r=><span key={r.from} style={{top:r.top}}>{axisTime(r.from)}</span>)}</div>{dates.map(date=><div data-has-actual={actualSegmentsForDate(actualRecords,date,planner).length>0} data-has-plans={occurrencesInWindow(planner,date).length>0} className="sp-day-column" data-date={date} style={{height:gridHeight}} key={date} aria-label={`${date} 일정`} onPointerDown={e=>{if(compact||busy||(e.target as HTMLElement).closest("dialog")||(e.pointerType==="touch"&&!placement)||(!placement&&(e.target as HTMLElement).closest(".sp-event,.sp-overlap-wrap")))return;const slot=point(e);drag.current={date,start:slot};didDrag.current=true;e.currentTarget.setPointerCapture(e.pointerId);setSelection({date,start:slot,end:slot});}} onPointerMove={e=>{if(!drag.current||drag.current.date!==date)return;setSelection({date,start:drag.current.start,end:point(e)});}} onPointerUp={e=>{const d=drag.current;if(!d||d.date!==date)return;drag.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);const end=point(e),start=Math.min(d.start,end)*30,finish=(Math.max(d.start,end)+1)*30;setSelection(null);selectRange({date,start:toTime(start),end:toTime(finish)});}} onPointerCancel={()=>{drag.current=null;setSelection(null);didDrag.current=false;}} onDragOver={e=>{if(!compact&&!placement&&(e.dataTransfer.types.includes("application/x-routinefit-template")||e.dataTransfer.types.includes("application/x-routinefit-todo")||!!draggedTodoId.current)){e.preventDefault();e.dataTransfer.dropEffect="copy";}}} onDrop={e=>{e.preventDefault();if(compact||placement)return;todoPointer.current=null;const id=e.dataTransfer.getData("application/x-routinefit-template");const slot=Math.max(0,Math.min(47,Math.floor((e.clientY-e.currentTarget.getBoundingClientRect().top)/24)));const todoId=e.dataTransfer.getData("application/x-routinefit-todo")||draggedTodoId.current;draggedTodoId.current=null;if(todoId)placeTodo(todoId,date,slot);else placeTemplate(id,date,slot);}}>
            {date===today&&minute!==null&&(()=>{const row=gridRows.find(r=>r.kind==="slot"&&r.from<=minute&&r.until>minute);return row?<div className="sp-now-line" style={{top:row.top+(minute-row.from)/(row.until-row.from)*row.height}} aria-label="현재 시각"><span>{toTime(minute)}</span></div>:null;})()}
            {compact?gridRows.filter(r=>r.kind==="slot").map(r=><div key={r.from} className="sp-compact-slot" style={{top:r.top,height:r.height}} aria-hidden="true"/>):Array.from({length:48},(_,i)=><button key={i} tabIndex={-1} className="sp-slot" aria-label={`${date} ${toTime(i*30)} 블록 추가`} onClick={()=>{if(didDrag.current){didDrag.current=false;return;}selectRange({date,start:toTime(i*30),end:toTime((i+1)*30)});}}/>)}
            {placement?.ranges.filter(r=>r.date===date).map((r,i)=>{const from=toMinutes(r.start),duration=(toMinutes(r.end)-from+1440)%1440;return <div key={i} className="sp-selected-range" style={{top:from*.8,height:Math.min(duration,1440-from)*.8}}>{r.start}–{r.end}<small>선택됨</small></div>;})}
            {selection?.date===date&&<div className="sp-selection" style={{top:Math.min(selection.start,selection.end)*24,height:(Math.abs(selection.end-selection.start)+1)*24}}>{toTime(Math.min(selection.start,selection.end)*30)}–{toTime((Math.max(selection.start,selection.end)+1)*30)}</div>}
            <PlannerCalendarBlocks executionRecords={executionRecords??state.activityJournal?.records} key={date} planner={planner} date={date} today={today} rows={gridRows} busy={busy||timeSaving} selecting={!!placement} onEdit={openBlock} highlightId={highlightId??undefined} onMark={(b,d,status)=>void mark(b,d,status)} onCompleteTodo={completeTodo}
              timeControls={{selected:timeDrag.selected,dragging:!!timeDrag.preview,onStart:timeDrag.start,onSelect:timeDrag.select,consumeClick:timeDrag.consumeClick}}/>
            <PlannerActualBlocks records={actualRecords} planner={planner} date={date} rows={gridRows} busy={busy} onEdit={onEditActual}/>
            {timeDrag.preview?.targetDate===date&&<div className="sp-time-drag-ghost" aria-hidden="true" style={{top:toMinutes(timeDrag.preview.start)*.8,height:timeDrag.preview.minutes*.8}}><b>{planner.blocks.find(b=>b.id===timeDrag.preview?.blockId)?.title}</b><span>{date} · {timeDrag.preview.start}–{timeDrag.preview.end==="00:00"?"24:00":timeDrag.preview.end}</span><small>{timeDrag.preview.minutes}분</small></div>}

          </div>)}{compact&&gaps.map(r=><div key={r.from} className="sp-time-gap" style={{top:r.top,height:r.height}}><span>{axisTime(r.from)}–{axisTime(r.until)} · 빈 시간 생략</span></div>)}</div>
        </div>{emptyWeek&&<div className="sp-compact-empty"><CalendarDays size={24}/><b>이번 주에 등록된 일정이 없어요.</b><p>일정을 추가하면 필요한 시간대만 모아서 보여드려요.</p><button className="button secondary" onClick={startFirst}>전체 시간에서 일정 등록하기</button></div>}</div>
        <footer className="sp-calendar-foot"><span>색상은 카테고리 · ✓ 실천 블록은 실제 수행 시간</span><span><Repeat2 size={13}/>매주 반복 · 날짜별 일정 함께 표시</span></footer>
      </section>

    </div>}
    {mode!=="month"&&!editorOpen&&<section className="sp-daily" aria-labelledby="sp-daily-title"><header><div><span className="eyebrow">WEEK → DAY → ROUTINE</span><h2 id="sp-daily-title">{dateTitle(selected)}의 하루 계획</h2><p>주간 계획의 해당 날짜 일정을 자동으로 가져왔어요. 추가 일정도 함께 반영합니다.</p></div><Input label="하루 계획 날짜" type="date" value={selected} onChange={v=>{if(!placement&&/^\d{4}-\d{2}-\d{2}$/.test(v))setSelected(v);}}/></header>
      <div className="sp-day-stats"><span><Repeat2 size={17}/><b>{fixed.length}</b>고정 일정</span><span><CalendarDays size={17}/><b>{extras.length}</b>추가 일정</span><span><Clock3 size={17}/><b>{Math.round(context.scheduledMinutes/60*10)/10}h</b>일정 시간</span><span><Brain size={17}/><b>{context.burdenKnown?`${context.mental}/5`:"미확인"}</b>정신적 부담</span><span><Activity size={17}/><b>{context.burdenKnown?`${context.physical}/5`:"미확인"}</b>육체적 피로</span></div>
      <p>정신·육체 값은 일정 길이를 반영한 내 예상치의 평균이에요. 실제 컨디션이나 임상 검사 점수는 아닙니다.</p>
      <div className="sp-day-progress"><b>일정 완료 {doneCount} / {occurrences.length}</b><span className="sp-progress-note">체크는 이 날짜의 일정에만 반영돼요. 제목은 내용 수정, 체크는 완료·취소예요.</span></div>
      <div className="sp-day-list">{occurrences.map(o=>{const record=planner.records?.find(r=>r.blockId===o.block.id&&r.date===o.date);return <div key={`${o.block.id}-${o.date}`} className={`sp-occurrence ${record?.status==="done"?"is-done":""} ${selected===today&&minute!==null&&o.from<=minute&&o.until>minute?"is-current":""}`}><button type="button" className="routine-check" disabled={busy||o.date>today} aria-pressed={record?.status==="done"} aria-label={`${o.block.title} ${o.date>today?"예정":record?.status==="done"?"완료 취소":"일정 완료"}`} onClick={()=>void mark(o.block,o.date,record?.status==="done"?"clear":"done")}>{record?.status==="done"?<Check size={17}/>:<span/>}</button><button className="sp-day-item" style={swatch(o.block.category,o.block.shade,planner.categoryColors)} onClick={()=>{setNotice("");setSeed({date:o.date,start:o.block.start,end:o.block.end,block:o.block});}}><time>{toTime(o.from)}–{toTime(o.until)}</time><div><small>{plannerCategories[o.block.category]} · {o.block.kind==="fixed"?"주간에서 가져옴":"이 날짜만"}{o.date!==selected?" · 전날 시작":""}</small><b>{o.block.title}</b><span>{[o.block.location,o.block.task].filter(Boolean).join(" · ")||"장소·To-do 추가 가능"}</span></div><ChevronRight size={16}/></button>{onRecord&&record&&record.status!=="skipped"&&<button type="button" className="text-link sp-edit-execution" disabled={busy} onClick={()=>void mark(o.block,o.date,"edit")}>수행 수정</button>}{o.block.todoId&&record?.status==="done"&&planner.todos?.some(t=>t.id===o.block.todoId&&t.status!=="done")&&<button type="button" className="text-link" disabled={busy} onClick={()=>completeTodo(o.block.todoId!)}>To-do도 완료</button>}<select aria-label={`${o.block.title} 수행 상태`} disabled={busy||o.date>today} value={record?.status??""} onChange={e=>{if(e.target.value)void mark(o.block,o.date,e.target.value as "done"|"partial"|"skipped");else if(record)void mark(o.block,o.date,"clear");}}><option value="">{o.date>today?"예정":"미기록"}</option><option value="done">완료</option><option value="partial">일부 진행</option><option value="skipped">미진행</option></select></div>;})}{!occurrences.length&&<p className="sp-empty-day">아직 등록한 블록이 없어요. 시간표에서 시간을 선택해 하루를 채워보세요.</p>}</div>
      <PlannerRoutineAction selected={selected} today={today} busy={busy} onGoToday={()=>setSelected(today)} onGenerate={onGenerate} onPreview={()=>setPreviewDate(selected)}/>
      <button className="text-link" onClick={onSettings}>기상·식사·이동시간 및 기존 고정 일정 설정 <ChevronRight size={15}/></button>{state.schedule.events.length>0&&<p className="sp-legacy">기존 하루 설정의 고정 일정 {state.schedule.events.length}개도 루틴 배치 시 유지합니다. 주간 일정과 중복된다면 위 설정에서 정리해주세요.</p>}
    </section>}
    </div>
    {drawerOpen&&!(desktopPanel&&seed)&&(      <aside id="sp-block-drawer" className="sp-sidebar sp-side-panel" aria-label="To-do와 블록 보관함"><div className="sp-drawer-heading"><b>To-do와 꺼내쓰는 블록</b><button ref={drawerClose} type="button" className="icon-button" aria-label="보관함 닫기" onClick={closeDrawer}><X size={18}/></button></div><div className="sp-side-tabs" role="group" aria-label="계획표 보관함 선택"><button type="button" aria-pressed={sideTab==="todos"} onClick={()=>setSideTab("todos")}>To-do</button><button type="button" aria-pressed={sideTab==="library"} onClick={()=>setSideTab("library")}>블록 보관함</button></div>
      <button type="button" className="sp-colors-trigger" disabled={busy||!!placement} onClick={()=>setShowColors(true)}><Palette size={15}/>카테고리 색상</button>
      {sideTab==="todos"?<PlannerTodos executionRecords={actualRecords} planner={planner} date={selected} busy={busy||!!placement} onRecordTodo={onRecordTodo} onTodoChecked={onTodoChecked} onSave={saveTodo} onPlace={todo=>beginPlacement(todo.category??"task",undefined,todo)} onDrag={(id,x,y)=>{if(id===null){const previous=draggedTodoId.current;draggedTodoId.current=null;todoPointer.current=null;if(previous&&x!==undefined&&y!==undefined)dropTodoAt(previous,x,y);}else draggedTodoId.current=id;}} onPointerStart={(id,x,y)=>{todoPointer.current={id,x,y};}} onOpenSchedule={b=>openBlock(b,b.kind==="once"?b.date:selected)}/>:<>
      <div className="sp-library" aria-label="카테고리별 블록 보관함"><div className="sp-library-head"><span className="eyebrow">YOUR BLOCK LIBRARY</span><div className="sp-library-title"><h3>꺼내 쓰는 블록</h3><div className="sp-library-help" data-open={libraryHelp}><button type="button" aria-label="블록 사용 방법" aria-expanded={libraryHelp} aria-describedby="sp-library-instructions" onClick={()=>setLibraryHelp(v=>!v)} onKeyDown={e=>{if(e.key==="Escape")setLibraryHelp(false);}}><HelpCircle size={17}/></button><p id="sp-library-instructions" role="tooltip">카테고리 + 또는 블록 제목을 누른 뒤 시간표에서 요일별 시간을 선택하세요. 화살표는 상세 정보, ‘수정’은 연결된 모든 일정에 반영돼요.</p></div></div></div><Select label="블록 카테고리" value={filter} options={{all:"모든 카테고리",...plannerCategories}} onChange={setFilter}/>
        {(Object.keys(plannerCategories) as PlannerBlock["category"][]).filter(k=>filter==="all"||filter===k).map(category=><details key={category} className="sp-library-group sp-drawer" style={swatch(category,1,planner.categoryColors)}><summary><Folder size={17}/><span>{plannerCategories[category]}</span><small>{planner.templates.filter(t=>t.category===category).length}개</small></summary><div className="sp-drawer-body"><h4><span>블록 추가</span><button className="icon-button" disabled={busy||!!placement} aria-label={`${plannerCategories[category]} 새 블록`} onClick={()=>beginPlacement(category)}><Plus size={15}/></button></h4>{planner.templates.filter(t=>t.category===category).map(t=><PlannerLibraryBlock key={t.id} template={t} style={swatch(t.category,t.shade,planner.categoryColors)} busy={busy||!!placement} active={placement?.template?.id===t.id} onPlace={()=>beginPlacement(category,t)} onDrag={setDragTemplate} onEdit={()=>{setNotice("");setEditing({kind:"template",item:t,date:selected});}} onRemove={()=>requestRemoval({kind:"template",item:t,date:selected})}/>)}{!planner.templates.some(t=>t.category===category)&&<button className="sp-empty-category" disabled={busy||!!placement} onClick={()=>beginPlacement(category)}>+ 첫 블록 만들기</button>}</div></details>)}
      </div></>}</aside>)}
    {desktopPanel&&(firstEditor??blockEditor)}
    </div>
    {!desktopPanel&&(firstEditor??blockEditor)}
    {overlapMemo&&<OverlapDialog executionRecords={executionRecords??state.activityJournal?.records} segment={calendarSegments(planner,overlapMemo.date).find(s=>s.from===overlapMemo.segment.from&&s.until===overlapMemo.segment.until)??overlapMemo.segment} date={overlapMemo.date} today={today} planner={planner} busy={busy} onClose={()=>setOverlapMemo(null)} onEdit={(b,d)=>{setOverlapMemo(null);openBlock(b,d);}} onMark={(b,d,status)=>{setOverlapMemo(null);void mark(b,d,status);}} onCompleteTodo={completeTodo}/>}
    {showColors&&<PlannerCategoryColors planner={planner} busy={busy} onClose={()=>setShowColors(false)} onSave={async colors=>{remember(await commit({...planner,categoryColors:colors}),"카테고리 색상 변경");}}/>}
    {previewDate&&<RoutinePreviewDialog key={previewDate} recommendationMemory={recommendationMemory} state={state} date={previewDate} today={today} onClose={()=>setPreviewDate(null)}/>}
    {timeDraft&&<PlannerTimeChangeDialog planner={planner} block={timeDraft.block} edit={timeDraft.edit} busy={busy||timeSaving} onClose={()=>{finishTimeEdit();setTimeHint("변경을 취소하고 원래 일정을 유지했어요.");}} onConfirm={scope=>saveTimeEdit(timeDraft.edit,scope,timeDraft.block)}/>}
    {editing&&<BlockEditDialog planner={planner} target={editing} busy={busy} onClose={()=>setEditing(null)} onConfirm={async request=>{remember(await commit(applyBlockEdit(planner,request),{edit:request}),`‘${request.content.title}’ 블록 수정`,true);setEditing(null);setNotice("");}}/>}
    {removal&&<BlockRemovalDialog {...removal} busy={busy} onClose={()=>{setRemoval(null);setNotice("");}} onConfirm={request=>confirmRemoval(removal.target,request)}/>}
    {todoEditor&&<PlannerTodoEditor key={todoEditor.todo.id} {...todoEditor} planner={planner} busy={busy} onSave={saveTodo}
      onClose={()=>{if(!busy)setTodoEditor(null);}} onSaved={()=>setTodoEditor(null)}
      onOpenSchedule={block=>{setTodoEditor(null);openBlock(block,block.kind==="once"?block.date:todoEditor.date);}}
      onPlace={todo=>{setSelected(todoEditor.date);beginPlacement(todo.category??"task",undefined,todo);}}/>}

  </div>;
}

export function BlockEditor({inline=false,onDirtyChange,categoryColors,seed,busy,error,todos,previewWarnings,onClose,onSave,onRemove,onEditAll}:{inline?:boolean;onDirtyChange?:(dirty:boolean)=>void;categoryColors?:CategoryColors;todos:PlannerTodo[];previewWarnings:(b:PlannerBlock,scope:"date"|"all",ranges?:PlacementRange[])=>string[];seed:Seed;busy:boolean;error:string;onClose:()=>void;onSave:(b:PlannerBlock,scope:"date"|"all",keep:boolean,ranges?:PlacementRange[])=>Promise<void>;onRemove:(b:PlannerBlock)=>void;onEditAll:(b:PlannerBlock)=>void}){
  const b=seed.block,t=seed.template,tools=useTimeGrowth(),goals=tools?activeGoals(tools.growth,tools.today):[];
  const [ranges,setRanges]=useState(seed.ranges);
  const templateTime=(value:string|undefined)=>value&&t?toTime(toMinutes(value)+toMinutes(seed.start)-toMinutes(t.start)+1440):value??"";
  const [v,set]=useState({adjustability:(b?.adjustability??t?.adjustability??"fixed") as NonNullable<PlannerBlock["adjustability"]>,mentalSource:b?(b.mentalSource??"unknown"):(seed.todo?.mental!==undefined||t?.mentalSource==="user"||t?.mentalSource==="template"?"template":"default") as PlannerBlock["mentalSource"],physicalSource:b?(b.physicalSource??"unknown"):(seed.todo?.physical!==undefined||t?.physicalSource==="user"||t?.physicalSource==="template"?"template":"default") as PlannerBlock["physicalSource"],title:b?.title??seed.todo?.title??t?.title??"",todoId:b?.todoId??seed.todo?.id??"",goalId:b?.goalId??"",planOrigin:b?.planOrigin,category:b?.category??seed.todo?.category??t?.category??seed.category??"study",location:b?.location??seed.todo?.location??t?.location??"",task:b?.task??t?.task??"",start:seed.start,end:seed.end,mental:b?.mental??seed.todo?.mental??t?.mental??3,physical:b?.physical??seed.todo?.physical??t?.physical??2,shade:b?.shade??t?.shade??1,petActivity:b?.petActivity??t?.petActivity??"",kind:(b?.kind??"once") as PlannerBlock["kind"],date:b?.date??seed.date,weekdays:b?.weekdays??[weekday(seed.date)],until:b?.until??"",breakStart:b?.breakStart??templateTime(t?.breakStart),breakEnd:b?.breakEnd??templateTime(t?.breakEnd)});
  const [noEnd,setNoEnd]=useState(!b?.until);
  const [scope,setScope]=useState<"date"|"all">(b?.kind==="fixed"?"date":"all"),[keep,setKeep]=useState(!b&&!t&&!seed.todo),[notice,setNotice]=useState("");
  const draftSnapshot=JSON.stringify({v,ranges,scope,keep,noEnd});
  const initialDraft=useRef(draftSnapshot);
  useEffect(()=>{onDirtyChange?.(draftSnapshot!==initialDraft.current);},[draftSnapshot,onDirtyChange]);
  const submit=async()=>{setNotice("");if(v.kind==="fixed"&&!(b&&scope==="date")&&!noEnd&&!v.until){setNotice("반복 종료일을 선택하거나 종료일 없이 반복을 켜주세요.");return;}const parsed=plannerBlockSchema.safeParse({...v,id:b?.id??crypto.randomUUID(),until:v.kind==="fixed"&&!noEnd?v.until||undefined:undefined,petActivity:v.petActivity||undefined,todoId:v.todoId||undefined,goalId:v.goalId||undefined,weekdays:ranges?[weekday(ranges[0]?.date??seed.date)]:v.weekdays,excludedDates:b?.excludedDates??[],breakStart:v.breakStart||undefined,breakEnd:v.breakEnd||undefined});if(!parsed.success){setNotice(parsed.error.issues.map(i=>i.message).join("\n"));return;}if(ranges&&!ranges.length){setNotice("시간대를 하나 이상 남겨주세요.");return;}try{await onSave(parsed.data,scope,keep,ranges);}catch(e){setNotice((e as Error).message);}};
  const candidate=plannerBlockSchema.safeParse({...v,id:b?.id??"preview-draft",todoId:v.todoId||undefined,goalId:v.goalId||undefined,until:v.kind==="fixed"&&!noEnd?v.until||undefined:undefined,petActivity:v.petActivity||undefined,weekdays:ranges?[weekday(ranges[0]?.date??seed.date)]:v.weekdays,excludedDates:b?.excludedDates??[],breakStart:v.breakStart||undefined,breakEnd:v.breakEnd||undefined});
  const warnings=candidate.success?previewWarnings(candidate.data,scope,ranges):[];
  const change=<K extends keyof typeof v>(key:K,value:(typeof v)[K])=>set(old=>({...old,[key]:value}));
  return <PlannerEditorSurface inline={inline} title={b?"일정 블록 수정":ranges?"선택한 시간의 세부 설정":"새 일정 블록"} subtitle="언제, 어디서, 무엇을 할지 구체적으로 담아주세요." onClose={onClose} footer={<><PlannerSaveFeedback error={notice||error} warnings={warnings}/><div className="dialog-actions">{b&&<button className="button danger" type="button" disabled={busy} onClick={()=>onRemove(b)}><Trash2 size={15}/>블록 제거</button>}<button className="button secondary" type="button" disabled={busy} onClick={onClose}>취소</button><button className="button primary" type="submit" form="sp-block-save-form" disabled={busy}>{busy?"저장 중…":warnings.length?"겹쳐도 이대로 저장":ranges?`${ranges.length}개 일정 저장`:"블록 저장"}<Check size={15}/></button></div></>}><form id="sp-block-save-form" onSubmit={e=>{e.preventDefault();void submit();}}><div className="sp-block-preview" style={swatch(v.category,v.shade,categoryColors)}><CalendarDays size={22}/><div><small>{plannerCategories[v.category]} · {ranges?`${ranges.length}개 시간대`: `${v.start}–${v.end}${v.end<=v.start?" (다음 날 종료)":""}`}</small><strong>{v.title||"나의 새로운 일정"}</strong><span>{v.location||"장소"} · {v.task||"To-do"}</span></div></div>
    {b&&<details className="sp-edit-connected"><summary>연결된 다른 일정도 수정하기</summary><div className="sp-edit-entry"><div><b>이 블록으로 만든 다른 일정도 바꿀까요?</b><p>보관함과 연결된 과거·앞으로의 일정 내용을 한 번에 수정해요. 여기 입력 중인 변경은 옮겨지지 않아요.</p></div><button className="button secondary" type="button" disabled={busy} onClick={()=>onEditAll(b)}><Link2 size={16}/>연결된 전체 일정 수정</button></div></details>}
    {b?.kind==="fixed"&&<Select label="수정 범위" value={scope} options={{date:`${seed.date} 하루만`,all:"반복 일정 전체"}} onChange={x=>setScope(x as "date"|"all")}/>}
    {v.kind==="fixed"&&<details className="sp-repeat-period"><summary>반복 기간 · 요일 설정</summary><section aria-label="반복 기간">{b&&scope==="date"?<><p>{b.date}부터 {b.until?`${b.until}까지`:"종료일 없이"} · 매주 {b.weekdays.map(d=>weekdayNames[d]).join("·")}</p><p>지금은 {seed.date} 하루만 수정하고 있어요.</p><button type="button" className="button secondary" disabled={busy} onClick={()=>setScope("all")}>반복 기간 수정하기</button></>:<><div className="form-grid">{!ranges&&<Input label="반복 시작일" type="date" required value={v.date} onChange={x=>change("date",x)}/>}<div className="field"><label htmlFor="sp-repeat-until">반복 종료일</label><input id="sp-repeat-until" type="date" min={ranges?.reduce((latest,r)=>r.date>latest?r.date:latest,ranges[0]?.date??v.date)??v.date} value={noEnd?"":v.until} required={!noEnd} disabled={noEnd} onChange={e=>change("until",e.target.value)}/></div></div><label className="check-choice"><input type="checkbox" checked={noEnd} onChange={e=>setNoEnd(e.target.checked)}/>종료일 없이 반복</label>{!ranges&&<div className="sp-weekdays" role="group" aria-label="반복 요일">{[1,2,3,4,5,6,0].map(day=><label key={day}><input type="checkbox" checked={v.weekdays.includes(day)} onChange={e=>change("weekdays",e.target.checked?[...v.weekdays,day]:v.weekdays.filter(x=>x!==day))}/>{weekdayNames[day]}</label>)}</div>}<p role="status">{ranges?"각 선택 날짜":v.date}부터 {noEnd?"종료일 없이":v.until?`${v.until}까지 (종료일 포함)`:"종료일을 선택해주세요"} 반복해요. {b?"이 반복 일정의 기간만 변경하며, 다른 일정과 보관함은 유지해요. ":""}기간 밖의 예정 일정은 달력에서 제외되고, 이미 저장한 완료·실제 수행 기록은 보존해요.</p></>}</section></details>}
    {ranges&&<section className="sp-placement-review"><h3>요일별 시간 · {ranges.length}개</h3><p>각 날짜의 시간을 따로 조절할 수 있어요. 아래 제목·장소·To-do는 선택한 시간 모두에 적용돼요. 매주 반복을 고르면 각 선택 날짜부터 해당 요일에 반복해요.</p><PlacementRanges ranges={ranges} onChange={setRanges} busy={busy}/></section>}
    <div className="form-grid"><div className="form-span"><Input label="블록 제목" required value={v.title} placeholder="예: 실전웹서비스개발 수업" onChange={x=>change("title",x.slice(0,60))}/></div>{!ranges&&<><Input label="시작 시간" type="time" required value={v.start} onChange={x=>change("start",x)}/><Input label="종료 시간" type="time" required value={v.end} hint="시작보다 이르면 다음 날 종료예요." onChange={x=>change("end",x)}/></>}</div><details className="block-details"><summary>세부 설정 · 카테고리·반복·장소·부담</summary><div className="form-grid"><Select label="카테고리" value={v.category} options={plannerCategories} onChange={x=>change("category",x as PlannerBlock["category"])}/><Select label="블록 강조" value={String(v.shade)} options={{1:"은은하게",2:"보통",3:"선명하게"}} onChange={x=>change("shade",Number(x))}/><div className="form-span"><Input label="어디서 하나요?" value={v.location} placeholder="예: 아주대 강의실 / 회사 / 집" onChange={x=>change("location",x.slice(0,100))}/></div><div className="form-span field"><label htmlFor="sp-task">무엇을 하나요?</label><textarea id="sp-task" maxLength={300} rows={3} value={v.task} placeholder="예: 팀 프로젝트 설계, 실습 및 발표 준비" onChange={e=>change("task",e.target.value)}/></div>
    <div className="form-span"><Select label="강아지와 함께 기록할 활동" value={v.petActivity} options={{"":`카테고리로 자동 선택 · ${effectLabels[blockEffect({category:v.category} as PlannerBlock)]}`,...effectLabels}} onChange={x=>change("petActivity",x as EffectType|"")}/><p className="muted">완료 후 실제 수행을 확인하면 이 활동에 맞게 상태와 성장을 반영해요. 카테고리와 다르게 지정할 수 있어요.</p></div>
    <div className="form-span"><Select label="연결할 To-do (선택)" value={v.todoId} options={{"":"연결하지 않음",...Object.fromEntries(todos.map(t=>[t.id,t.title]))}} onChange={todoId=>change("todoId",todoId)}/></div>{goals.length>0&&<div className="form-span"><Select label="분기 목표 (선택)" hint="기록한 시간이 이 목표에 쌓여요." value={goals.some(g=>g.id===v.goalId)?v.goalId:""} options={{"":v.todoId?"연결한 To-do의 목표를 따라요":"연결하지 않음",...Object.fromEntries(goals.map(g=>[g.id,g.title]))}} onChange={goalId=>change("goalId",goalId)}/></div>}
    <Select label="컨디션에 따른 일정 조절" value={v.adjustability} options={{fixed:"고정 · 변경 제안 안 함",movable:"다른 날로 이동 가능",adjustable:"활동 시간 줄이기 가능"}} onChange={x=>set(old=>({...old,adjustability:x as typeof v.adjustability}))}/><div className="form-span note">예상 부담: 정신 {{user:"직접 확인",template:"보관함 재사용",default:"기본 제안",unknown:"미확인"}[v.mentalSource??"unknown"]} · 육체 {{user:"직접 확인",template:"보관함 재사용",default:"기본 제안",unknown:"미확인"}[v.physicalSource??"unknown"]}. 기본값은 분석 점수로 집계하지 않아요.<button type="button" className="text-link" onClick={()=>set(old=>({...old,mentalSource:"user",physicalSource:"user"}))}>두 값을 내 예상으로 확인</button></div><Scale label="정신적 스트레스 정도" hint="1 편안함 · 3 보통 · 5 매우 부담스러움 (내 예상)" value={v.mental} onChange={x=>set(old=>({...old,mental:x,mentalSource:"user"}))}/><Scale label="육체적 피로도" hint="1 거의 없음 · 3 보통 · 5 매우 피곤함 (내 예상)" value={v.physical} onChange={x=>set(old=>({...old,physical:x,physicalSource:"user"}))}/>
    {!(b?.kind==="fixed"&&scope==="date")&&<Select label="반복 설정" value={v.kind} options={{fixed:"매주 반복 · 고정 계획",once:"이 날짜만 · 추가 일정"}} onChange={x=>change("kind",x as "fixed"|"once")}/>}
    {!ranges&&v.kind!=="fixed"&&<Input label="일정 날짜" type="date" required value={v.date} onChange={x=>change("date",x)}/>}
    <details className="form-span optional-questions"><summary>일정 안에서 식사·휴식 가능한 시간 (선택)</summary><div className="form-grid"><Input label="쉬는 시간 시작" type="time" value={v.breakStart} onChange={x=>change("breakStart",x)}/><Input label="쉬는 시간 종료" type="time" value={v.breakEnd} onChange={x=>change("breakEnd",x)}/></div><p>여러 시간대를 선택했다면 최초 선택한 {seed.start} 기준으로 휴식 시각을 입력해주세요. 각 시간대에는 시작 후 같은 간격으로 적용해요. 예: 09–18시 근무 중 12–13시 점심. 해당 구간에는 별도 식사 블록이나 루틴을 배치할 수 있어요.</p></details></div></details>
    <label className="check-choice sp-keep"><input type="checkbox" checked={keep} onChange={e=>setKeep(e.target.checked)}/>카테고리 보관함에도 저장해 다시 꺼내 쓰기</label>
</form></PlannerEditorSurface>;
}
