"use client";
import { useEffect,useMemo,useRef,useState,type ReactNode } from "react";
import { ChevronLeft,ChevronRight } from "lucide-react";
import { nutrientKey,supplementIntake } from "@/lib/supplement-intake";
import { compositionSlices,supplementComposition,supplementProductColor } from "@/lib/supplement-composition";
import { nutrientMassSlices,nutrientShareColor,productNutrientComposition,type NutrientShare } from "@/lib/supplement-nutrient-composition";
import { nutrientDisplayName } from "@/lib/supplement-nutrients";
import { bilateralUpperStatus,type UpperTarget } from "@/lib/supplement-upper-limits";
import { Dialog } from "./forms";
const number=new Intl.NumberFormat("ko-KR",{maximumFractionDigits:3});
const percent=new Intl.NumberFormat("ko-KR",{maximumFractionDigits:1});
const shareNumber=new Intl.NumberFormat("ko-KR",{maximumFractionDigits:2});
type Intake=ReturnType<typeof supplementIntake>;
const shareText=(value:number)=>value>0&&value<0.1?"<0.1%":value>99.9&&value<100?">99.9%":`${shareNumber.format(value)}%`;
const massText=(mg:number)=>mg>=1000?`${number.format(mg/1000)} g`:mg>=1?`${number.format(mg)} mg`:`${number.format(mg*1000)} μg`;

export function ProductNutrientComposition({intake,productId,target,mode,onEdit,onShowPlan}:{intake:Intake;productId:string|null;target:UpperTarget;mode:"plan"|"actual";onEdit?:()=>void;onShowPlan?:()=>void}){
 const composition=useMemo(()=>productNutrientComposition(intake,productId),[intake,productId]);
 const [separate,setSeparate]=useState(false),[detail,setDetail]=useState<string|null>(null),[allOpen,setAllOpen]=useState(false);
 const showSeparate=separate||composition.included.length===0,entries=showSeparate?composition.separate:composition.included;
 const chosen=composition.entries.find(entry=>entry.key===detail),slices=nutrientMassSlices(composition);
 const name=productId?composition.scope.rows[0]?.name??"선택한 제품":mode==="actual"?"전체 복용 기록 제품":"전체 복용 제품";
 const renderEntry=(entry:NutrientShare)=>{
  const other=composition.included.findIndex(row=>row.key===entry.key)>=5;
  return <button type="button" className="nw-contribution nw-share-row" data-nutrient-key={entry.key} aria-label={`${nutrientDisplayName(entry.column.name)} 성분 상세`} onClick={()=>setDetail(entry.key)}>
   <i style={{background:nutrientShareColor(entry.column)}} aria-hidden="true"/><div><b title={nutrientDisplayName(entry.column.name)}>{nutrientDisplayName(entry.column.name)}</b><small>{entry.amount===undefined?"함량 미확인":`${number.format(entry.percent===undefined?entry.amount:entry.includedAmount)} ${entry.column.unit}`}{other?" · 기타에 포함":""}</small>{entry.reason&&<small title={entry.reason}>{entry.percent!==undefined?"일부 중복 합산 제외":entry.reason}</small>}</div><strong>{entry.percent===undefined?"별도":shareText(entry.percent)}</strong>
  </button>;
 };
 let offset=0;
 return <section className="nw-card nw-chart-card nw-product-chart" aria-label={`${name} 성분 구성비`}>
  <header className="nw-card-head"><div><small>성분 함량(무게) 기준 구성비</small><h3 title={name}>{name}</h3></div><div className="nw-mass-total"><small>계산에 포함한 양</small><strong>{composition.totalMilligrams>0?massText(composition.totalMilligrams):"미확인·비교 제외"}</strong></div></header>
  <div className="nw-composition-tabs nw-segment" role="group" aria-label="성분 구성 목록"><button type="button" aria-pressed={!showSeparate} disabled={!composition.included.length} onClick={()=>setSeparate(false)}>구성비 {composition.included.length}종</button><button type="button" aria-pressed={showSeparate} onClick={()=>setSeparate(true)}>별도 표시 {composition.separate.length}종</button></div>
  <div className="nw-composition"><figure className="nw-donut"><svg viewBox="0 0 200 200" role="group" aria-label={`${name}의 확인된 영양성분 무게 비중`}>
   <circle cx="100" cy="100" r="72" fill="none" stroke="#edf1f6" strokeWidth="25"/>
   {slices.map(slice=>{const from=offset;offset+=slice.percent;const title=`${slice.other?slice.name:nutrientDisplayName(slice.name)}: ${number.format(slice.amount)} ${slice.unit} (${shareText(slice.percent)})`;const open=()=>slice.other?setAllOpen(true):setDetail(slice.key);return <circle key={slice.key} cx="100" cy="100" r="72" fill="none" stroke={slice.color} strokeWidth="25" pathLength="100" strokeDasharray={`${slice.percent} ${100-slice.percent}`} strokeDashoffset={-from} transform="rotate(-90 100 100)" role="button" tabIndex={0} aria-label={slice.other?"기타 성분 전체 보기":`${nutrientDisplayName(slice.name)} 성분 상세 열기`} onClick={open} onKeyDown={event=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();open();}}}><title>{title}</title></circle>;})}
  </svg><figcaption><b>{productId?composition.included.length:composition.scope.rows.length}</b><span>{productId?"종 성분":"개 제품"}</span></figcaption></figure>
   <PagedRows key={`${productId}:${showSeparate}`} label={showSeparate?"별도 표시 성분":"구성비 성분"} rowHeight={70} items={entries} empty={showSeparate?"별도로 표시할 성분이 없어요. 성분표가 없거나 복용량이 미확인이면 구성비를 계산할 수 없어요.":"계산 가능한 성분 함량이 없어요."} render={renderEntry}/>
  </div>
  <div className="nw-composition-note"><p title="확인된 영양성분의 무게 비중이며 제품 전체 무게·권장량 충족률·영양 균형 점수가 아니에요. 단위와 포함관계를 확인하지 못한 항목은 별도로 표시해요.">확인된 성분 무게 기준 · 권장량·상한 대비 비율과 달라요.</p><div>{composition.missingProducts>0&&<span>일부 미확인 제품 {composition.missingProducts}개</span>}{composition.separate.length>0&&<button type="button" onClick={()=>setSeparate(true)}>계산 제외·별도 {composition.separate.length}종</button>}{onEdit&&<button type="button" onClick={onEdit}>제품 수정</button>}{!composition.scope.rows.length&&onShowPlan&&<button type="button" onClick={onShowPlan}>복용 계획으로 보기</button>}</div></div>
  {chosen&&<Dialog title={`${nutrientDisplayName(chosen.column.name)} 성분 상세`} wide onClose={()=>setDetail(null)}><p>{name} · 확인된 전체 함량 {chosen.amount===undefined?"미확인":`${number.format(chosen.amount)} ${chosen.column.unit}`}</p>{chosen.percent!==undefined&&<p>무게 구성비 계산에 포함한 양: {number.format(chosen.includedAmount)} {chosen.column.unit} · {shareText(chosen.percent)}</p>}{chosen.reason&&<p>{chosen.reason}{chosen.excludedAmount>0?` · 별도 표시량 ${number.format(chosen.excludedAmount)} ${chosen.column.unit}`:""}</p>}<p>아래 제품별 제공량과 상한 비교는 해당 성분의 확인된 전체 함량 기준이에요.</p><div className="nw-detail-chart"><NutrientComposition intake={composition.scope} column={chosen.column} target={target}/></div></Dialog>}
  {allOpen&&<Dialog title="전체 성분 구성" wide onClose={()=>setAllOpen(false)}><p>기타에 묶인 성분도 각각의 확인된 함량과 비중을 볼 수 있어요.</p><div className="nw-share-summary">{composition.entries.map(entry=><div key={entry.key}><b>{nutrientDisplayName(entry.column.name)}</b><span>{entry.amount===undefined?"미확인":`${number.format(entry.amount)} ${entry.column.unit}`}</span><strong>{entry.percent===undefined?"별도 표시":shareText(entry.percent)}</strong>{entry.reason&&<small>{entry.reason}</small>}</div>)}</div></Dialog>}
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
