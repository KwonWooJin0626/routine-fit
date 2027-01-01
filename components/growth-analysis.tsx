"use client";
import {useMemo,useState,type ReactNode} from "react";
import {ChevronLeft,ChevronRight} from "lucide-react";
import {FeaturePanel} from "./feature-panel";
import {FeatureAction} from "./feature-panel";
import {QuarterPanel} from "./quarter-view";
import {useTimeGrowth} from "./time-growth-context";
import {quarterOf,quarterRange} from "@/lib/time-growth";
import type {AppState} from "@/lib/model";
import type {PetDocument,PetExecution} from "@/lib/pet-model";
import {humanDocument} from "@/lib/activity-journal";
import {effectLabels} from "@/lib/pet-model";
import {addDate} from "@/lib/planner";
import {plannerDateSchema} from "@/lib/planner-model";
import {lifestyleCharts,timeLabel,timePercent,type ChartPeriod,type ChartBasis,type TimeCategory} from "@/lib/lifestyle-charts";
import {sleepRanges,exerciseRanges,sittingRanges} from "@/lib/basic-profile";
import {LifestyleCharts,TimePie,LoadChart} from "./lifestyle-charts";

/** A viewport overview; long histories and explanations stay in accessible dialogs. */
export function GrowthAnalysis({state,onPlan,onRefine,onLegacy,pet,loading=false,error="",date,onDate,unavailable=false,onBasic,weeklyReport,legacy,onEditActual}:{onEditActual?:(record:PetExecution)=>void;onBasic?:()=>void;date:string;onDate:(date:string)=>void;unavailable?:boolean;state:AppState;onPlan:()=>void;onRefine:()=>void;onLegacy?:()=>void;pet?:PetDocument|null;loading?:boolean;error?:string;weeklyReport?:ReactNode;legacy?:ReactNode}){
 const [range,setRange]=useState<"chart"|"quarter">("chart"),tools=useTimeGrowth();
 const [period,setPeriod]=useState<ChartPeriod>("week"),[basis,setBasis]=useState<ChartBasis>("planned"),[chart,setChart]=useState<"time"|"load">("time"),[selected,setSelected]=useState<TimeCategory|null>(null);
 const planned=useMemo(()=>lifestyleCharts(state,date,period,"planned",pet),[state,date,period,pet]);
 const actual=useMemo(()=>lifestyleCharts(state,date,period,"actual",pet),[state,date,period,pet]);
 const data=basis==="planned"?planned:actual,b=state.answers.basic;
 const chosen=data.slices.find(s=>s.key===selected)??data.slices.find(s=>s.key!=="unregistered")??data.slices[0];
 const actualPending=!state.activityJournal&&(loading||!!error),pending=basis==="actual"&&actualPending,step=period==="week"?7:1;
 const move=(amount:number)=>{const next=addDate(date,amount);if(plannerDateSchema.safeParse(next).success)onDate(next);};
 return <section className="growth-workspace" aria-label="성장 기록 한눈에 보기">
  <header className="gw-heading"><div><h1>성장 기록</h1><p>{range==="quarter"?"석 달 동안 들인 시간과 이룬 것을 따로 보여 드려요.":"계획한 시간과 실천한 시간을 함께 살펴봐요."}</p></div><button type="button" className="text-link" onClick={onRefine}>목표·가능 시간 조정</button></header>
  <div className="gw-controls" aria-label="성장 기록 기간과 기준">
   <div className="lc-toggle" role="group" aria-label="분석 기간">{([["day","하루"],["week","주간"]] as const).map(([value,label])=><button type="button" key={value} aria-pressed={range==="chart"&&period===value} onClick={()=>{setRange("chart");setPeriod(value);}}>{label}</button>)}{tools&&<button type="button" aria-pressed={range==="quarter"} onClick={()=>setRange("quarter")}>분기</button>}</div>
   {range==="chart"&&<><div className="gw-date"><button type="button" className="icon-button" aria-label={period==="week"?"이전 주 분석":"이전 날짜 분석"} onClick={()=>move(-step)}><ChevronLeft size={17}/></button><label><span className="gw-sr">분석 기준 날짜</span><input type="date" value={date} onChange={e=>{if(plannerDateSchema.safeParse(e.target.value).success)onDate(e.target.value);}}/></label><button type="button" className="icon-button" aria-label={period==="week"?"다음 주 분석":"다음 날짜 분석"} onClick={()=>move(step)}><ChevronRight size={17}/></button></div>
   <div className="lc-toggle" role="group" aria-label="시간 집계 기준">{([["planned","계획표 기준"],["actual","실제 수행 기준"]] as const).map(([value,label])=><button type="button" key={value} aria-pressed={basis===value} onClick={()=>setBasis(value)}>{label}</button>)}</div>
   <p className="gw-period">{period==="week"?`${data.start.slice(5)} ~ ${data.end.slice(5)} · 월~일`:`${date.slice(5)} · 한국 시간`}</p></>}
  </div>
  {range==="quarter"?<QuarterPanel state={state} quarter={quarterOf(date)} pet={pet} pending={actualPending} onQuarter={quarter=>onDate(quarterRange(quarter).start)}/>:<>
  <div className="gw-metrics" aria-label="선택 기간 핵심 수치">
   {[{label:"계획 시간",value:timeLabel(planned.occupiedMinutes),hint:"겹친 시간은 한 번만"},{label:"실제 수행",value:actualPending?"—":timeLabel(actual.occupiedMinutes),hint:"시간을 확인한 기록"},{label:"기록한 날",value:actualPending?"—":`${actual.coveredDays} / ${data.dates.length}일`,hint:"실제 수행 기록 기준"},{label:"완료한 To-do",value:`${data.doneTodos}개`,hint:"선택한 기간 기준"}].map(m=><div key={m.label}><span>{m.label}</span><strong>{m.value}</strong><small>{m.hint}</small></div>)}
  </div>
  <div className="gw-chart-tabs lc-toggle" role="group" aria-label="성장 차트 선택"><button type="button" aria-pressed={chart==="time"} onClick={()=>setChart("time")}>시간 비중</button><button type="button" aria-pressed={chart==="load"} onClick={()=>setChart("load")}>스트레스·체력 부담</button></div>
  <div className="gw-charts" data-chart={chart}>
   <section className="gw-time panel" aria-label="활동별 시간 비중"><header><h2>내 시간의 비중</h2><span>{basis==="planned"?"계획표":"실제 수행"} · 전체 {period==="week"?168:24}시간</span></header>
    {pending?<p className="gw-empty" role="status">{loading?"실제 수행 기록을 불러오고 있어요.":"실제 수행 기록을 불러오지 못했어요."}</p>:<><div className="gw-time-body"><TimePie slices={data.slices} total={data.totalMinutes} selected={chosen.key} onSelect={setSelected}/><div className="gw-legend" aria-label="카테고리별 시간">{data.slices.map(s=><button type="button" key={s.key} aria-pressed={s.key===chosen.key} onClick={()=>setSelected(s.key)}><i style={{background:s.color}}/><span>{s.label}</span><b>{timeLabel(s.minutes)}</b><small>{timePercent(s.minutes,data.totalMinutes)}</small></button>)}</div></div><div className="gw-selection" aria-live="polite"><b>{chosen.label} · {timeLabel(chosen.minutes)}</b><p>{chosen.key==="unregistered"?"미등록·미기록 시간은 휴식이나 수면으로 추정하지 않아요.":`${chosen.activities.length}개 활동 · 자세한 내역은 ‘시간·부담 자세히’에서 확인해요.`}</p></div></>}
   </section>
   <section className="gw-load panel" aria-label="스트레스·체력 부담 흐름"><header><h2>스트레스·체력 부담</h2><span>{basis==="planned"?"일정에 입력한 예상":"수행 후 입력한 체감"} · 1~5점</span></header>
    {pending?<p className="gw-empty" role="status">부담 기록을 불러온 뒤 표시해요.</p>:<><div className="gw-load-values"><span>😮‍💨 스트레스 <b>{data.mental===null?"—":data.mental.toFixed(1)}<small>/5</small></b></span><span>💪 체력 부담 <b>{data.physical===null?"—":data.physical.toFixed(1)}<small>/5</small></b></span></div><div className="gw-load-plot"><LoadChart series={data.loadSeries}/></div><div className="lc-load-legend"><span><i className="lc-mental-dot"/>스트레스</span><span><i className="lc-physical-dot"/>체력 부담</span></div><p className="gw-load-note">{data.loadMinutes?`4~5점 부담이 있는 시간 ${timeLabel(data.highMinutes)} · 직접 확인한 점수만 집계해요.`:"확인한 부담 점수가 없어요. 미확인은 0점이 아니에요."}</p></>}
   </section>
  </div>
  <nav className="gw-details" aria-label="성장 기록 상세 보기">
   <FeaturePanel title="시간·부담 자세히" caption="활동 내역·계산 기준" emoji="📊" unavailable={unavailable}><LifestyleCharts key={`${period}-${basis}`} state={state} date={date} onDate={onDate} pet={pet} loading={loading} error={error} onPlan={onPlan} initialPeriod={period} initialBasis={basis}/></FeaturePanel>
   {tools&&<FeatureAction title="이번 주 돌아보기" caption="한 주 마무리·다음 주 준비" emoji="🌱" onClick={()=>tools.open({kind:"review"})}/>}
   {weeklyReport&&<FeaturePanel title="주간 기록 자세히" caption="루틴·복용·강아지 변화" emoji="📖" unavailable={unavailable}><GrowthActivityHistory state={state} pet={pet} date={date} onEdit={onEditActual}/>{weeklyReport}</FeaturePanel>}
   {(b||legacy||onLegacy)&&<FeaturePanel title="기초 정보" caption="처음 기입한 정보·설정" emoji="⚙️" unavailable={unavailable}>{b&&<><div className="basic-facts"><span>수면 <b>{sleepRanges[b.sleepRange]}</b></span><span>주간 운동 <b>{exerciseRanges[b.exerciseRange]}</b></span><span>하루 좌식 <b>{sittingRanges[b.sittingRange]}</b></span></div><p>범위 응답이에요. 정확한 수치나 종합 건강점수로 환산하지 않아요.</p><button type="button" className="button secondary" onClick={onBasic??onRefine}>기초 정보 수정</button></>}{legacy}{onLegacy&&<button type="button" className="text-link" onClick={onLegacy}>이전 상세 분석 보기</button>}</FeaturePanel>}
  </nav></>}
 </section>;
}

function GrowthActivityHistory({state,pet,date,onEdit}:{state:AppState;pet?:PetDocument|null;date:string;onEdit?: (record:PetExecution)=>void}){
 const chart=lifestyleCharts(state,date,"week","actual",pet),records=humanDocument(state,pet).records;
 const clock=(minute:number)=>`${String(Math.floor(Math.round(minute)/60)).padStart(2,"0")}:${String(Math.round(minute)%60).padStart(2,"0")}`;
 const rows=chart.days.flatMap(day=>day.spans.map(span=>({...span,date:day.date}))).sort((a,b)=>b.date.localeCompare(a.date)||b.from-a.from);
 return <section className="gw-history" aria-label="선택한 주의 실제 활동 내역"><h3>확인한 활동 내역</h3><p>{chart.start} ~ {chart.end} · 실제 시작·종료 시각 기준 · 자정을 넘는 활동은 날짜별로 나눠요.</p>{rows.length?<ul>{rows.map(row=>{const record=records.find(r=>r.id===row.id);return <li key={`${row.date}-${row.id}-${row.from}`}><div><small>{row.date} · {clock(row.from)}–{clock(row.until)}{record?` · ${effectLabels[record.type]}`:""}</small><b>{row.title}</b><span>{timeLabel(row.until-row.from)}</span></div>{record&&onEdit&&<button type="button" className="text-link" onClick={()=>onEdit(record)}>수정</button>}</li>;})}</ul>:<p>아직 이 주에 실제 시간을 확인한 활동이 없어요.</p>}</section>;
}
