"use client";
import { useEffect,useMemo,useRef,useState,type ReactNode } from "react";
import { ChevronLeft,ChevronRight } from "lucide-react";
import { nutrientKey,supplementIntake } from "@/lib/supplement-intake";
import { compositionSlices,supplementComposition,supplementProductColor } from "@/lib/supplement-composition";
import { nutrientShareColor } from "@/lib/supplement-nutrient-composition";
import { intakeReferenceLabel,intakeReferenceSource,referenceAges,referenceCompositionSlices,referenceNutrientComposition,type ReferenceEntry } from "@/lib/supplement-reference-intakes";
import { nutrientDisplayName } from "@/lib/supplement-nutrients";
import { bilateralUpperStatus,type UpperTarget } from "@/lib/supplement-upper-limits";
import { Dialog } from "./forms";
const number=new Intl.NumberFormat("ko-KR",{maximumFractionDigits:3});
const percent=new Intl.NumberFormat("ko-KR",{maximumFractionDigits:1});
const shareNumber=new Intl.NumberFormat("ko-KR",{maximumFractionDigits:2});
type Intake=ReturnType<typeof supplementIntake>;
const shareText=(value:number)=>value>0&&value<0.1?"<0.1%":value>99.9&&value<100?">99.9%":`${shareNumber.format(value)}%`;
export function ProductNutrientComposition({intake,productId,target,onTargetChange,mode,onEdit,onShowPlan}:{intake:Intake;productId:string|null;target:UpperTarget;onTargetChange:(target:UpperTarget)=>void;mode:"plan"|"actual";onEdit?:()=>void;onShowPlan?:()=>void}){
 const composition=useMemo(()=>referenceNutrientComposition(intake,productId,target),[intake,productId,target]);
 const [view,setView]=useState<"bars"|"donut">("bars"),[separate,setSeparate]=useState(false),[detail,setDetail]=useState<string|null>(null),[allOpen,setAllOpen]=useState(false);
 const showSeparate=separate||composition.compared.length===0,entries=showSeparate?composition.separate:composition.compared;
 const chosen=composition.entries.find(entry=>entry.key===detail),slices=referenceCompositionSlices(composition);
 const name=productId?composition.scope.rows[0]?.name??"선택한 제품":mode==="actual"?"전체 복용 기록 제품":"전체 복용 제품";
 const ratioText=(entry:ReferenceEntry)=>entry.ratio===undefined?"비교 보류":`${entry.incomplete?"≥ ":""}${percent.format(entry.ratio)}%`;
 const renderEntry=(entry:ReferenceEntry)=>{
  const ref=entry.reference;
  return <button type="button" className={`nw-contribution nw-share-row ${view==="bars"&&!showSeparate?"nw-reference-bar":""}`} data-nutrient-key={entry.key} data-ratio={entry.ratio} data-share={entry.share} aria-label={`${nutrientDisplayName(entry.column.name)} 성분 상세`} onClick={()=>setDetail(entry.key)}>
   <i style={{background:nutrientShareColor(entry.column)}} aria-hidden="true"/><div><b title={nutrientDisplayName(entry.column.name)}>{nutrientDisplayName(entry.column.name)}</b><small title={entry.reason}>{entry.amount===undefined?"함량 미확인":`${entry.incomplete?"≥ ":""}${number.format(entry.amount)} ${entry.column.unit}`}{entry.reason?` · ${entry.reason}`:view==="donut"?` · 기준 대비 ${ratioText(entry)}`:` / ${ref.value} ${ref.unit} · ${intakeReferenceLabel(ref.kind!)}`}</small>{view==="bars"&&entry.ratio!==undefined&&<span className="nw-bar-track" aria-hidden="true"><span style={{width:`${Math.min(entry.ratio,200)/2}%`,background:nutrientShareColor(entry.column)}}/><i/></span>}</div><strong>{showSeparate?"보류":view==="bars"?`${ratioText(entry)}${entry.ratio!>200?" ↗":""}`:entry.share===undefined?"비중 없음":shareText(entry.share)}</strong>
  </button>;
 };
 let offset=0;
 return <section className="nw-card nw-chart-card nw-product-chart" aria-label={`${name} 기준 대비 섭취율`}>
  <header className="nw-card-head"><div><small>연령·성별 권장·충분섭취량 기준</small><h3 title={name}>{name}</h3></div><div className="nw-segment nw-chart-switch" role="group" aria-label="영양소 차트 방식"><button type="button" aria-pressed={view==="bars"} onClick={()=>setView("bars")}>막대</button><button type="button" aria-pressed={view==="donut"} onClick={()=>setView("donut")}>보정 도넛</button></div></header>
  <div className="nw-reference-target" role="group" aria-label="섭취량 비교 대상">
   <select aria-label="섭취율 기준 연령" value={target.age} onChange={e=>onTargetChange({...target,age:e.target.value as UpperTarget["age"]})}><option value="adult">연령 선택</option>{referenceAges.map(age=><option key={age} value={age}>{age==="75+"?"75세 이상":`${age}세`}</option>)}</select>
   <select aria-label="섭취율 기준 성별" value={target.sex} onChange={e=>onTargetChange({...target,sex:e.target.value as UpperTarget["sex"],stage:"general"})}><option value="all">성별 선택</option><option value="male">남자</option><option value="female">여자</option></select>
   <select aria-label="섭취율 기준 생애주기" value={target.stage} onChange={e=>onTargetChange({...target,stage:e.target.value as UpperTarget["stage"],sex:e.target.value==="general"?target.sex:"female"})}><option value="general">일반</option><option value="pregnant">임신부</option><option value="lactating">수유부</option></select>
  </div>
  {composition.issue&&<p className="nw-reference-prompt" role="status">{composition.issue}</p>}
  <div className="nw-composition-toolbar"><div className="nw-composition-tabs nw-segment" role="group" aria-label="성분 구성 목록"><button type="button" aria-pressed={!showSeparate} disabled={!composition.compared.length} onClick={()=>setSeparate(false)}>기준 비교 {composition.compared.length}종</button><button type="button" aria-pressed={showSeparate} onClick={()=>setSeparate(true)}>비교 보류 {composition.separate.length}종</button></div>{!showSeparate&&<small>{view==="bars"?"0–200% · │100% 기준":"기준 대비 비율을 합계 100%로 보정"}</small>}</div>
  <div className={view==="donut"&&!showSeparate?"nw-composition":"nw-reference-bars"}>
   {view==="donut"&&!showSeparate&&<figure className="nw-donut"><svg viewBox="0 0 200 200" role="group" aria-label={`${name}의 권장·충분섭취량으로 보정한 상대 구성비`}>
    <circle cx="100" cy="100" r="72" fill="none" stroke="#edf1f6" strokeWidth="25"/>
    {slices.map(slice=>{const from=offset;offset+=slice.percent;const open=()=>slice.other?setAllOpen(true):setDetail(slice.key);return <circle key={slice.key} cx="100" cy="100" r="72" fill="none" stroke={slice.color} strokeWidth="25" pathLength="100" strokeDasharray={`${slice.percent} ${100-slice.percent}`} strokeDashoffset={-from} transform="rotate(-90 100 100)" role="button" tabIndex={0} aria-label={slice.other?"기타 성분 전체 보기":`${nutrientDisplayName(slice.name)} 성분 상세 열기`} onClick={open} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();open();}}}><title>{slice.other?slice.name:nutrientDisplayName(slice.name)}: 보정 구성비 {shareText(slice.percent)}</title></circle>;})}
   </svg><figcaption><b>{composition.compared.filter(e=>(e.share??0)>0).length}</b><span>종 비교 · 상대 비중</span></figcaption></figure>}
   <PagedRows key={`${productId}:${showSeparate}:${view}`} label={showSeparate?"비교 보류 성분":"기준 비교 성분"} rowHeight={view==="bars"?73:68} items={entries} empty={showSeparate?"비교할 성분표가 없어요. 제품 정보와 복용량을 확인해 주세요.":"비교 가능한 성분이 없어요."} render={renderEntry}/>
  </div>
  <div className="nw-composition-note"><p title={view==="bars"?"각 영양소의 확인된 양 ÷ 해당 연령·성별 권장섭취량(없으면 충분섭취량) × 100. 막대는 200%까지, 숫자는 제한 없이 표시해요.":"각 영양소의 기준 대비 비율 ÷ 비교 가능한 비율의 합 × 100. 하루 필요량 충족률이나 영양 균형 점수가 아니에요. 한 성분의 변화가 다른 조각의 비중에도 영향을 줘요."}>{view==="bars"?"영양제 제공량만 비교 · 100% 초과는 상한 초과가 아니에요.":"보정 상대 비중 · 하루 충족률·영양 균형 점수가 아니에요."}</p><div>{(composition.missingProducts>0||composition.compared.some(e=>e.incomplete))&&<span>일부 미확인 · 확인된 양 기준</span>}<a href={intakeReferenceSource.url} target="_blank" rel="noreferrer">2025 KDRI 근거</a>{onEdit&&<button type="button" onClick={onEdit}>제품 수정</button>}{!composition.scope.rows.length&&onShowPlan&&<button type="button" onClick={onShowPlan}>복용 계획으로 보기</button>}</div></div>
  {chosen&&<Dialog title={`${nutrientDisplayName(chosen.column.name)} 성분 상세`} wide onClose={()=>setDetail(null)}><p>{name} · 확인된 전체 함량 {chosen.amount===undefined?"미확인":`${chosen.incomplete?"≥ ":""}${number.format(chosen.amount)} ${chosen.column.unit}`}</p>{chosen.ratio!==undefined&&<p>{intakeReferenceLabel(chosen.reference.kind!)} {chosen.reference.value} {chosen.reference.unit}/일 대비 {ratioText(chosen)}{chosen.share===undefined?"":` · 보정 상대 구성비 ${shareText(chosen.share)}`} · {intakeReferenceSource.name} 요약표 {chosen.reference.page}쪽</p>}{chosen.reason&&<p>{chosen.reason}</p>}<p>아래는 제품별 제공 비중과 별도의 한국·미국 상한 비교예요. 권장·충분섭취량 100%를 넘었다는 의미와 구분해요.</p><div className="nw-detail-chart"><NutrientComposition intake={composition.scope} column={chosen.column} target={target}/></div></Dialog>}
  {allOpen&&<Dialog title="전체 보정 성분 구성" wide onClose={()=>setAllOpen(false)}><p>기준 대비 비율과 합계 100%로 보정한 상대 구성비를 구분해요.</p><div className="nw-share-summary">{composition.entries.map(entry=><div key={entry.key}><b>{nutrientDisplayName(entry.column.name)}</b><span>기준 대비 {ratioText(entry)}</span><strong>{entry.share===undefined?"비교 보류":`구성비 ${shareText(entry.share)}`}</strong>{entry.reason&&<small>{entry.reason}</small>}</div>)}</div></Dialog>}
 </section>;
}

export function PagedRows<T>({items,render,rowHeight=60,label,empty}:{items:T[];render:(item:T,index:number)=>ReactNode;rowHeight?:number;label:string;empty:string}){
 const ref=useRef<HTMLUListElement>(null),[size,setSize]=useState(4),[page,setPage]=useState(0);
 useEffect(()=>{const node=ref.current;if(!node)return;const observer=new ResizeObserver(()=>{const next=Math.max(1,Math.min(12,Math.floor(node.clientHeight/rowHeight)));setSize(old=>old===next?old:next);});observer.observe(node);return()=>observer.disconnect();},[rowHeight]);
 const pages=Math.max(1,Math.ceil(items.length/size)),index=Math.min(page,pages-1),start=index*size;
 return <div className="nw-paged"><ul ref={ref} className="nw-page-list" aria-label={label} style={{gridTemplateRows:`repeat(${size},minmax(0,1fr))`}}>
  {items.length?items.slice(start,start+size).map((item,i)=><li key={start+i}>{render(item,start+i)}</li>):<li className="nw-empty">{empty}</li>}
 </ul><div className="nw-pagination"><small>{items.length}개 · {items.length?`${start+1}–${Math.min(start+size,items.length)}`:"0"}</small><div><button type="button" aria-label={`${label} 이전 페이지`} disabled={index===0} onClick={()=>setPage(index-1)}><ChevronLeft size={15}/></button><span aria-live="polite">{index+1} / {pages}</span><button type="button" aria-label={`${label} 다음 페이지`} disabled={index>=pages-1} onClick={()=>setPage(index+1)}><ChevronRight size={15}/></button></div></div></div>;
}

export function NutrientComposition({intake,column,target}:{intake:Intake;column:Intake["columns"][number];target:UpperTarget}){
 const composition=supplementComposition(intake,column),slices=compositionSlices(composition),name=nutrientDisplayName(column.name);
 const status=bilateralUpperStatus(column,intake.totals[nutrientKey(column)],composition.incomplete,target);
 let offset=0;
 return <section className="nw-card nw-chart-card" aria-label={`${name} 제품별 섭취 비중`}>
  <header className="nw-card-head"><div><small>{composition.incomplete?"확인된 양의 제품별 비중":"제품별 섭취 비중"}</small><h3>{name}</h3></div><strong>{intake.totals[composition.key]===undefined?"미확인":`${composition.incomplete?"≥ ":""}${number.format(composition.total)} ${column.unit}`}</strong></header>
  <div className="nw-composition"><figure className="nw-donut"><svg viewBox="0 0 200 200" role="img" aria-label={`${name} ${composition.total>0?`${number.format(composition.total)} ${column.unit}의 제품별 구성비`:"확인된 섭취량 없음"}`}>
   <circle cx="100" cy="100" r="72" fill="none" stroke="#edf1f6" strokeWidth="25"/>
   {slices.map(slice=>{const from=offset;offset+=slice.percent;return <circle key={slice.id} cx="100" cy="100" r="72" fill="none" stroke={slice.color} strokeWidth="25" pathLength="100" strokeDasharray={`${slice.percent} ${100-slice.percent}`} strokeDashoffset={-from} transform="rotate(-90 100 100)"><title>{slice.name}: {number.format(slice.amount)} {column.unit} ({percent.format(slice.percent)}%)</title></circle>;})}
  </svg><figcaption><b>{composition.contributions.length}</b><span>개 제품</span></figcaption></figure>
  <PagedRows key={composition.key} label="제품별 기여량" rowHeight={65} items={composition.contributions} empty="이 성분의 확인된 섭취량이 없어요." render={row=><div className="nw-contribution"><i style={{background:supplementProductColor(row.id)}} aria-hidden="true"/><div><b title={row.name}>{row.name}</b><small>{number.format(row.amount)} {column.unit}</small></div><strong>{percent.format(row.percent)}%</strong></div>}/></div>
  <div className="nw-upper" data-level={status.level}><div><span>한국 상한</span><b>{status.referenceText}</b><small>{status.percent===undefined?"대상·형태별 비교 확인":`${percent.format(status.percent)}%`}</small></div><div><span>미국 상한</span><b>{status.usReferenceText}</b></div><p>{status.label}{composition.incomplete?" · 일부 미확인, 최종 합계 미확정":""}</p></div>
 </section>;
}
