"use client";
import { CompanionProgress } from "./companion-progress";
import type { LifeBurdenSettings } from "@/lib/life-burden-model";
import { syncTodoRecordTitles } from "@/lib/todo-title-sync";
import { useEffect, useState, useRef, type ReactNode } from "react";
import { Activity, ArrowDown, ArrowRight, ArrowUpRight, Bell, CalendarDays, ChartNoAxesCombined, Check, CheckCheck, ChevronLeft, ChevronRight, CircleHelp, Clock3, Coffee, Download, Dumbbell, ExternalLink, FileText, Heart, LayoutDashboard, Leaf, LoaderCircle, LogOut, Menu, Moon, PawPrint, Plus, RefreshCw, ScanLine, Settings, ShieldCheck, Sparkles, Sun, Target, Trash2, Upload, X } from "lucide-react";
import { changeRoutineCheck,activityTemplate } from "@/lib/check-workspace";
import { humanDocument } from "@/lib/activity-journal";
import { FeatureAction, FeaturePanel } from "./feature-panel";
import { type Answers, type AppState, type Checkin, type Day, type Inbody, type Routine, type Schedule, defaultAnswers, defaultSchedule, initialCheckin, localDate, goalLabels, categoryLabels, inbodySchema, stateSchema } from "@/lib/model";
import { analyze, buildDay, buildTimeline, holdUnsafeRoutines, reviseDayRoutines, scheduleErrors, scheduleOverlapWarnings } from "@/lib/engine";
import { conditionSummary, MAX_DAILY_ROUTINES, routineSourceLabel } from "@/lib/routine-catalog";
import { CustomRoutineDialog, RoutineBuilder } from "./routine-builder";
import { guidanceForRoutine } from "@/lib/routine-guidance";
import { RoutineGuidance } from "./routine-guidance";
import { plannerTimeExecution,plannerTimeRecord } from "@/lib/planner-time-edit";
import { MediaProvider,MediaSettings,RoutineMedia } from "./media-recommendations";
import { MLLearningStatus } from "./ml-learning-status";
import type { MediaProfile } from "@/lib/media";
import { RoutineSources } from "./evidence-sources";
import { LifestyleAnalysis } from "./lifestyle-analysis";
import { ScheduleWorkspace,type PlannerMark } from "./schedule-workspace";
import { addDate,mondayOf,buildPlannedDay,scheduleForDate,scheduleContext,occursOn } from "@/lib/planner";
import { plannerDateSchema,type Planner,type PlannerBlock } from "@/lib/planner-model";
import { recordOccurrence } from "@/lib/planner-progress";
import { usePetCompanion } from "./use-pet-companion";
import { PlannerCompletionDialog } from "./planner-completion-dialog";
import { PetCelebration } from "./pet-celebration";
import { PlannerActivityLog } from "./planner-activity-log";
import { morningProposals,applyMorningProposal,withMorningFeedback,type MorningProposal } from "@/lib/morning-proposals";
import { MorningInsights } from "./morning-insights";
import { captureMorning,withMorning } from "@/lib/morning-insights";
import { PetEffortPanel } from "./pet-effort-panel";
import { FirstStepsGuide } from "./first-steps-guide";
import {firstSchedulePlanner,registerFirstSchedule,type FirstScheduleDraft} from "@/lib/first-schedule";
import { ExecutionState } from "./execution-state";
import { petCompletionMessage } from "@/lib/pet-effort";
import { executionMinutes } from "@/lib/pet-execution";
import { PetHome,PetHistory,PetSettings } from "./pet-companion";
import { TodoExecutionDialog,type TodoExecutionDraft } from "./todo-execution-dialog";
import { ExecutionConfirmDialog,type ExecutionDraft } from "./execution-confirm-dialog";
import { MealReminderSettings } from "./meal-reminder-settings";
import { routineEffect,blockEffect,executionFor,plannerExecutionTimes } from "@/lib/pet-guidance";
import type { PetCommand,PetExecution } from "@/lib/pet-model";
import type { SleepRecord } from "@/lib/sleep";
import { editSavedBlockPlans } from "@/lib/planner-edit";
import { applyPlannerStep,plannerStep,type PlannerStep } from "@/lib/planner-history";
import { useSlidingChoice } from "./use-sliding-choice";
import { removeSavedBlockPlans,restoreSavedBlockPlans,type PlannerChange } from "@/lib/planner-removal";
import { Dialog, Field, Input, Scale, Select, Toggle } from "./forms";
import { ProfileMenu } from "./profile-menu";
import { ResetDataDialog } from "./reset-data-dialog";
import { AccountSignOut } from "./account-sign-out";
import { useChapterScroll } from "./use-chapter-scroll";
import { PlanningStyleChoice } from "./planning-style";
import { DailyCheckin,paceCheckin } from "./daily-checkin";
import { NutritionGuide } from "./nutrition-guide";
import { ScheduleNutrition } from "./schedule-nutrition";
import { NutritionWorkspace } from "./nutrition-workspace";
import { TodayChecks,type CheckFilter } from "./today-hub";
import { DeskToday } from "./desk-today";
import { useDeskLayout } from "./use-desk-layout";
import { useSupplementJournal } from "./use-supplement-journal";
import { SupplementProductDialog,SupplementWeekReport } from "./supplement-workspace";
import { emptyPlanner } from "@/lib/planner-model";
import type { NutritionProfile } from "@/lib/nutrition-profile";

import { withGrowthProfile } from "@/lib/growth-migration";
import { BasicOnboarding as Onboarding } from "./basic-onboarding";
import { ActivityWizard } from "./activity-wizard";
import { ActivityGoals, ActivityFeedbackForm } from "./activity-goals";
import type { ActivityFeedback } from "@/lib/activity-profile";
import { SafetySurvey } from "./refinement-survey";
import { GrowthAnalysis } from "./growth-analysis";
import { DailyWords } from "./daily-words";
import { SleepWorkspace } from "./sleep-workspace";
import { emptyBasicProfile, growthGoals } from "@/lib/basic-profile";
import { useRecommendations } from "./use-recommendations";
import { RecommendationSettings,RecommendationVisibility } from "./recommendation-controls";
import { emptyRecommendationMemory,type RecommendationIntent } from "@/lib/recommendation-model";
import { buildRoutineEvidence } from "@/lib/routine-evidence";
import { RoutineEvidencePanel } from "./routine-evidence-panel";
import { TimeGrowthProvider,type GrowthFlow } from "./time-growth-context";
import { ReviewSettings,TimeGrowthDialogs } from "./time-growth-dialogs";
import { useVisibleMinute } from "./use-visible-minute";
import { useDayRollover } from "./use-day-rollover";
import { useViewHistory } from "./use-view-history";
import { growthOf,syncGoalLinks,stackSourceId } from "@/lib/time-growth";
import { activeStacks,routineGoals,toggleStack,withoutStacked,type StackRow } from "@/lib/habit-stack";
import { deadlines as upcomingDeadlines } from "@/lib/backplan";
import type { TimeGrowth } from "@/lib/time-growth-model";

type View = "today" | "planner" | "analysis" | "supplements" | "report" | "inbody" | "sleep" | "settings" | "dog";
type Modal = "onboard" | "checkin" | "custom" | "schedule" | "inbody" | "delete" | "info" | "refine" | "safety" | "pet" | null;
const nav = [{id:"today",label:"실천 체크",short:"오늘",icon:CheckCheck},{id:"planner",label:"계획 세우기",short:"계획",icon:CalendarDays},{id:"supplements",label:"영양 정보",short:"영양",icon:Leaf},{id:"analysis",label:"성장 기록",short:"성장",icon:ChartNoAxesCombined},{id:"dog",label:"강아지",short:"강아지",icon:PawPrint},{id:"settings",label:"내 정보",short:"내 정보",icon:Settings}] as const;
const viewGroup=(view:View)=>view==="report"?"analysis":view==="sleep"?"today":view==="inbody"?"settings":view;
const icons = {sleep:Moon,food:Coffee,move:Dumbbell,mind:Heart};
const titles: Record<View, { title: string; subtitle: string }> = {
  dog:{title:"강아지와 함께 성장",subtitle:"오늘의 작은 실천을 함께 기억해요."},
  today:{title:"실천 체크",subtitle:"To-do를 확인하고, 실제로 끝낸 일을 기록해요."},
  planner:{title:"계획 세우기",subtitle:"일정과 To-do를 만들고, 원하는 시간에 배치해요."},
  analysis:{title:"성장 기록",subtitle:"계획의 시간 배분과 실제 실행 기록으로 다음 작은 변화를 찾아요."},
  supplements:{title:"영양 정보",subtitle:"일정에서 먼저 안내하고, 필요한 정보만 확인해 구체화해요."},
  report:{title:"성장 기록",subtitle:"잘한 일은 이어가고, 어려웠던 일은 더 작게 바꿔요."},
  inbody:{title:"InBody 기록",subtitle:"체성분 기록은 선택이에요. 생활패턴 분석에 맥락을 더해줘요."},
  sleep:{title:"내 관리",subtitle:"필요한 수면·복용·신체 기록을 한곳에서 챙겨요."},
  settings:{title:"내 정보",subtitle:"프로필·제품·목표·알림을 나에게 맞게 설정해요."},
};

async function api(path: string, options?: RequestInit) {
  const response = await fetch(path, { ...options, headers: { "Content-Type":"application/json", ...options?.headers } });
  const result = await response.json() as { error?: string; state: AppState | null; revision: number; day: Day; values: Partial<Inbody> };
  if (!response.ok) throw new Error(result.error ?? "요청을 완료하지 못했어요.");
  return result;
}
function Badge({ children, color = "coral" }: {children:ReactNode;color?:string}) { return <span className={`badge ${color}`}>{children}</span>; }
function Empty({ icon: Icon = FileText, title, children, action }: {icon?: typeof FileText;title:string;children:ReactNode;action?:ReactNode}) { return <div className="empty"><span className="empty-icon"><Icon size={28}/></span><h3>{title}</h3><p>{children}</p>{action}</div>; }
function Panel({ children, className = "" }: { children:ReactNode;className?:string }) { return <section className={`panel ${className}`}>{children}</section>; }
function SectionHead({ label, title, action }: {label?:string;title:string;action?:ReactNode}) { return <div className="section-head"><div>{label && <span className="eyebrow">{label}</span>}<h2>{title}</h2></div>{action}</div>; }

export default function RoutineFit({ user }: {user:{name:string;email:string}|null}) {
  const [state, setState] = useState<AppState|null>(null), [revision,setRevision] = useState(0);
  const [loading,setLoading] = useState(!!user), [loadError,setLoadError] = useState("");
  const [demo,setDemo] = useState(false), [view,setView] = useState<View>("today"), [modal,setModal] = useState<Modal>(null);
  const [busy,setBusy] = useState(false), [error,setError] = useState(""), [toast,setToast] = useState("");
  /** Undo offered beside the toast with this exact message: a planner step, or the planner screen's own history. */
  const [toastUndo,setToastUndo]=useState<{message:string;step?:PlannerStep;run?:()=>void}|null>(null);
  useSlidingChoice();
  const [accountMenu,setAccountMenu]=useState<"header"|"sidebar"|null>(null);
  const [growthDate,setGrowthDate]=useState(localDate());
  const [checkDate,setCheckDate]=useState(localDate());
  const [checkFilter,setCheckFilter]=useState<CheckFilter>("all");
  const [planDate,setPlanDate]=useState(localDate());
  const [firstScheduleDraft,setFirstScheduleDraft]=useState<FirstScheduleDraft|null>(null),[startScheduleGuide,setStartScheduleGuide]=useState(false);
  const stateReady=state!==null;
  useEffect(()=>{setFirstScheduleDraft(null);setStartScheduleGuide(false);},[user?.email,demo,stateReady]);
  const [quickCheck,setQuickCheck]=useState<{kind:"routine"|"planner";id:string;date:string;title:string;previous?:"done"|"partial"|"skipped"}|null>(null);
  const [checkReaction,setCheckReaction]=useState<string>();
  const [executionNotice,setExecutionNotice]=useState<string|null>(null);
  const [careNutrition,setCareNutrition]=useState<"doses"|"info"|null>(null);
  const [nutritionTarget,setNutritionTarget]=useState<{date:string;ingredient?:string}|null>(null);
  const [mobile,setMobile] = useState(false), [showDates,setShowDates] = useState(false);
  const [removed,setRemoved] = useState<{date:string;routine:Routine;status?:"done"|"partial"|"skipped";note?:string;feedback?:ActivityFeedback;reason?:string}|null>(null);
  const [draft,setDraft]=useState<{answers:Answers;step:number}>();
  const [editing,setEditing]=useState<Routine>();
  const [execution,setExecution]=useState<ExecutionDraft|null>(null);
  const [todoDraft,setTodoDraft]=useState<TodoExecutionDraft|null>(null);
  const [flow,setFlow]=useState<GrowthFlow|null>(null),clock=useVisibleMinute();
  const supplements=useSupplementJournal(state,demo);
  const [registerIngredient,setRegisterIngredient]=useState<string|null>(null);
  const recommendations=useRecommendations(state,demo);
  const pet=usePetCompanion(state,revision,demo,(next,rev)=>{setState(next);setRevision(rev);recommendations.saved(state,next);});
  const activityDoc=humanDocument(state,pet.result?.document);
  const saving = useRef(false);
  const desk=useDeskLayout();
  const contentRef = useRef<HTMLElement>(null);
  useChapterScroll(contentRef, state ? `${demo ? "demo" : "account"}:${view}:${view==="today"?checkDate:""}` : "landing", { resetPage: true });
  const today = localDate();
  useDayRollover(today,follow=>{setCheckDate(follow);setGrowthDate(follow);setPlanDate(follow);},!!modal||!!execution||!!todoDraft||!!flow);
  useViewHistory(view,!!state,v=>{if(Object.hasOwn(titles,v))go(v as View);},()=>{
    const dialog=[...document.querySelectorAll<HTMLDialogElement>("dialog[open]")].at(-1);
    if(dialog){dialog.dispatchEvent(new Event("cancel",{cancelable:true}));return true;}
    if(mobile){setMobile(false);return true;}
    return false;
  });
  const savedDay = state?.days.find(d => d.date === today);
  const day = savedDay&&state?{...savedDay,routines:holdUnsafeRoutines(savedDay.routines,savedDay.checkin,state.answers.movementLimit)}:savedDay;
  const checkDay=checkDate===today?day:state?.days.find(d=>d.date===checkDate);
  const a = state?.answers;
  const resolvedSchedule=state?scheduleForDate(state.schedule,state.planner,today):defaultSchedule;
  const load = async () => {
    if (!user) return;
    setLoading(true); setLoadError("");
    try { const data = await api("/api/state"); setState(data.state?withGrowthProfile(data.state):null); setRevision(data.revision); const requested=new URLSearchParams(window.location.search).get("view");if(requested&&Object.hasOwn(titles,requested)){setView(requested==="sleep"?"today":requested as View);if(requested==="sleep")setCheckFilter("care");} if (!data.state && new URLSearchParams(window.location.search).has("start")) setModal("onboard"); }
    catch(e) { setLoadError((e as Error).message); } finally {setLoading(false);}
  };
  useEffect(() => { void load(); }, []); // Initial identity is server-provided and stable for the document.
  useEffect(()=>{if(!checkReaction)return;const timer=setTimeout(()=>setCheckReaction(undefined),3600);return()=>clearTimeout(timer);},[checkReaction]);
  // On PC the notice floats over the columns, so it steps aside; the time can still be added from the item's own panel.
  useEffect(()=>{if(!desk||view!=="today"||!quickCheck&&!executionNotice)return;const timer=setTimeout(()=>{setQuickCheck(null);setExecutionNotice(null);},12000);return()=>clearTimeout(timer);},[desk,view,quickCheck,executionNotice]);
  useEffect(() => { if (!toast) return; const t=setTimeout(()=>setToast(""),toastUndo?.message===toast?8000:4500);return()=>clearTimeout(t); },[toast,toastUndo]);
  useEffect(()=>setToastUndo(undo=>undo?.run?null:undo),[view]); // That screen's history ends when it closes.
  async function persist(next: AppState, message?: string,intent?:RecommendationIntent) {
    const parsed=stateSchema.safeParse(next); if(!parsed.success) throw new Error("입력값을 확인해주세요. 일부 데이터가 올바르지 않아요.");
    if (!demo) { const {activityJournal:_records,...light}=parsed.data; const data = await api("/api/state",{method:"PUT",body:JSON.stringify({state:light,revision,intent,keepJournal:true})}); setRevision(data.revision); }
    setState(parsed.data);recommendations.saved(state,parsed.data,intent); if(message){setToast(message);setToastUndo(null);}
  }
  async function saveLifeBurden(lifeBurden:LifeBurdenSettings){
    if(!state||saving.current)throw Error("저장이 끝난 뒤 다시 시도해주세요.");
    saving.current=true;setBusy(true);
    try{await persist({...state,lifeBurden});}finally{saving.current=false;setBusy(false);}
  }
  async function saveTimeGrowth(growth:TimeGrowth,message:string,planner=state?.planner){
    if(!state||saving.current)throw new Error("저장이 끝난 뒤 다시 시도해주세요.");
    saving.current=true;setBusy(true);
    try{await persist({...state,...(planner?{planner}:{}),timeGrowth:syncGoalLinks(growth,planner)},message);}finally{saving.current=false;setBusy(false);}
  }
  async function perform(action:()=>Promise<void>) {
    if(saving.current)return; saving.current=true;setBusy(true);setError("");
    try{await action();}catch(e){setError((e as Error).message);}finally{saving.current=false;setBusy(false);}
  }
  const close = () => {if(!busy){setModal(null);setError("");}};
  const open = (m:Modal) => {setAccountMenu(null);if(m==="custom")setEditing(undefined);setError("");setModal(m);};
  const go = (v:View) => {setAccountMenu(null);if(v==="sleep"){setCheckDate(today);setCheckFilter("care");setView("today");}else setView(v);setMobile(false);setError("");};
  const planSelectedDate=()=>{setPlanDate(checkDate);go("planner");};
  const changeCheckDate=(date:string)=>{if(plannerDateSchema.safeParse(date).success)setCheckDate(date);};
  const goFromNav=(v:View)=>{if(v==="supplements"){setNutritionTarget({date:today});setCareNutrition(null);}go(v);};
  const showChecks=(date=today,filter:CheckFilter="all")=>{setCheckDate(date);setCheckFilter(filter);go("today");};
  const manualActivity=()=>{if(checkDate>today)return;setExecution({source:{kind:"manual",id:crypto.randomUUID(),date:checkDate},title:"직접 기록한 활동",type:"growth",minutes:10,...(checkDate!==today?{end:new Date(`${checkDate}T18:00:00+09:00`).toISOString()}:{})});};
  function endDemo(){setToastUndo(null);setFlow(null);setTodoDraft(null);setExecutionNotice(null);setQuickCheck(null);setDraft(undefined);setDemo(false);setState(null);setAccountMenu(null);setMobile(false);setModal(null);setRemoved(null);setEditing(undefined);if(user)void load();}
  function beginDemo() {setTodoDraft(null);setFirstScheduleDraft(null);setStartScheduleGuide(false);
    setExecutionNotice(null);setQuickCheck(null);
    pet.clear();supplements.clear();recommendations.clear();setExecution(null);setQuickCheck(null);setCheckReaction(undefined);setCareNutrition(null);
    setAccountMenu(null);setRemoved(null);setEditing(undefined);
    const answers:Answers = {...defaultAnswers,basic:{...emptyBasicProfile(),sleepRange:"5-7",exerciseRange:"under60",sittingRange:"over8"},name:"지우",sleepHours:6.5,vegetables:3,fish:1,dairy:2,stress:4,caffeineTime:"16:00",scheduleShiftHours:1,fruitVegGrams:250,legumeDays:2,wholegrainDays:3,processedMeatDays:1,moderateWeeklyMinutes:40,vigorousWeeklyMinutes:0,strengthAllGroups:"no"};
    const next:AppState={version:1,consentAt:new Date().toISOString(),consentVersion:"2026-10-growth-v1",answers,schedule:{...defaultSchedule},inbody:[],planner:firstSchedulePlanner(),days:[buildDay(answers,initialCheckin(answers),"core",defaultSchedule,[],undefined,today,true,{memory:emptyRecommendationMemory()})]};
    setDraft(undefined);setDemo(true);setState(next);setView("today");setRevision(0);
  }
  async function makeDay(answers:Answers, checkin:Checkin, mode:"core"|"full", schedule:Schedule, history:Day[], inbody?:Inbody, refresh=true,planner=state?.planner):Promise<Day> {
    if(demo)return buildPlannedDay(answers,checkin,mode,schedule,history,inbody,today,refresh,planner,{...(state?{memory:withoutStacked(recommendations.memory,state),goals:routineGoals(state,today)}:{memory:recommendations.memory}),evidence:state?buildRoutineEvidence({...state,planner,schedule},today,new Date(),checkin):undefined});
    const result=await api("/api/plan",{method:"POST",body:JSON.stringify({answers,checkin,mode,schedule,history,inbody,refresh,planner})});return result.day;
  }
  async function savePlanner(planner:Planner,change?:PlannerChange,morningFeedback?:AppState["morningFeedback"]) {
    if(!state||saving.current)throw new Error("저장이 끝난 뒤 다시 시도해주세요.");
    saving.current=true;setBusy(true);setError("");
    try{
      planner=registerFirstSchedule(state.planner,planner);
      const oldEvents=scheduleForDate(state.schedule,state.planner,today).events;
      const newEvents=scheduleForDate(state.schedule,planner,today).events;
      const c=day?.checkin??initialCheckin(state.answers);
      const changed=JSON.stringify([oldEvents,scheduleContext(state.schedule,state.planner,today,c)])!==JSON.stringify([newEvents,scheduleContext(state.schedule,planner,today,c)]);
      const history=change?.edit?editSavedBlockPlans(state.days,planner,change.edit,state.schedule):change?.remove?removeSavedBlockPlans(state.days,change.remove):change?.restorePlans?restoreSavedBlockPlans(state.days,change.restorePlans,state.schedule.wake):state.days;
      const d=changed?await makeDay(state.answers,day?.checkin??initialCheckin(state.answers),day?.mode??"core",state.schedule,history,state.inbody.at(-1),true,planner):undefined;
      const message=change?.message??(change?.edit?"연결된 모든 일정과 보관함의 내용을 수정했어요. 실천 기록은 유지됩니다.":change?.remove?"블록을 제거했어요. 지난 기록은 남아 있어요.":change?.restorePlans?"일정 블록을 복원했어요. 최신 실천 기록은 유지됩니다.":changed?"계획을 저장하고 오늘의 미완료 추천 루틴을 조정했어요.":"계획표를 저장했어요.");
      await persist({...state,...(state.activityJournal?{activityJournal:{...state.activityJournal,records:syncTodoRecordTitles(state,{...state,planner},state.activityJournal.records)}}:{}),...(morningFeedback?{morningFeedback}:{}),...(state.timeGrowth?{timeGrowth:syncGoalLinks(state.timeGrowth,planner)}:{}),planner,days:d?[...history.filter(x=>x.date!==today),d].sort((a,b)=>a.date.localeCompare(b.date)).slice(-90):history},message);
      if(change?.removed){const step=change.onUndo?null:plannerStep(state.planner??emptyPlanner(),planner,`‘${change.removed}’ 삭제`,state.days);if(change.onUndo||step)setToastUndo({message,...(step?{step}:{run:change.onUndo})});}
      if(state.planner?.todos?.some(t=>planner.todos?.some(n=>n.id===t.id&&n.title!==t.title)))await pet.reload();
    }catch(e){setError((e as Error).message);throw e;}finally{saving.current=false;setBusy(false);}
  }
  const undoRemoval=async()=>{
    const undo=toastUndo;setToast("");setToastUndo(null);
    if(undo?.run){undo.run();return;}
    if(!undo?.step||!state?.planner)return;
    try{await savePlanner(applyPlannerStep(state.planner,undo.step,"undo"),{restorePlans:undo.step.plans,message:`되돌렸어요: ${undo.step.label}`});}
    catch(e){setError(`${undo.step.label}: ${(e as Error).message} 되돌리지 않았어요.`);}
  };
  async function morningAction(proposal:MorningProposal,action:"accept"|"dismiss"){
    if(!state||saving.current)throw new Error("저장이 끝난 뒤 다시 시도해주세요.");
    const row=state.morningRecords?.find(r=>r.date===today);
    const fresh=row?morningProposals(state,row).find(p=>p.id===proposal.id):undefined;
    if(!fresh)throw new Error("오늘 컨디션과 최신 제안을 다시 확인해주세요.");
    const withFeedback=withMorningFeedback(state,{date:today,id:fresh.id,kind:fresh.kind,action:action==="dismiss"?"dismissed":fresh.blockId?"applied":"added",at:new Date().toISOString(),...(fresh.routine?{routineId:fresh.routine.id}:{})});
    if(action==="accept"&&fresh.blockId){
      if(pet.result?.document?.records.some(r=>!r.cancelled&&r.sources.some(s=>s.kind==="planner"&&s.id===fresh.blockId&&s.date===today)))throw new Error("실제 수행을 기록한 일정은 유지해요.");
      await savePlanner(applyMorningProposal(state.planner!,fresh,today),undefined,withFeedback.morningFeedback);return;
    }
    saving.current=true;setBusy(true);
    try{
      if(action==="accept"&&fresh.routine){
        const base=day??buildDay(state.answers,initialCheckin(state.answers),"core",resolvedSchedule,state.days,state.inbody.at(-1));
        if(base.routines.length>=MAX_DAILY_ROUTINES)throw new Error("오늘 루틴이 가득 찼어요. 목록에서 분량을 조절해주세요.");
        const next=reviseDayRoutines(base,holdUnsafeRoutines([...base.routines,fresh.routine],base.checkin,state.answers.movementLimit),resolvedSchedule);
        await persist({...withFeedback,days:[...state.days.filter(d=>d.date!==today),next].sort((a,b)=>a.date.localeCompare(b.date)).slice(-90)},"회복 활동을 오늘의 루틴에 담았어요.",{kind:"add",date:today,routineId:fresh.routine.id});
      }else await persist(withFeedback,"오늘은 이 제안을 넘겼어요. 다음 제안에 참고할게요.");
    }finally{saving.current=false;setBusy(false);}
  }
  function completeOnboarding(answers:Answers,start?:"planner") { void perform(async()=>{
    answers={...answers,activities:answers.activities??state?.answers.activities};
    const s=state?.schedule??{...defaultSchedule,wake:answers.wake,bed:answers.bed};
    const d=start==="planner"?undefined:await makeDay(answers,initialCheckin(answers),"core",s,state?.days??[],state?.inbody.at(-1));
    const next:AppState={...state,version:1,consentAt:new Date().toISOString(),consentVersion:"2026-10-growth-v1",answers,schedule:s,planner:state?.planner??(!state?firstSchedulePlanner():undefined),nutrition:state?.nutrition,growth:state?.growth,inbody:state?.inbody??[],days:d?[...(state?.days??[]).filter(x=>x.date!==today),d].slice(-90):state?.days??[]};
    await persist(next);setDraft(undefined);setModal(null);setCheckDate(today);setView(start==="planner"?"planner":"today");setToast(start==="planner"?"계획표부터 시작해요. 일정과 To-do를 담고 실제 수행을 확인하며 함께 성장해요.":"기초 정보로 작은 루틴을 준비했어요. 계획표를 작성하면 일정 분석과 루틴 조정이 시작돼요.");
  });}
  function generate(checkin:Checkin,mode:"core"|"full",schedule=state!.schedule,refresh=true,saveMorning=false) {void perform(async()=>{
    if(!state)return;
    const morning=saveMorning?captureMorning(state,checkin,pet.result?.document??null):null;
    const nextState=withMorning(state,morning);
    const effectiveCheckin=morning?.sleepHours!==null&&morning?.sleepHours!==undefined&&morning.sleepHours<=14
      ?{...checkin,sleep:morning.sleepHours,sleepKnown:true}:checkin;
    const d=await makeDay(state.answers,effectiveCheckin,mode,schedule,state.days,state.inbody.at(-1),refresh);
    await persist({...nextState,schedule,days:[...state.days.filter(x=>x.date!==today),d].sort((a,b)=>a.date.localeCompare(b.date)).slice(-90)},refresh?"컨디션을 저장하고 오늘 가능한 루틴으로 조정했어요.":"오늘 담은 루틴으로 전체 일정을 배치했어요.");setModal(null);setCheckDate(today);if(!refresh&&mode==="full")setView("planner");else setView("today");
  });}
  async function saveGrowth(growth:NonNullable<AppState["growth"]>){
    if(!state||saving.current)throw new Error("저장이 끝난 뒤 다시 시도해주세요.");
    saving.current=true;setBusy(true);try{await persist({...state,growth},"하루의 기록을 저장했어요.");}finally{saving.current=false;setBusy(false);}
  }
  function saveAnswers(answers:Answers,refine=false){void perform(async()=>{if(!state)return;const schedule=refine&&answers.basic?.focusTime&&answers.basic.focusTime!=="unknown"?{...state.schedule,peak:answers.basic.focusTime}:state.schedule;const d=refine?await makeDay(answers,answers.activities?{...(day?.checkin??initialCheckin(answers)),minutes:answers.available}:day?.checkin??initialCheckin(answers),day?.mode??"core",schedule,state.days,state.inbody.at(-1)):undefined;await persist({...state,answers,schedule,days:d?[...state.days.filter(x=>x.date!==today),d].sort((a,b)=>a.date.localeCompare(b.date)).slice(-90):state.days},refine?"목표와 가능 시간을 반영해 루틴을 조정했어요.":"영양 안내를 위한 확인 정보를 저장했어요.");setModal(null);});}
  async function saveActivityCategory(answers:Answers):Promise<Day>{
    if(!state||saving.current)throw new Error("저장이 끝난 뒤 다시 시도해주세요.");
    saving.current=true;setBusy(true);setError("");
    try{
      const d=await makeDay(answers,{...(day?.checkin??initialCheckin(answers)),minutes:answers.available},day?.mode??"core",state.schedule,state.days,state.inbody.at(-1));
      await persist({...state,answers,days:[...state.days.filter(x=>x.date!==today),d].sort((a,b)=>a.date.localeCompare(b.date)).slice(-90)},"이 분야의 답변과 추천을 저장했어요. 다음 분야는 나중에 이어갈 수 있어요.");
      return d;
    }catch(e){setError((e as Error).message);throw e;}finally{saving.current=false;setBusy(false);}
  }
  async function saveNutrition(nutrition:NutritionProfile){
    if(!state||saving.current)throw new Error("저장 후 다시 시도해주세요.");
    saving.current=true;setBusy(true);setError("");
    try{await persist({...state,nutrition},"음식·섭취 정보를 저장했어요. 선택에 맞춰 안내를 갱신했어요.");}catch(e){setError((e as Error).message);throw e;}finally{saving.current=false;setBusy(false);}
  }
  function setPlanningStyle(planningStyle:"spontaneous"|"planned"){void perform(async()=>{
    if(!state)return;await persist({...state,answers:{...state.answers,planningStyle}},"시작 방식을 바꿨어요. 기존 일정·기록은 유지됩니다.");setView(planningStyle==="planned"?"planner":"today");
  });}
  async function saveDay(next:Day,message:string,intent?:RecommendationIntent) {
    if(!state)return;await persist({...state,days:[...state.days.filter(d=>d.date!==next.date),next].sort((a,b)=>a.date.localeCompare(b.date)).slice(-90)},message,intent);
  }
  function addRoutine(r:Routine){void perform(async()=>{
    if(!state)return;
    const base=day??buildDay(state.answers,initialCheckin(state.answers),"core",resolvedSchedule,state.days,state.inbody.at(-1));
    if(!editing&&base.routines.length>=MAX_DAILY_ROUTINES)throw new Error(`오늘의 루틴은 최대 ${MAX_DAILY_ROUTINES}개까지 담을 수 있어요.`);
    if(!editing&&base.routines.some(x=>x.id===r.id))throw new Error("이미 오늘의 루틴에 담았어요.");
    await saveDay(reviseDayRoutines(base,holdUnsafeRoutines(editing?base.routines.map(x=>x.id===editing.id?r:x):[...base.routines,r],base.checkin,state.answers.movementLimit),resolvedSchedule),editing?"루틴 내용을 수정했어요. 실천 기록은 유지돼요.":"오늘의 루틴에 추가했어요.",!editing?{kind:"add",date:today,routineId:r.id}:undefined);setEditing(undefined);setModal(null);setCheckDate(today);
  });}
  function removeRoutine(id:string){void perform(async()=>{
    if(!state||!day)return;const routine=day.routines.find(r=>r.id===id);if(!routine)return;
    await saveDay(reviseDayRoutines(day,day.routines.filter(r=>r.id!==id),resolvedSchedule),"오늘 목록에서 제외했어요. 아래에서 되돌릴 수 있어요.",{kind:"remove",date:today,routineId:id});
    setRemoved({date:today,routine,status:day.statuses[id],note:day.notes[id],feedback:day.activityFeedback?.[id]});
  });}
  function undoRemove(){void perform(async()=>{
    if(!state||!day||!removed||removed.date!==today)return;
    if(day.routines.some(r=>r.id===removed.routine.id)){setRemoved(null);return;}
    const restored={...day,activityFeedback:{...day.activityFeedback,...(removed.feedback?{[removed.routine.id]:removed.feedback}:{})},statuses:{...day.statuses,...(removed.status?{[removed.routine.id]:removed.status}:{})},notes:{...day.notes,...(removed.note?{[removed.routine.id]:removed.note}:{})}};
    await saveDay(reviseDayRoutines(restored,[...day.routines,removed.routine],resolvedSchedule),"루틴과 실천 상태를 되돌렸어요.",{kind:"restore",date:today,routineId:removed.routine.id});setRemoved(null);
  });}
  async function petCommand(command:PetCommand){
    if(saving.current)throw Error("저장이 끝난 뒤 다시 시도해주세요.");saving.current=true;setBusy(true);setError("");
    try{const result=await pet.mutate(command);const message=petCompletionMessage(command,result);if(command.action==="record"&&!("duplicate" in result&&result.duplicate)){setQuickCheck(null);setExecutionNotice(message);setToast("");}else{setExecutionNotice(null);setToast(message);}}catch(e){setError((e as Error).message);throw e;}finally{saving.current=false;setBusy(false);}
  }
  function editExecution(record:PetExecution){const todoSource=record.sources.find(s=>s.kind==="todo"&&s.sessionId);if(todoSource&&!record.breaks?.length){setTodoDraft({date:todoSource.date,record,todoId:todoSource.id});return;}const source=record.sources[0];setExecution({source,title:record.title,type:record.type,minutes:Math.round(executionMinutes(record)),existing:record,...(source.kind==="sleep"?{fixedSleep:true,start:record.start,end:record.end}:{})});}
  function routineExecution(routine:Routine,value:"done"|"partial"="done",date=today){
    const targetDay=state?.days.find(d=>d.date===date);
    const source={kind:"routine" as const,id:routine.id,date},existing=executionFor(activityDoc,source);
    const block=state?.planner?.blocks.find(b=>routine.activity?.linkedEvent===`plan-${b.id}-${date}`),planned=block?plannerExecutionTimes(block,date):undefined;
    setExecution({source,title:routine.title,type:routineEffect(routine,state!.answers),minutes:targetDay?.activityFeedback?.[routine.id]?.actualMinutes??routine.activity?.goalMinutes??routine.minutes??10,status:value,existing,...(planned?{planned,end:planned.end}:date!==today?{end:new Date(`${date}T18:00:00+09:00`).toISOString()}:{})});
  }
  async function plannerExecution(block:PlannerBlock,date:string,value:PlannerMark){
    if(!state?.planner||date>today)throw Error("미래 일정은 실제 수행으로 기록할 수 없어요.");
    const source={kind:"planner" as const,id:block.id,date},existing=plannerTimeExecution(activityDoc.records,block,date);
    if(value==="clear"||value==="skipped"){
      if(existing)await petCommand({action:"cancel",id:existing.id,...(value==="skipped"?{replacementStatus:"skipped" as const}:{})});
      else {const previous=plannerTimeRecord(state.planner,block,date),relocated=previous&&(previous.blockId!==block.id||previous.date!==date),base=relocated?{...state.planner,records:state.planner.records?.filter(r=>r!==previous)}:state.planner;if(value==="skipped") {if(previous?.status!=="skipped")await savePlanner(recordOccurrence(base,block,date,"skipped",today));}else if(previous)await savePlanner(relocated?base:recordOccurrence(base,block,date,previous.status,today));}
      return;
    }
    if(existing){if(value==="done"&&plannerTimeRecord(state.planner,block,date)?.status==="done"){await petCommand({action:"cancel",id:existing.id});return;}editExecution(existing);if(value!=="edit")setExecution(old=>old?{...old,status:value}:old);return;}
    const planned=plannerExecutionTimes(block,date);
    setExecution({source,title:block.title,type:blockEffect(block),minutes:Math.max(1,Math.round(executionMinutes(planned))),status:value==="partial"||(value==="edit"&&state.planner.records?.some(r=>r.blockId===block.id&&r.date===date&&r.status==="partial"))?"partial":"done",planned,detailed:value==="partial",end:planned.end});
  }
  async function reuseActivity(record:PetExecution){
    if(!state)return;const planner=state.planner??emptyPlanner();
    if(planner.templates.some(t=>t.title===record.title.slice(0,60))){setToast("같은 이름의 보관함 블록이 있어요. 계획에서 꺼내 배치하세요.");setPlanDate(today);go("planner");return;}
    await savePlanner({...planner,templates:[...planner.templates,activityTemplate(record,crypto.randomUUID())]});
    setToast("내 블록으로 저장했어요. 계획의 보관함에서 시간에 배치하거나 반복 일정으로 바꾸세요.");setPlanDate(today);go("planner");
  }
  function sleepExecution(bed:SleepRecord,wake:SleepRecord){const source={kind:"sleep" as const,id:bed.sessionDate,date:bed.sessionDate};setExecution({source,title:"실제 수면 기록",type:"sleep",minutes:Math.round((Date.parse(wake.actualAt!)-Date.parse(bed.actualAt!))/60000),start:bed.actualAt!,end:wake.actualAt!,fixedSleep:true,existing:executionFor(activityDoc,source)});}
  async function savePendingExecution(draft:ExecutionDraft){
    if(saving.current||!state)throw Error("저장이 끝난 뒤 다시 시도해주세요.");
    if(draft.source.kind==="planner"&&state.planner){const block=state.planner.blocks.find(b=>b.id===draft.source.id);if(block){const previous=state.planner.records?.find(r=>r.blockId===block.id&&r.date===draft.source.date)?.status;if(previous!==(draft.status??"done"))await savePlanner(recordOccurrence(state.planner,block,draft.source.date,draft.status??"done",today));setExecutionNotice(null);setQuickCheck({kind:"planner",id:block.id,date:draft.source.date,title:block.title,previous});}return;}
    const targetDay=state.days.find(d=>d.date===draft.source.date);
    if(draft.source.kind==="routine"&&targetDay){saving.current=true;setBusy(true);try{await saveDay({...targetDay,statuses:{...targetDay.statuses,[draft.source.id]:draft.status??"done"}},"체크 완료 · 실제 시간은 미확인이에요.");setExecutionNotice(null);setQuickCheck({kind:"routine",id:draft.source.id,date:draft.source.date,title:draft.title,previous:targetDay.statuses[draft.source.id]});}finally{saving.current=false;setBusy(false);}}
  }
  function status(id:string,value:"done"|"partial"|"skipped",date=today) {
    if(date>today)return;const day=state?.days.find(d=>d.date===date);
    if(state&&day){const r=day.routines.find(r=>r.id===id),actual=executionFor(activityDoc,{kind:"routine",id,date});
      if(actual){if(day.statuses[id]===value)void petCommand({action:"cancel",id:actual.id}).catch(()=>{});else if(value==="skipped")void petCommand({action:"cancel",id:actual.id,replacementStatus:"skipped"}).catch(()=>{});else if(r)routineExecution(r,value,date);return;}

    }
    legacyStatus(id,value,date);
  }
  function legacyStatus(id:string,value:"done"|"partial"|"skipped",date=today) {void perform(async()=>{
    const day=state?.days.find(d=>d.date===date);if(!state||!day)return;const routine=day.routines.find(r=>r.id===id);
    const next=changeRoutineCheck(state,date,id,value,today),statuses=next.days.find(d=>d.date===date)!.statuses;
    await persist(next);
    if(routine&&statuses[id]&&statuses[id]!=="skipped"){setExecutionNotice(null);setQuickCheck({kind:"routine",id,date,title:routine.title,previous:day.statuses[id]});if(value!=="skipped")setCheckReaction(crypto.randomUUID());}else setQuickCheck(null);
  });}
  function addInbody(record:Inbody){void perform(async()=>{
    if(!state)return;await persist({...state,inbody:[...state.inbody,record].sort((a,b)=>a.measuredAt.localeCompare(b.measuredAt)).slice(-30)},"확인한 InBody 수치를 기록했어요. 운동 강도·식단 처방에는 사용하지 않아요.");setModal(null);
  });}
  async function exportData(){await perform(async()=>{
    if(!state)return;let sleepArchive:unknown;let supplementArchive=supplements.journal;
    if(!demo){const response=await fetch("/api/supplements",{cache:"no-store"});if(!response.ok)throw Error("복용 기록까지 포함해 내보내지 못했어요. 다시 시도해주세요.");supplementArchive=(await response.json()).journal;}
    if(!demo){const response=await fetch("/api/sleep");if(!response.ok)throw Error("수면 기록까지 포함해 내보내지 못했어요. 잠시 후 다시 시도해주세요.");const data=await response.json();sleepArchive={profile:data.profile,records:data.records};}
    let petArchive=pet.result?.document;if(!demo){const response=await fetch("/api/pet",{cache:"no-store"});if(!response.ok)throw Error("강아지 기록까지 포함해 내보내지 못했어요.");petArchive=(await response.json()).document;}
    let recommendationArchive:unknown=demo?{memory:recommendations.memory}:undefined;if(!demo){const response=await fetch("/api/recommendations?export=1");if(!response.ok)throw Error("개인화 추천 기록까지 내보내지 못했어요.");recommendationArchive=await response.json();}
    const url=URL.createObjectURL(new Blob([JSON.stringify({...state,...(sleepArchive?{sleepArchive}:{}),petArchive,recommendationArchive,supplementJournal:supplementArchive},null,2)],{type:"application/json"}));
    const link=document.createElement("a");link.href=url;link.download=`routine-fit-${today}.json`;link.click();URL.revokeObjectURL(url);setToast("내 데이터를 내려받았어요. 생활·건강정보가 포함되어 있으니 안전하게 보관해주세요.");
  });}
  function resetData(){void perform(async()=>{
    if(demo){beginDemo();setModal(null);setToast("체험 데이터만 초기화했어요. 계정에 저장된 데이터는 유지돼요.");return;}
    await api("/api/state",{method:"DELETE"});
    setDraft(undefined);setRemoved(null);setEditing(undefined);setState(null);setRevision(0);setAccountMenu(null);setMobile(false);setView("today");setModal("onboard");setToast("내 데이터를 초기화했어요. 로그인 계정은 유지되며 첫 질문부터 다시 시작할 수 있어요.");
  });}

  async function saveMedia(profile:MediaProfile){
    if(!state||saving.current)throw Error("저장이 끝난 뒤 다시 시도해주세요.");
    saving.current=true;setBusy(true);try{await persist({...state,media:profile});}finally{saving.current=false;setBusy(false);}
  }
  if(loading)return <div className="loading-screen"><Brand/><LoaderCircle className="spin"/><p>나의 루틴을 불러오고 있어요.</p></div>;
  if(loadError)return <div className="loading-screen"><Brand/><p role="alert">{loadError}</p><button className="button primary" onClick={load}>다시 불러오기</button><AccountSignOut className="text-link">로그아웃</AccountSignOut></div>;
  if(!state)return <><Landing user={user} onStart={()=>open("onboard")} onDemo={beginDemo}/>{toast&&<div className="toast" role="status"><CheckCheck size={18}/>{toast}</div>}<section className="import-banner"><strong>기존 ROUTINE FIT 기록이 있나요?</strong><p>기존 사이트에서 내려받은 JSON 파일로 루틴·일정·InBody 수치를 이어갈 수 있어요.</p><a className="button secondary" href="/import">기존 데이터 가져오기<Upload size={16}/></a></section>{modal==="onboard"&&<Onboarding draft={draft} onDraft={setDraft} busy={busy} error={error} onComplete={completeOnboarding} onClose={close}/>}</>;

  function todoExecution(todo:import("@/lib/planner-model").PlannerTodo,date:string){
    if(date>today){setError("미래의 To-do는 실제 수행으로 남길 수 없어요.");return;}
    setTodoDraft({date,todoId:todo.id,quick:true});
  }
  const minuteNow=clock?(clock.getUTCHours()*60+clock.getUTCMinutes()+540)%1440:12*60;
  const dueSoon=upcomingDeadlines(state,today,minuteNow,pet.result?.document);
  const toggleHabit=(id:string)=>void perform(async()=>{const next=toggleStack(growthOf(state),id,checkDate);await persist({...state,timeGrowth:next});if(next.stacks.find(s=>s.id===id)?.done.includes(checkDate))setCheckReaction(crypto.randomUUID());});
  const habitTime=({stack}:StackRow)=>{const source={kind:"manual" as const,id:stackSourceId(stack.id,checkDate),date:checkDate};setExecution({source,title:stack.title,type:blockEffect({category:stack.category} as PlannerBlock),minutes:stack.minutes,existing:executionFor(activityDoc,source),...(checkDate!==today?{end:new Date(`${checkDate}T18:00:00+09:00`).toISOString()}:{})});};
  const habits={minute:minuteNow,deadlines:dueSoon,onHabit:toggleHabit,onHabitTime:habitTime};
  const done=day?.routines.filter(r=>day.statuses[r.id]==="done").length??0;
  const total=day?.routines.filter(r=>!r.held||day.statuses[r.id]==="done").length??0;
  const progress=total?Math.round(done/total*100):0;
  const scores=analyze(state.answers);
  const onDesk=desk&&(view==="today"||view==="dog");
  // The phone page and the PC one-screen layout place the same parts differently.
  const evidencePanel=<RoutineEvidencePanel app={state} date={checkDate} day={checkDay} busy={busy} onRefresh={()=>generate(day?.checkin??initialCheckin(a!),day?.mode??"core",state.schedule,true)}/>;
  const morningPanel=<MorningInsights unavailable={!!modal||!!execution} state={state} busy={busy} onAction={morningAction} rows={state.morningRecords??[]} date={today} onCheckin={()=>open("checkin")} onPlan={planSelectedDate}/>;
  const sleepChecks=<SleepWorkspace initialRecords={demo?pet.sleepRecords:undefined} mode="checks" date={checkDate} demo={demo} initialBed={state.schedule.bed} initialWake={state.schedule.wake} onSettings={()=>go("settings")} onPetRecord={sleepExecution} onRecordsChange={pet.updateSleep}/>;
  const dayHistory=<>{activityDoc.records.filter(r=>!r.cancelled&&r.sources.some(src=>(src.kind==="manual"||src.kind==="todo")&&src.date===checkDate)).map(r=><div className="completed-routine-row" key={r.id}><Check size={16}/><span>{r.title} · 실제 {Math.round(executionMinutes(r))}분</span><button className="text-link" disabled={busy} onClick={()=>editExecution(r)}>수정</button><button className="text-link" disabled={busy} onClick={()=>void reuseActivity(r).catch(e=>setError(e.message))}>내 블록으로 저장</button></div>)}<PlannerActivityLog planner={state.planner} pet={activityDoc} date={checkDate} busy={busy} onPlan={planSelectedDate} onEdit={editExecution} onConfirm={(b,date)=>void plannerExecution(b,date,"edit")}/>{checkDay?.routines.filter(r=>checkDay.statuses[r.id]==="done"||checkDay.statuses[r.id]==="partial").map(r=><div className="completed-routine-row" key={r.id}><Check size={16}/><span>{r.title}</span><ExecutionState confirmed={!!executionFor(activityDoc,{kind:"routine",id:r.id,date:checkDate})}/><button className="text-link" disabled={busy} onClick={()=>status(r.id,checkDay.statuses[r.id] as "done"|"partial",checkDate)}>되돌리기</button><button className="text-link" disabled={busy||r.held} onClick={()=>routineExecution(r,checkDay.statuses[r.id] as "done"|"partial",checkDate)}>실제 시간</button></div>)}</>;
  const practiceTools=<>
        {checkDate===today&&<><FeaturePanel title="루틴 추천 관리" caption="추천 기준·다시 추천·제외 목록" emoji="⚙️" unavailable={!!modal||!!execution||!!registerIngredient}>        {day?.planningContext&&<div className="sp-routine-context"><span><CalendarDays size={16}/> {day.planningContext.date} 하루 계획의 일정 {day.planningContext.importedIds.length}개 반영 · {day.planningContext.burdenKnown?`정신적 부담 ${day.planningContext.mental}/5 · 육체적 피로 ${day.planningContext.physical}/5`:"예상 부담 미확인"} · 추천 시간 {day.planningContext.effectiveMinutes}분 이내</span><button className="text-link" onClick={()=>go("planner")}>계획표 보기</button></div>}
        {day&&<><div className="routine-day-context"><span><Sparkles size={15}/>{conditionSummary(day.checkin)}</span><b>남은 실천 {day.routines.filter(r=>!r.held&&day.statuses[r.id]!=="done").reduce((n,r)=>n+r.minutes,0)}분 · {day.routines.length}개</b></div>{day.warnings.map(w=><div className="note routine-warning" key={w}>{w}</div>)}</>}
        <div className="recommendation-caption"><span>{day?.recommendation?`나의 기록을 반영한 자동 추천 · 최대 ${day.recommendation.requested}개`:"실천·관심 기록에 맞춘 개인화 추천이 준비됐어요"}</span><div><button className="text-link" disabled={busy} onClick={()=>generate(day?.checkin??initialCheckin(a!),day?.mode??"core",state.schedule,true)}>개인화 루틴 다시 추천</button><button className="text-link" onClick={()=>go("settings")}>추천 설정</button></div></div>{removed?.date===today&&<div className="routine-undo" role="status"><span>“{removed.routine.title}”를 목록에서 제외했어요.</span><details><summary>제외 이유 (선택)</summary><Select label="이유에 맞춰 다음 추천을 조정해요" value={removed.reason??"generic"} options={{generic:"선택하지 않음",dislike:"마음에 들지 않아요",time:"시간이 부족해요",condition:"몸 상태 때문이에요",schedule:"일정이 바뀌었어요",cleanup:"완료 후 목록 정리",never:"다시 추천하지 않기"}} onChange={reason=>void perform(async()=>{await recommendations.change({action:"exclude",date:today,routineId:removed.routine.id,reason:reason as "generic"|"dislike"|"time"|"condition"|"schedule"|"cleanup"|"never"});setRemoved(old=>old?{...old,reason}:old);setToast("다음 추천에 참고할 이유를 저장했어요.");})}/></details><button className="text-link" disabled={busy} onClick={undoRemove}>되돌리기</button></div>}
</FeaturePanel>
        <FeaturePanel title="다른 루틴 찾아보기" caption="마음에 드는 활동을 오늘에 담기" emoji="🧩" unavailable={!!modal||!!execution||!!registerIngredient}>        {day&&<RoutineBuilder onRecommendationEvent={recommendations.track} nutrition={state.nutrition} answers={state.answers} day={day} inbody={state.inbody.at(-1)} busy={busy} onAdd={addRoutine}/>}</FeaturePanel></>}
        <FeaturePanel title="시작·마무리 글귀" caption="하루의 시작과 끝에 읽는 한 문장" emoji="🌅" unavailable={!!modal||!!execution||!!registerIngredient}><DailyWords key={checkDate} date={checkDate} growth={state.growth} busy={busy} onSave={saveGrowth}/></FeaturePanel>
  </>;
  const openCheckin=day?.checkin??initialCheckin(a!);
  // One description of a routine, shown in the phone card's dialog and in the PC side panel.
  const routineDetail=(r:Routine)=>{if(!checkDay)return null;const s=checkDay.statuses[r.id];return <div className="routine-detail-content"><div className="routine-detail-tools"><button className="text-link" disabled={busy||checkDate!==today} onClick={()=>{setEditing(r);open("custom");setEditing(r);}}>내용 수정</button><button className="text-link" disabled={busy||checkDate!==today||activeStacks(growthOf(state)).some(x=>x.routineId===r.id)} onClick={()=>setFlow({kind:"stack",routine:r})}>습관으로 이어 붙이기</button><button className="text-link" disabled={busy||checkDate!==today} onClick={()=>removeRoutine(r.id)}>오늘 목록에서 제외</button></div><RoutineMedia routine={r}/><RoutineGuidance guide={guidanceForRoutine(r,state.answers,state.nutrition??null)}/><RoutineSources routine={r}/><details><summary>추천 이유와 쉬운 대안</summary><p>{r.reason}</p><p><b>시간이 없다면</b> {r.fallback}</p></details><div className="routine-secondary"><button disabled={busy||checkDate>today||(r.held&&s!=="partial")} className={s==="partial"?"selected":""} onClick={()=>status(r.id,"partial",checkDate)}>조금 했어요</button><button disabled={busy||checkDate>today||(r.held&&s!=="skipped")} className={s==="skipped"?"selected":""} onClick={()=>status(r.id,"skipped",checkDate)}>오늘은 어려워요</button></div>{s&&s!=="skipped"&&<div className="pet-record-tag"><span>{executionFor(activityDoc,{kind:"routine",id:r.id,date:checkDate})?"실천 반영 완료":"체크 완료 · 시간 미확인"}</span><button className="text-link" disabled={busy||checkDate>today||r.held} onClick={()=>routineExecution(r,s==="partial"?"partial":"done",checkDate)}>실제 시간 확인·수정</button></div>}{r.activity&&s&&!executionFor(activityDoc,{kind:"routine",id:r.id,date:checkDate})&&<ActivityFeedbackForm key={`${r.id}-${checkDay.activityFeedback?.[r.id]?.recordedAt??"empty"}`} routine={r} initial={checkDay.activityFeedback?.[r.id]} busy={busy} onSave={async feedback=>{if(saving.current)throw new Error("저장이 끝난 뒤 다시 시도해주세요.");saving.current=true;setBusy(true);try{await saveDay({...checkDay,activityFeedback:{...checkDay.activityFeedback,[r.id]:feedback}},"실제 시간과 피드백을 저장했어요. 주간 목표는 유지돼요.");}finally{saving.current=false;setBusy(false);}}}/>}{s==="skipped"&&<Select label="어려웠던 이유 (선택)" value={checkDay.notes[r.id]??""} options={{"":"선택하지 않음",time:"시간 부족",tired:"피곤함",forgot:"잊었어요",pain:"몸이 불편함",schedule:"일정 변경",unsuitable:"루틴이 맞지 않음"}} onChange={reason=>void perform(async()=>{await saveDay({...checkDay,notes:{...checkDay.notes,[r.id]:reason}},"다음 계획을 위해 이유를 기록했어요.");})}/>}</div>;};
  return <MediaProvider profile={state.media} busy={busy} demo={demo} onSave={saveMedia}><TimeGrowthProvider value={{growth:growthOf(state),today,deadlines:dueSoon,open:setFlow}}><div className="app-shell rf-v2" data-desk={onDesk?view:undefined}>
    <aside className={`sidebar ${mobile?"open":""}`}>
      <div className="sidebar-brand"><Brand/><button className="mobile-close icon-button" aria-label="메뉴 닫기" onClick={()=>setMobile(false)}><X size={20}/></button></div>
      <div className="workspace-label">MY GROWTH SPACE</div>
      <nav aria-label="주 메뉴">{nav.map(({id,label,short,icon:Icon})=><button key={id} className={`nav-item ${viewGroup(view)===id?"active":""}`} aria-label={desk?(label.includes(short)?label:`${label}, ${short}`):undefined} aria-current={viewGroup(view)===id?"page":undefined} onClick={()=>goFromNav(id)}><Icon size={19}/><span className="nav-label">{label}</span><span className="nav-short">{short}</span>{id==="today"&&total>0&&<small>{done}/{total}</small>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="sidebar-tip"><span className="tip-icon"><Sparkles size={19}/></span><b>작게 시작해도 괜찮아요</b><p>나에게 맞는 속도로,<br/>꾸준히 이어가는 작은 습관.</p><button onClick={()=>open("info")}>ROUTINE FIT 알아보기 <ArrowUpRight size={14}/></button></div>

      <div className="sidebar-profile"><ProfileMenu name={a!.name} email={user?.email} placement="sidebar" open={accountMenu==="sidebar"} busy={busy} demo={demo} onOpenChange={open=>setAccountMenu(open?"sidebar":null)} onSettings={()=>go("settings")} onProfile={()=>open("onboard")} onExport={()=>void exportData()} onReset={()=>open("delete")} onExitDemo={endDemo}/></div></div>
    </aside>
    {mobile&&<button className="sidebar-scrim" aria-label="메뉴 닫기" onClick={()=>setMobile(false)}/>}
    <div className="app-main">{!onDesk&&<header className="topbar"><div className="breadcrumb"><button className="mobile-menu icon-button" aria-label="메뉴 열기" onClick={()=>setMobile(true)}><Menu size={21}/></button><span>나의 성장 기록</span><ChevronRight size={13}/><b>{nav.find(n=>n.id===viewGroup(view))?.label??"설정"}</b></div><div className="top-actions"><span className="storage-status"><span/>{demo?"예시 · 서버 미저장":busy?"저장 중…":"계정에 저장됨"}</span><button className="icon-button" aria-label="서비스 안내" onClick={()=>open("info")}><CircleHelp size={19}/></button><ProfileMenu name={a!.name} email={user?.email} placement="header" open={accountMenu==="header"} busy={busy} demo={demo} onOpenChange={open=>setAccountMenu(open?"header":null)} onSettings={()=>go("settings")} onProfile={()=>open("onboard")} onExport={()=>void exportData()} onReset={()=>open("delete")} onExitDemo={endDemo}/></div></header>}
    <main className="content" data-space={view} ref={contentRef}>
      {demo&&<div className="demo-banner"><span><Sparkles size={16}/>예시 데이터로 체험 중이에요. 변경 내용은 서버에 저장되지 않아요.</span>{user?<button onClick={()=>{setDraft(undefined);setDemo(false);setState(null);open("onboard");}}>내 정보로 시작 <ArrowRight size={14}/></button>:<a href="/sign-in">로그인하고 시작 <ArrowRight size={14}/></a>}</div>}
      {!onDesk&&<div className="page-heading"><div><div className="eyebrow">{view==="today"?"A LITTLE BETTER, EVERY DAY":"YOUR DAILY GROWTH COMPANION"}</div><h1>{titles[view].title}</h1><p>{titles[view].subtitle}</p></div>{view==="today"?<div className="check-date-picker"><label htmlFor="check-date">확인할 날짜</label><input id="check-date" type="date" value={checkDate} onInput={e=>changeCheckDate(e.currentTarget.value)} onChange={e=>changeCheckDate(e.currentTarget.value)}/>{checkDate!==today&&<button className="text-link" onClick={()=>setCheckDate(today)}>오늘</button>}</div>:<div className="date-wrap"><button className="date-chip" onClick={()=>setShowDates(v=>!v)} aria-expanded={showDates}><CalendarDays size={16}/>{new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",month:"long",day:"numeric",weekday:"short"}).format(new Date())}</button>{showDates&&<div className="date-note">모든 기록은 한국 시간 기준이에요.<br/>이전 날짜의 실천은 주간 리포트에서 확인해요.</div>}</div>}</div>}
      {error&&!modal&&<div className="error-banner" role="alert">{error}<button onClick={()=>setError("")} aria-label="오류 닫기"><X size={16}/></button></div>}

      {viewGroup(view)==="settings"&&<div className="space-tabs" role="group" aria-label="내 정보 메뉴">{([["settings","기본·목표"],["inbody","신체 기록"]] as const).map(([id,label])=><button key={id} aria-pressed={view===id} onClick={()=>go(id)}>{label}</button>)}</div>}
      {view==="dog"&&<>{onDesk&&<header className="desk-head"><div className="desk-title"><h1>{pet.result?.document?.name??"강아지"}</h1><p>기록한 만큼 함께 자라요</p></div></header>}<PetHome pet={pet.result} busy={busy} loading={pet.loading} error={pet.error} onCommand={petCommand} onRecord={setExecution} onCheckin={()=>open("checkin")} onSettings={()=>go("settings")} desk={onDesk&&pet.result?{growth:<CompanionProgress part="growth" app={state} pet={pet.result} busy={busy} onSave={saveLifeBurden} onEdit={editExecution}/>,state:<CompanionProgress part="state" app={state} pet={pet.result} busy={busy} onSave={saveLifeBurden} onEdit={editExecution}/>}:undefined}/>{!onDesk&&pet.result?.document&&<CompanionProgress app={state} pet={pet.result} busy={busy} onSave={saveLifeBurden} onEdit={editExecution}/>}</>}
      {quickCheck&&(view==="today"||(view==="planner"&&quickCheck.kind==="planner"))&&<div className="quick-check-saved" role="status"><span><ExecutionState confirmed={false}/> {quickCheck.date!==today&&`${quickCheck.date} · `}{quickCheck.title} · 걸린 시간도 적으면 성장 기록과 강아지에 반영돼요.</span><button className="text-link" disabled={busy} onClick={()=>{if(quickCheck.kind==="routine"){const r=state.days.find(d=>d.date===quickCheck.date)?.routines.find(r=>r.id===quickCheck.id);if(r)routineExecution(r,"done",quickCheck.date);}else{const b=state.planner?.blocks.find(b=>b.id===quickCheck.id);if(b)void plannerExecution(b,quickCheck.date,"edit").catch(e=>setError(e.message));}setQuickCheck(null);}}>실제 시간도 기록</button><button className="text-link" disabled={busy} onClick={()=>{if(quickCheck.kind==="routine")void perform(async()=>{const targetDay=state.days.find(d=>d.date===quickCheck.date);if(!targetDay)return;const statuses={...targetDay.statuses};if(quickCheck.previous)statuses[quickCheck.id]=quickCheck.previous;else delete statuses[quickCheck.id];await saveDay({...targetDay,statuses},"완료 체크를 되돌렸어요.");setQuickCheck(null);});else{const b=state.planner?.blocks.find(b=>b.id===quickCheck.id);if(b)void savePlanner(recordOccurrence(state.planner!,b,quickCheck.date,quickCheck.previous??"done",today)).then(()=>setQuickCheck(null)).catch(e=>setError(e.message));}}}>되돌리기</button><button className="icon-button" aria-label="완료 안내 닫기" onClick={()=>setQuickCheck(null)}><X size={15}/></button></div>}
      {executionNotice&&(view==="today"||view==="planner"||view==="dog")&&<div className="execution-result" role="status"><div><ExecutionState confirmed/><p>{executionNotice}</p><small>실제 수행 기록을 반영했어요. 성장은 활동 종류·실제 시간·하루 한도에 따라 달라져요.</small></div><button className="text-link" onClick={()=>{setExecutionNotice(null);go("dog");}}>강아지 상태 보기</button><button className="icon-button" aria-label="실천 반영 안내 닫기" onClick={()=>setExecutionNotice(null)}><X size={15}/></button></div>}
      {view==="settings"&&<details className="panel style-settings"><summary>하루를 시작하는 방식</summary><PlanningStyleChoice value={a!.planningStyle} busy={busy} onChange={setPlanningStyle}/></details>}
      {view==="today"&&onDesk&&<DeskToday {...habits} app={state} date={checkDate} day={checkDay} records={activityDoc.records} store={supplements} pet={pet.result} busy={busy} unavailable={!!modal||!!execution||!!todoDraft||!!flow} checkReaction={checkReaction} openCare={checkFilter==="care"}
        onDate={date=>{setCheckFilter("all");changeCheckDate(date);}} onPlan={planSelectedDate} onPet={()=>go("dog")} onGrowth={()=>{setGrowthDate(checkDate);go("analysis");}} onManage={()=>{setCareNutrition("doses");go("supplements");}} onCheckin={()=>open("checkin")} onCustom={()=>open("custom")} onBasic={()=>generate(openCheckin,"core")} onManual={manualActivity} onChecked={()=>setCheckReaction(crypto.randomUUID())}
        onEvent={(b,date,mark)=>void plannerExecution(b,date,mark).catch(e=>setError(e.message))} onRoutine={id=>status(id,"done",checkDate)}
        onEnergy={energy=>generate({...paceCheckin(openCheckin,openCheckin.pace??"usual"),energy,energyKnown:true,reported:true,morning:true,sleepKnown:false,activityMode:energy<=2?"light":"same"},day?.mode??"core",state.schedule,true,true)}
        onSavePlanner={savePlanner} onRecordTodo={todoExecution} routineDetail={routineDetail} routineTracker={(r,index)=>(!r.source||r.source==="auto")&&checkDay?<RecommendationVisibility routineId={r.id} date={checkDay.date} kind="recommendation_view" batchId={checkDay.recommendation?.batchId} position={r.basis?.position??index} onEvent={recommendations.track}/>:null}
        sleep={sleepChecks} morning={morningPanel} history={dayHistory} practice={<>{evidencePanel}{practiceTools}</>}
        tools={<button className="icon-button" aria-label="서비스 안내" onClick={()=>open("info")}><CircleHelp size={18}/></button>}/>}
      {view==="today"&&!onDesk&&<>
        {checkDate===today&&morningPanel}
        <TodayChecks {...habits} app={state} date={checkDate} day={checkDay} filter={checkFilter} onFilter={setCheckFilter} store={supplements} pet={pet.result} busy={busy} onPlan={planSelectedDate} onManage={()=>go("settings")} onCheckin={()=>open("checkin")} onCustom={()=>open("custom")} onPet={()=>go("dog")} onSavePlanner={savePlanner} onRecordTodo={todoExecution} onRecord={(b,date)=>void plannerExecution(b,date,"done").catch(e=>setError(e.message))} onBasic={()=>generate(day?.checkin??initialCheckin(a!),"core")} checkReaction={checkReaction} onChecked={()=>setCheckReaction(crypto.randomUUID())} onManual={manualActivity}
          recommendation={evidencePanel}
          health={sleepChecks}
          records={dayHistory}>
        {checkDay?<div className="routine-list">{checkDay.routines.filter(r=>checkDay.statuses[r.id]!=="done"&&!activeStacks(growthOf(state)).some(x=>x.routineId===r.id)).map((r,index)=>{const Icon=icons[r.category];const s=checkDay.statuses[r.id];return <article className={`routine-card ${s==="done"?"completed":""}`} key={r.id} data-auto-index={(!r.source||r.source==="auto")?checkDay.routines.filter(x=>checkDay.statuses[x.id]!=="done"&&(!x.source||x.source==="auto")).findIndex(x=>x.id===r.id):undefined}>{(!r.source||r.source==="auto")&&<RecommendationVisibility routineId={r.id} date={checkDay.date} kind="recommendation_view" batchId={checkDay.recommendation?.batchId} position={r.basis?.position??index} onEvent={recommendations.track}/>}<button className="routine-check" disabled={busy||checkDate>today||(r.held&&s!=="done")} aria-label={`${r.title} ${s==="done"?"완료 취소":"완료"}`} aria-pressed={s==="done"} onClick={()=>status(r.id,"done",checkDate)}>{s==="done"?<Check size={18}/>:<span>{String(index+1).padStart(2,"0")}</span>}</button><div className="routine-icon" data-category={r.category}><Icon size={21}/></div><div className="routine-copy"><div><span className="category-label">{categoryLabels[r.category]}</span><span className="routine-when">{r.when}</span><span className={`routine-source ${r.source??"auto"}`}>{routineSourceLabel(r)}</span></div><h3>{r.title}</h3>{r.held&&<p className="hold-notice" role="status">오늘은 보류 · 이전 실천 기록은 유지해요. 몸 상태를 확인하기 전에는 활동하지 마세요.</p>}<p className="routine-brief">{r.detail}</p>{r.basis&&(!r.source||r.source==="auto")&&<p className="routine-basis"><span>기록 기반 제안</span>{r.basis.reasons[0]}{r.minutes>5&&checkDate===today&&<button type="button" className="text-link" disabled={busy} onClick={()=>{setEditing({...r,minutes:Math.max(5,Math.floor(r.minutes/2/5)*5)});setError("");setModal("custom");}}>분량 줄여보기</button>}</p>}<FeaturePanel title="자세히 보기" caption="방법·참고 자료·실행 기록·수정" unavailable={!!modal||!!execution}>{routineDetail(r)}</FeaturePanel></div><div className="routine-card-tools"><button className="text-link" disabled={busy||checkDate!==today} onClick={()=>{setEditing(r);setError("");setModal("custom");}}>수정</button><span className="duration"><Clock3 size={13}/>{r.minutes>0?`${r.minutes}분`:r.activity?.linkedEvent?"일정에 포함":"분량 확인"}</span><button className="icon-button routine-remove" disabled={busy||checkDate!==today} onClick={()=>removeRoutine(r.id)} aria-label={`${r.title} 오늘 목록에서 제외`} title="오늘 목록에서 제외"><X size={15}/></button></div></article>;})}</div>:<Panel><Empty icon={Sun} title={checkDate===today?"작은 실천부터 시작해요":"이 날짜에 저장된 루틴이 없어요"} action={checkDate===today?<button className="button primary" onClick={()=>generate(initialCheckin(a!),"core")}>설문 없이 기본 루틴 보기</button>:<button className="button secondary" onClick={planSelectedDate}>이 날짜 계획하기</button>}>{checkDate===today?"등록한 일정과 기존 정보를 먼저 활용해요.":"저장된 일정은 위에서 확인하고, 새로운 추천은 계획에서 준비해요."}</Empty></Panel>}
        </TodayChecks>

        {practiceTools}
      </>}
      {view==="planner"&&<ScheduleWorkspace firstDraft={firstScheduleDraft} onFirstDraft={setFirstScheduleDraft} startGuide={startScheduleGuide} onGuideOpened={()=>setStartScheduleGuide(false)} onPet={()=>go("dog")} onQuickTodo={date=>setTodoDraft({date,quick:true})} onEditActual={editExecution} executionRecords={activityDoc.records} initialDate={planDate} onChecks={date=>showChecks(date)} dialogOpen={!!modal||!!execution||!!todoDraft||!!flow||!!registerIngredient} recommendationMemory={recommendations.memory} state={state} busy={busy} onRecord={plannerExecution} onTodoChecked={()=>setCheckReaction(crypto.randomUUID())} onRecordTodo={todoExecution} onSave={savePlanner} onGenerate={()=>generate(day?.checkin??initialCheckin(a!),"core",state.schedule,true)} onSettings={()=>open("schedule")}/>}
      {viewGroup(view)==="analysis"&&<GrowthAnalysis onEditActual={editExecution} onBasic={()=>open("onboard")} date={growthDate} onDate={setGrowthDate} unavailable={!!modal||!!execution||!!todoDraft||!!registerIngredient||!!flow} state={state} pet={pet.result?.document} loading={pet.loading} error={pet.error} onPlan={()=>go("planner")} onRefine={()=>open("refine")} legacy={a!.basic?.origin==="legacy"?<details><summary>기존 상세 건강 설문 분석 보기</summary><LifestyleAnalysis answers={{...a!,basic:undefined}} onEdit={()=>open("onboard")}/></details>:undefined} weeklyReport={<><SupplementWeekReport date={growthDate} store={supplements} app={state}/><Report date={growthDate} state={state} onCheckin={()=>open("checkin")}/>{pet.result?.document&&<PetEffortPanel pet={pet.result}/>}{pet.result?.document&&<PetHistory pet={pet.result} busy={busy} onEdit={editExecution} onCommand={petCommand}/>}</>}/> }
      {view==="sleep"&&<SleepWorkspace initialRecords={demo?pet.sleepRecords:undefined} demo={demo} initialBed={state.schedule.bed} initialWake={state.schedule.wake} onPetRecord={sleepExecution} onRecordsChange={pet.updateSleep}/> }
      {view==="supplements"&&<NutritionWorkspace store={supplements} app={state} initialTab={careNutrition==="doses"?"products":"overview"} information={date=><><ScheduleNutrition state={state} date={date} busy={busy} onSave={saveNutrition} onRegister={setRegisterIngredient} onPlan={()=>go("planner")} onInspect={ingredient=>setNutritionTarget({date:date,ingredient})}/><details className="panel space-secondary" open={!!nutritionTarget?.ingredient}><summary>일정 추천·식품·성분·iHerb 제품 보기</summary><div className="nutrition-return"><button className="button secondary" onClick={()=>go("today")}>실천 체크로 가기<ArrowRight size={15}/></button><button className="text-link" onClick={()=>open("checkin")}>오늘 컨디션 수정</button></div><NutritionGuide hideSchedule onRegister={setRegisterIngredient} key={`${demo?"demo":"account"}-nutrition-${date}-${nutritionTarget?.ingredient??"overview"}`} state={state} busy={busy} onSave={saveNutrition} onEdit={()=>open("safety")} onPlan={()=>go("planner")} initialDate={date} initialIngredient={nutritionTarget?.ingredient}/></details></>}/> }
      {view==="inbody"&&<><SectionHead label="OPTIONAL BODY INSIGHTS" title="나의 체성분 기록" action={<button className="button primary" onClick={()=>open("inbody")}><Plus size={16}/>InBody 등록</button>}/>{state.inbody.length?<><div className="inbody-summary">{[{label:"최근 체중",value:state.inbody.at(-1)!.weight,unit:"kg"},{label:"골격근량",value:state.inbody.at(-1)!.muscle,unit:"kg"},{label:"체지방률",value:state.inbody.at(-1)!.fat,unit:"%"}].map(m=><Panel key={m.label}><p>{m.label}</p><strong>{m.value}<small>{m.unit}</small></strong><span>{state.inbody.at(-1)!.measuredAt} 측정</span></Panel>)}</div><details className="panel"><summary>체성분 측정 이력·관리</summary><div className="record-table"><table><thead><tr><th>측정일</th><th>체중</th><th>골격근량</th><th>체지방률</th><th>관리</th></tr></thead><tbody>{[...state.inbody].reverse().map((r,i)=><tr key={`${r.measuredAt}-${i}`}><td>{r.measuredAt}</td><td>{r.weight} kg</td><td>{r.muscle} kg</td><td>{r.fat}%</td><td><button className="icon-button" disabled={busy} aria-label={`${r.measuredAt} 기록 삭제`} onClick={()=>void perform(()=>persist({...state,inbody:state.inbody.filter((_,idx)=>idx!==state.inbody.length-1-i)},"체성분 기록을 삭제했어요."))}><Trash2 size={15}/></button></td></tr>)}</tbody></table></div></details></>:<Panel><Empty icon={ScanLine} title="InBody가 없어도 루틴은 충분해요" action={<button className="button secondary" onClick={()=>open("inbody")}><Upload size={16}/>결과지 등록하기</button>}>최근 결과지가 있다면 선택적으로 등록해보세요.<br/>숫자를 직접 입력하거나 이미지 자동 인식을 시도할 수 있어요.</Empty></Panel>}{state.inbody.length>1&&<section className="panel"><h3>이전 측정과의 변화</h3><div className="basic-facts">{(["weight","muscle","fat"] as const).map(key=>{const latest=state.inbody.at(-1)!,previous=state.inbody.at(-2)!,delta=Math.round((latest[key]-previous[key])*10)/10;return <span key={key}>{{weight:"체중",muscle:"골격근량",fat:"체지방률"}[key]} <b>{delta>0?"+":""}{delta}{key==="fat"?"%p":"kg"}</b></span>;})}</div><small>{state.inbody.at(-2)!.measuredAt} → {state.inbody.at(-1)!.measuredAt} · 같은 측정 조건에서 비교해요.</small></section>}<div className="note">체성분은 측정 조건에 따라 달라질 수 있어요. 같은 조건의 추이를 참고하며, InBody만으로 영양소 결핍을 추정하지 않습니다.</div></>}
      {view==="settings"&&<div className="settings-grid space-settings"><Panel><h2>나의 프로필</h2><div className="profile-summary"><div className="avatar large">{a!.name.slice(0,1)}</div><div><h3>{a!.name}</h3><p>{goalLabels[a!.goal]} · 하루 {a!.available}분</p><small>{demo?"예시 체험":user?.email}</small></div></div><button className="button secondary" onClick={()=>open("onboard")}>기초 정보 수정</button></Panel>
        <FeatureAction title="복용 제품·시간" caption={`${supplements.journal.products.filter(p=>p.active).length}개 제품 사용 중`} emoji="💊" onClick={()=>{setCareNutrition("doses");go("supplements");}}/>
        <FeaturePanel sheet title="수면 목표·알림" caption="취침·기상 목표 설정" emoji="🌙">
          <SleepWorkspace initialRecords={demo?pet.sleepRecords:undefined} mode="settings" demo={demo} initialBed={state.schedule.bed} initialWake={state.schedule.wake}/>
        </FeaturePanel>
        <FeatureAction title="실천 체크" caption="일정·루틴·복용·수면 기록" emoji="✅" onClick={()=>showChecks(today)}/>
        <FeaturePanel sheet title="한 주 마무리" caption="주간 리뷰를 하는 요일과 시각" emoji="🗓️"><p>고른 요일이 되면 오늘 화면에 5분 리뷰가 나타나요. 메일이나 푸시는 보내지 않아요.</p><ReviewSettings state={state} busy={busy} onSaveGrowth={saveTimeGrowth}/></FeaturePanel>
        <FeaturePanel sheet title="식사 기록 알림" caption="점심·저녁 기록 안내 메일" emoji="🍽️"><MealReminderSettings demo={demo}/></FeaturePanel>
        <FeaturePanel sheet title="책·음악 취향" caption="책 분야와 음악 장르 선택" emoji="🎧"><MediaSettings/></FeaturePanel>
        <FeaturePanel sheet title="개인화 추천" caption="추천 기준과 반영된 취향 확인" emoji="✨">
          <RecommendationSettings memory={recommendations.memory} error={recommendations.error} busy={busy} onChange={recommendations.change}/>
          <MLLearningStatus demo={demo} busy={busy}/>
        </FeaturePanel>
        <FeaturePanel sheet title="사모예드 설정" caption="이름·표시·움직임 설정" emoji="🐾">
          <PetSettings key={pet.result?.document?.lifecycleId??"not-adopted"} pet={pet.result} busy={busy} onCommand={petCommand}/>
        </FeaturePanel>
        <FeatureAction title="관심 분야·루틴 목표" caption="하고 싶은 활동과 목표 설정" emoji="🎯" expanded={modal==="refine"} onClick={()=>open("refine")}/>
        <FeaturePanel sheet title="내 데이터·초기화" caption="기록 내려받기와 초기화" emoji="🗂️" unavailable={!!modal}>
          <p>영양제 복용 계획·최근 90일 복용 기록, 일정·루틴·수면·강아지 기록, 분기 목표·습관·주간 리뷰와 지난 분기 결과를 계정에 저장해요. 내려받기와 전체 초기화에 포함돼요.</p>
          <div className="settings-actions">
            <button className="button secondary" onClick={exportData}><Download size={15}/>내 데이터 내려받기</button>
            <a className="button secondary" href="/import">이전 데이터 가져오기 안내</a>
            <button className="button danger" onClick={()=>open("delete")}>내 데이터 초기화</button>
          </div>
        </FeaturePanel>
        <FeaturePanel sheet title="서비스·영양 정보 안내" caption="추천 범위와 참고 기준 확인" emoji="ℹ️">
          <p>일정과 자기보고를 바탕으로 루틴·영양 정보를 안내해요. 결핍이나 질병을 진단하지 않으며, 제품 라벨·약물 상호작용 전체를 자동 검증하지 않아요. iHerb는 검색 또는 사용자가 등록한 상품 주소로 연결하며 가격·재고·결제 API는 사용하지 않아요.</p>
        </FeaturePanel>
      </div>}
      {!onDesk&&<footer className="app-footer"><span>ROUTINE FIT <i/>Small steps. Better days.</span><span>자기개발·일상관리를 위한 참고 정보 · 의료적 진단 및 처방이 아닙니다.</span></footer>}
    </main><nav className="space-bottom-nav" aria-label="모바일 주요 메뉴">{nav.map(({id,label,icon:Icon})=><button key={id} aria-current={viewGroup(view)===id?"page":undefined} onClick={()=>goFromNav(id)}><Icon size={19}/>{label}</button>)}</nav></div>
    <PetCelebration pet={pet.result}/>
    {todoDraft&&<TodoExecutionDialog key={todoDraft.record?.id??`${todoDraft.date}:${todoDraft.start??"quick"}`} app={state} draft={todoDraft} busy={busy} onSave={petCommand} onClose={()=>setTodoDraft(null)}/>}
    {execution&&(execution.source.kind==="planner"&&execution.planned&&!execution.existing&&!execution.detailed?<PlannerCompletionDialog draft={execution} companion={!!pet.result?.document} document={activityDoc} busy={busy} onSave={petCommand} onClose={()=>setExecution(null)} onLater={()=>savePendingExecution(execution)} onDetailed={partial=>setExecution(old=>old?{...old,detailed:true,status:partial?"partial":old.status,minutes:partial?Math.min(30,old.minutes):old.minutes}:old)}/>:<ExecutionConfirmDialog currentFullness={pet.result?.view?.stats.fullness} key={`${execution.existing?.id??execution.source.id}-${execution.source.date}`} draft={execution} companion={!!pet.result?.document} document={activityDoc} busy={busy} onSave={petCommand} onClose={()=>setExecution(null)} onLater={!execution.existing&&execution.source.kind!=="manual"&&execution.source.kind!=="sleep"&&execution.source.kind!=="todo"?()=>savePendingExecution(execution):undefined}/>)}
    {toast&&<div className="toast" role="status"><CheckCheck size={18}/>{toast}{toastUndo?.message===toast&&<button type="button" disabled={busy} onClick={()=>void undoRemoval()}>되돌리기</button>}</div>}
    {registerIngredient!==null&&<SupplementProductDialog ingredient={registerIngredient||undefined} busy={supplements.busy} onClose={()=>{if(!supplements.busy)setRegisterIngredient(null);}} onSave={async product=>{await supplements.mutate({action:"save",product});setRegisterIngredient(null);setToast("복용 계획을 저장했어요. 오늘의 체크에서도 확인할 수 있어요.");}}/>}
    {modal==="pet"&&<Dialog title="사모예드와 나의 실천" onClose={close} wide><PetHome pet={pet.result} busy={busy} loading={pet.loading} error={pet.error} onCommand={petCommand} onRecord={setExecution} onCheckin={()=>open("checkin")} onSettings={()=>{close();go("settings");}}/></Dialog>}
    {modal==="onboard"&&<Onboarding initial={a} draft={draft} onDraft={setDraft} busy={busy} error={error} onComplete={completeOnboarding} onClose={close}/>}
    {modal==="refine"&&<ActivityWizard onAdd={addRoutine} state={state} onMediaSave={saveMedia} onResultsClose={()=>{close();go("today");}} onPlan={()=>{close();go("planner");}} busy={busy} error={error} onComplete={saveActivityCategory} onClose={close}/>}
    {modal==="safety"&&<SafetySurvey nutrition={state.nutrition} initial={a!} busy={busy} error={error} onComplete={answers=>saveAnswers(answers)} onClose={close}/>}
    {modal==="checkin"&&<DailyCheckin style={a!.planningStyle} hasActivities={!!a!.activities?.profiles.some(p=>p.enabled)} onPlan={()=>{close();go("planner");}} initial={day?.checkin??initialCheckin(a!)} busy={busy} error={error} preview={c=>buildPlannedDay(a!,c,day?.mode??"core",state.schedule,state.days,state.inbody.at(-1),today,true,state.planner,{memory:recommendations.memory,evidence:buildRoutineEvidence(state,today,new Date(),c)})} onSubmit={c=>generate(c,day?.mode??"core",state.schedule,true,true)} onClose={close}/>}
    {modal==="custom"&&<CustomRoutineDialog initial={editing} busy={busy} error={error} onSubmit={addRoutine} onClose={close}/>}
    {modal==="schedule"&&<ScheduleForm initial={state.schedule} busy={busy} error={error} onSubmit={s=>generate(day?.checkin??initialCheckin(a!),"full",s,false)} onClose={close}/>}
    {modal==="inbody"&&<InbodyForm demo={demo} busy={busy} error={error} onSubmit={addInbody} onClose={close}/>}
    {modal==="delete"&&<ResetDataDialog demo={demo} busy={busy} error={error} onClose={close} onExport={()=>void exportData()} onConfirm={resetData}/>}
    {modal==="info"&&<Dialog title="일정에서 시작하는 첫 실천" subtitle="일정 정리 → 실천 확인 → 강아지와 성장" onClose={close}><FirstStepsGuide onPlan={()=>{close();setStartScheduleGuide(true);go("planner");}} onChecks={()=>{close();showChecks(today);}} onPet={()=>{close();go("dog");}} onSkip={()=>{close();go("planner");}}/></Dialog>}
    {flow&&!execution&&<TimeGrowthDialogs flow={flow} state={state} pet={pet.result?.document} today={today} minute={minuteNow} busy={busy} deadlines={dueSoon} onFlow={setFlow} onSaveGrowth={saveTimeGrowth} onSavePlanner={savePlanner} onPlan={date=>{setPlanDate(date);go("planner");}}/>}
  </div></TimeGrowthProvider></MediaProvider>;
}

function Brand(){return <a className="brand" href="/" aria-label="ROUTINE FIT 홈"><img src="/mark.svg" width="33" height="33" alt=""/><span>ROUTINE<span>FIT</span><small>내 일상에 맞는 작은 성장</small></span></a>;}
function WellnessArt(){return <div className="wellness-art" aria-hidden="true"><div className="art-orbit orbit-one"/><div className="art-orbit orbit-two"/><div className="art-orbit orbit-three"/><div className="art-core"><Heart size={43} strokeWidth={1.8}/></div><div className="art-float art-moon"><Moon size={24}/></div><div className="art-float art-leaf"><Leaf size={24}/></div><div className="art-float art-move"><Activity size={25}/></div><span className="art-dot dot-one"/><span className="art-dot dot-two"/><span className="art-spark">✦</span></div>;}
function Landing({user,onStart,onDemo}:{user:{name:string;email:string}|null;onStart:()=>void;onDemo:()=>void}){
 return <div className="landing"><header className="landing-header"><Brand/><div><span className="landing-header-note">오늘의 작은 실천, 나다운 성장</span>{user?<button className="button secondary" onClick={onStart}>내 루틴 만들기<ArrowRight size={15}/></button>:<a className="button secondary" href="/sign-in">로그인<ArrowUpRight size={15}/></a>}</div></header><main><div className="landing-hero"><div><Badge><Sparkles size={13}/>YOUR DAILY GROWTH COMPANION</Badge><h1>바쁜 하루에도,<br/>성장은 <em>나답게.</em></h1><p>공부·독서·생활 정리부터 휴식까지.<br/>일정과 To-do를 정리하고,<br/>실천하며 강아지와 함께 성장해요.</p><div className="landing-actions">{user?<button className="button primary" onClick={onStart}>내 계획표 시작하기<ArrowRight size={18}/></button>:<a className="button primary" href="/sign-in">로그인하고 시작하기<ArrowRight size={18}/></a>}<button className="button secondary" onClick={onDemo}>먼저 체험해보기<ArrowUpRight size={16}/></button></div><div className="landing-trust"><ShieldCheck size={15}/>닉네임으로 시작 · 실천을 기록 · 강아지와 성장</div></div><div className="landing-visual"><WellnessArt/><div className="floating-task task-one"><span className="routine-icon" data-category="move"><Dumbbell size={20}/></span><div><small>오늘의 작은 실천</small><b>점심 먹고, 10분 산책</b></div><span className="task-tick"><Check size={16}/></span></div><div className="floating-task task-two"><span className="routine-icon" data-category="sleep"><Moon size={20}/></span><div><small>나에게 맞춘 작은 루틴</small><b>하루를 편안하게 마무리</b></div></div><span className="visual-caption">SMALL STEPS. BETTER DAYS.</span></div></div><section className="landing-flow"><div><span className="eyebrow">HOW IT FITS YOUR DAY</span><h2>내 일정에서 시작해, 기록으로 나에게 맞게</h2></div><div className="landing-steps">{[["01","닉네임으로 가볍게 시작","기초 정보는 필요할 때 선택 입력"],["02","일정과 To-do를 정리","시간표에 배치하고 실제 수행을 확인"],["03","강아지와 함께 성장","내 실천이 만든 변화와 성장 기록"]].map(([n,title,desc])=><article key={n}><span>{n}</span><h3>{title}</h3><p>{desc}</p></article>)}</div></section><p className="landing-disclaimer">일정·실천 기록 기반 자기개발과 선택적 건강·영양정보를 제공하는 서비스입니다. 의료적 진단·처방을 제공하지 않습니다.</p></main><footer className="landing-footer"><Brand/><span>Small steps for your own growth.</span></footer></div>;
}




function ScheduleForm({initial,busy,error,onSubmit,onClose}:{initial:Schedule;busy:boolean;error:string;onSubmit:(s:Schedule)=>void;onClose:()=>void}) {
  const[s,set]=useState<Schedule>(initial),[localError,setLocalError]=useState("");
  const [event,setEvent]=useState({title:"",start:"09:00",end:"18:00",breakStart:"",breakEnd:""});
  const time=(key:"wake"|"bed"|"breakfast"|"lunch"|"dinner",label:string)=><Input key={key} type="time" label={label} value={s[key]} required onChange={v=>set({...s,[key]:v})}/>;
  const submit=()=>{const issues=scheduleErrors(s);if(issues.length){setLocalError(issues.join("\n"));return;}setLocalError("");onSubmit(s);};
  return <Dialog title="내 하루의 빈칸에 건강 더하기" subtitle="일정이 겹치면 알려드려요. 고정 일정을 먼저 입력해주세요." onClose={onClose} wide><form onSubmit={e=>{e.preventDefault();submit();}}><div className="form-grid">{time("wake","기상시간")}{time("bed","취침시간")}{time("breakfast","아침식사 희망시간")}{time("lunch","점심식사 희망시간")}{time("dinner","저녁식사 희망시간")}<Input type="number" label="편도 이동시간 (분)" value={s.commute} min={0} max={180} onChange={v=>set({...s,commute:Number(v)})}/><Input type="number" label="아침 준비시간 (분)" value={s.preparation} min={0} max={120} onChange={v=>set({...s,preparation:Number(v)})}/><Select label="추천 활동 선호" value={s.exercise} options={{walk:"가벼운 걷기",stretch:"가벼운 스트레칭"}} onChange={v=>set({...s,exercise:v as Schedule["exercise"]})}/><Select label="집중이 잘되는 시간" value={s.peak} options={{morning:"오전",afternoon:"오후",evening:"저녁"}} onChange={v=>set({...s,peak:v as Schedule["peak"]})}/><Input type="number" label="일정 사이 여유시간 (분)" hint="추가 루틴을 넣을 때 이 간격을 확보해요." value={s.buffer} min={5} max={30} onChange={v=>set({...s,buffer:Number(v)})}/><div className="form-span"><Toggle label="집에서 간단한 식사 준비가 가능해요" checked={s.cooking} onChange={cooking=>set({...s,cooking})}/></div></div>
  <div className="fixed-events"><h3>변경할 수 없는 고정 일정</h3><p className="muted">출근·수업·회의·가족 돌봄 등을 입력하세요. 최대 20개까지 등록할 수 있어요. 종료가 시작보다 이르면 다음 날 종료로 처리해요. 업무 중 식사가 가능하면 쉬는 시간도 입력하세요.</p>{s.events.map(e=><div className="fixed-event" key={e.id}><Clock3 size={16}/><b>{e.start}–{e.end}{e.end<=e.start?" (다음 날)":""}</b><span>{e.title}{e.breakStart?` · 휴식 ${e.breakStart}–${e.breakEnd}`:""}</span><button type="button" className="icon-button" aria-label={`${e.title} 삭제`} onClick={()=>set({...s,events:s.events.filter(x=>x.id!==e.id)})}><X size={16}/></button></div>)}<div className="event-inputs"><Input label="일정 이름" value={event.title} placeholder="예: 출근 · 업무" onChange={v=>setEvent({...event,title:v.slice(0,60)})}/><Input label="시작" type="time" value={event.start} onChange={v=>setEvent({...event,start:v})}/><Input label="종료" type="time" value={event.end} onChange={v=>setEvent({...event,end:v})}/><Input label="일정 중 쉬는 시간 시작 (선택)" type="time" value={event.breakStart} onChange={v=>setEvent({...event,breakStart:v})}/><Input label="쉬는 시간 종료 (선택)" type="time" value={event.breakEnd} onChange={v=>setEvent({...event,breakEnd:v})}/><button className="button secondary" type="button" disabled={!event.title.trim()||s.events.length>=20} onClick={()=>{if(!event.start||!event.end)return;set({...s,events:[...s.events,{...event,breakStart:event.breakStart||undefined,breakEnd:event.breakEnd||undefined,id:crypto.randomUUID()}]});setEvent({...event,title:""});}}><Plus size={16}/>추가</button></div></div>
  {scheduleOverlapWarnings(s).length>0&&<div className="sp-overlap-summary"><b>시간이 겹쳐도 저장할 수 있어요.</b>{scheduleOverlapWarnings(s).map((w,i)=><p key={i}>{w}</p>)}</div>}
  {(localError||error)&&<p className="form-error" role="alert">{localError||error}</p>}<div className="dialog-actions"><button className="button secondary" type="button" disabled={busy} onClick={onClose}>취소</button><button className="button primary" disabled={busy}>{busy?"일정을 배치하고 있어요…":"하루 전체 계획 생성"}<CalendarDays size={16}/></button></div></form></Dialog>;
}


function Report({state,onCheckin,date}:{state:AppState;onCheckin:()=>void;date:string}) {
  const today=localDate();
  const dates=Array.from({length:7},(_,i)=>addDate(mondayOf(date),i));
  const days=state.days.filter(d=>dates.includes(d.date)&&Object.keys(d.statuses).length>0);
  const total=days.reduce((n,d)=>n+d.routines.filter(r=>!r.held||!!d.statuses[r.id]).length,0),done=days.reduce((n,d)=>n+d.routines.filter(r=>d.statuses[r.id]==="done").length,0);
  const partial=days.reduce((n,d)=>n+d.routines.filter(r=>d.statuses[r.id]==="partial").length,0);
  const rate=total?Math.round(done/total*100):0;
  const skipped=days.flatMap(d=>d.routines.filter(r=>d.statuses[r.id]==="skipped"));
  const weakest=Object.entries(categoryLabels).map(([k,label])=>({key:k,label,count:skipped.filter(r=>r.category===k).length})).sort((a,b)=>b.count-a.count)[0];
  return <><div className="report-period"><Badge color="neutral"><CalendarDays size={14}/>{dates[0]} — {dates[6]}</Badge><span>한국 시간 기준 월~일 · 기록한 {days.length}일</span></div><div className="report-metrics"><Panel><span>루틴 완료율</span><strong>{rate}<small>%</small></strong><p>생성한 {total}개 중 {done}개 완료</p></Panel><Panel><span>작은 실천의 합</span><strong>{done+partial}<small>개</small></strong><p>완료 {done}개 · 부분 완료 {partial}개</p></Panel><Panel><span>기록한 날</span><strong>{days.filter(d=>Object.keys(d.statuses).length).length}<small>일</small></strong><p>루틴 상태를 하나 이상 기록한 날</p></Panel></div>
    <details className="panel report-schedule-records"><summary>일정 수행 기록 · 선택한 주</summary><p>완료 {state.planner?.records?.filter(r=>dates.includes(r.date)&&r.status==="done").length??0}개 · 일부 진행 {state.planner?.records?.filter(r=>dates.includes(r.date)&&r.status==="partial").length??0}개 · 미진행 {state.planner?.records?.filter(r=>dates.includes(r.date)&&r.status==="skipped").length??0}개</p><p className="muted">수업·알바 등 일정 기록은 건강 루틴 완료율과 별도로 집계해요. 미기록을 실패로 간주하지 않아요.</p>{state.planner?.records?.filter(r=>dates.includes(r.date)).map(r=><p key={`${r.blockId}-${r.date}`}>{r.date} · {r.title} · {r.status==="done"?"완료":r.status==="partial"?"일부 진행":"미진행"}</p>)}</details>
    <Panel><SectionHead label="YOUR SELECTED WEEK" title="하루하루 쌓아가는 실천"/><div className="week-chart">{dates.map(date=>{const d=days.find(d=>d.date===date);const n=d?.routines.filter(r=>d.statuses[r.id]==="done").length??0;const pct=d?.routines.length?n/d.routines.length*100:0;return <div className={`week-column ${date===today?"is-today":""}`} key={date}><span>{d?`${n}/${d.routines.length}`:"—"}</span><div className="week-bar-track"><div style={{height:`${pct}%`}}/></div><b>{new Intl.DateTimeFormat("ko-KR",{weekday:"short",timeZone:"Asia/Seoul"}).format(new Date(`${date}T12:00:00+09:00`))}</b><small>{date.slice(5).replace("-",".")}</small></div>;})}</div><p className="panel-caption">완료한 루틴만 완료율에 포함해요. 기록 없는 날은 ‘—’로 표시하고 분모에서 제외합니다.</p></Panel>
    <div className="report-insights"><Panel><div className="insight-icon"><Sparkles size={23}/></div><h3>{done+partial?`${done+partial}번, 나를 위한 선택을 했어요.`:"첫 실천을 기록해볼까요?"}</h3><p>{done+partial?"완벽하지 않아도 괜찮아요. 반복할 수 있는 작은 행동이 남는 것이 중요해요.":"체크인 후 루틴의 완료·부분 완료·미완료를 남기면 변화가 보이기 시작해요."}</p><button className="text-link" onClick={onCheckin}>오늘의 컨디션에 맞게 조정<ArrowRight size={15}/></button></Panel><Panel><div className="insight-icon green"><RefreshCw size={23}/></div><h3>다음 루틴은 이렇게 조정해요</h3><p>{weakest.count?`${weakest.label} 루틴이 ${weakest.count}번 어려웠어요. 최근 실행률이 낮으면 다음 생성 시 루틴 수와 운동시간을 줄여요.`:"최근 실행 기록과 오늘의 컨디션을 함께 참고해 계획을 만들어요. 데이터가 쌓이면 난이도를 더 알맞게 조정할 수 있어요."}</p><small>자동 반영 시점: 다음 체크인과 계획 생성</small></Panel></div>
  </>;
}

function InbodyForm({demo,busy,error,onSubmit,onClose}:{demo:boolean;busy:boolean;error:string;onSubmit:(r:Inbody)=>void;onClose:()=>void}) {
  const [v,set]=useState({measuredAt:localDate(),height:"",weight:"",muscle:"",fat:"",bmr:""});
  const [image,setImage]=useState(""),[file,setFile]=useState<File|null>(null),[recognizing,setRecognizing]=useState(false),[notice,setNotice]=useState("");
  const [confirmed,setConfirmed]=useState(false),[providerConsent,setProviderConsent]=useState(false);
  useEffect(()=>()=>{if(image)URL.revokeObjectURL(image);},[image]);
  const choose=(f?:File)=>{if(!f)return;if(!["image/png","image/jpeg","image/webp"].includes(f.type)||f.size>5*1024*1024){setNotice("5MB 이하의 PNG, JPG, WEBP 이미지를 선택해주세요.");return;}setFile(f);setImage(URL.createObjectURL(f));setNotice("");setConfirmed(false);};
  const recognize=async()=>{if(!file||!providerConsent)return;if(file.size>2.8*1024*1024){setNotice("자동 인식은 2.8MB 이하 이미지를 사용해주세요. 더 큰 이미지는 수치를 직접 입력할 수 있어요.");return;}setRecognizing(true);setNotice("");try{if(demo)throw new Error("예시 체험에서는 외부 OCR로 이미지를 보내지 않아요. 수치를 직접 입력해보세요.");const content=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(",")[1]);reader.onerror=reject;reader.readAsDataURL(file);});const result=await api("/api/inbody/ocr",{method:"POST",body:JSON.stringify({content})});set(prev=>({...prev,...Object.fromEntries(Object.entries(result.values).map(([k,v])=>[k,String(v)]))}));setNotice("읽어온 값은 틀릴 수 있어요. 결과지와 비교하고 직접 확인해주세요.");}catch(e){setNotice((e as Error).message);}finally{setRecognizing(false);}};
  const submit=()=>{const parsed=inbodySchema.safeParse({...v,bmr:v.bmr?Number(v.bmr):undefined});if(!parsed.success){setNotice(parsed.error.issues.map(i=>`${i.path.join(".")}: ${i.message}`).join("\n"));return;}if(v.measuredAt>localDate()){setNotice("측정일은 오늘 또는 이전 날짜를 선택해주세요.");return;}if(confirmed)onSubmit(parsed.data);};
  return <Dialog title="InBody 결과를 더할까요?" subtitle="선택 사항이에요. 지금 건너뛰고 나중에 등록해도 괜찮아요." onClose={onClose} wide><div className="inbody-form-layout"><div><label className="upload-area"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>choose(e.target.files?.[0])}/>{image?<img src={image} alt="선택한 InBody 결과지"/>:<><ScanLine size={35}/><b>결과지 이미지 선택</b><span>PNG, JPG, WEBP · 최대 5MB</span></>}</label>{file&&<><label className="check-choice ocr-consent"><input type="checkbox" checked={providerConsent} onChange={e=>setProviderConsent(e.target.checked)}/>자동 인식을 위해 Google Vision으로 결과지를 전송하는 데 동의합니다. 서비스에는 원본을 보관하지 않아요.</label><button className="button secondary full-width" disabled={!providerConsent||recognizing||busy} onClick={recognize}>{recognizing?<LoaderCircle size={16} className="spin"/>:<ScanLine size={16}/>}이미지 자동 인식 시도</button></>}<p className="muted text-small">이름·생년월일 등 불필요한 식별정보는 가리고 업로드해주세요. 자동 인식은 2.8MB 이하 이미지를 사용하며, OCR 연결 전에는 직접 입력을 이용할 수 있어요.</p></div><form onSubmit={e=>{e.preventDefault();submit();}}><div className="form-grid"><div className="form-span"><Input label="측정일" type="date" value={v.measuredAt} required onChange={n=>{set({...v,measuredAt:n});setConfirmed(false);}}/></div>{[["height","키 (cm)",100,230],["weight","체중 (kg)",25,300],["muscle","골격근량 (kg)",5,100],["fat","체지방률 (%)",2,65],["bmr","기초대사량 (kcal, 선택)",500,4000]].map(([key,label,min,max])=><Input key={String(key)} label={String(label)} type="number" value={v[key as keyof typeof v]} min={Number(min)} max={Number(max)} required={key!=="bmr"} onChange={n=>{set({...v,[key]:n});setConfirmed(false);}}/>)}</div><label className="check-choice confirm-values"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required/>결과지와 수치를 비교해 확인했어요.</label>{(notice||error)&&<p className="form-error" role="status">{notice||error}</p>}<div className="dialog-actions"><button type="button" className="button secondary" disabled={busy} onClick={onClose}>지금은 건너뛰기</button><button className="button primary" disabled={!confirmed||busy||recognizing}>{busy?"저장 중…":"확인한 수치 저장"}<Check size={15}/></button></div></form></div></Dialog>;
}
