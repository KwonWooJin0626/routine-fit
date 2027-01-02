"use client";
import { useEffect,useMemo,useRef,useState,type ReactNode } from "react";
import { ChevronLeft,ChevronRight,HelpCircle,Plus,Search,Settings2 } from "lucide-react";
import { localDate,type AppState } from "@/lib/model";
import { intakeColumnIncomplete,nutrientKey,supplementIntake } from "@/lib/supplement-intake";
import { PagedRows,NutrientComposition,ProductNutrientComposition } from "./nutrition-composition";
import { nutrientDisplayName } from "@/lib/supplement-nutrients";
import { bilateralUpperStatus,defaultUpperTarget,type UpperTarget } from "@/lib/supplement-upper-limits";
import { supplementStatus,type SupplementProduct } from "@/lib/supplement-journal";
import type { SupplementStore } from "./use-supplement-journal";
import { Dialog } from "./forms";
import { useDayRollover } from "./use-day-rollover";
import { SupplementChecks,SupplementHistory,SupplementProductDialog } from "./supplement-workspace";
import { SupplementIntakeRules,SupplementIntakeTable,SupplementUpperTarget } from "./supplement-intake-table";

const number=new Intl.NumberFormat("ko-KR",{maximumFractionDigits:3});
const tabs={overview:"영양성분 요약",table:"전체 성분표",products:"제품·시간",history:"복용 이력"};
type Tab=keyof typeof tabs;
type Intake=ReturnType<typeof supplementIntake>;
const clock=(date:string)=>new Intl.DateTimeFormat("ko-KR",{timeZone:"Asia/Seoul",hour:"2-digit",minute:"2-digit"}).format(new Date(date));

function useNutritionHeight(ref:ReturnType<typeof useRef<HTMLDivElement|null>>){
 useEffect(()=>{
  const root=ref.current;if(!root)return;let raf=0;
  const measure=()=>{
   const viewport=window.visualViewport,nav=document.querySelector('.space-bottom-nav')?.getBoundingClientRect();
   let bottom=Math.min(innerHeight,viewport?viewport.offsetTop+viewport.height:innerHeight);
   if(nav&&nav.height>0)bottom=Math.min(bottom,nav.top);
   const value=`${Math.max(0,Math.floor(bottom-Math.max(0,root.getBoundingClientRect().top)-8))}px`;
   if(root.style.getPropertyValue('--nw-height')!==value)root.style.setProperty('--nw-height',value);
  };
  const schedule=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(measure);};
  const observer=new ResizeObserver(schedule);observer.observe(root);if(root.parentElement)observer.observe(root.parentElement);
  window.addEventListener('resize',schedule);window.visualViewport?.addEventListener('resize',schedule);window.visualViewport?.addEventListener('scroll',schedule);schedule();
  return()=>{cancelAnimationFrame(raf);observer.disconnect();window.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('resize',schedule);window.visualViewport?.removeEventListener('scroll',schedule);};
 },[ref]);
}


export function NutritionWorkspace({store,app,information,initialTab="overview"}:{store:SupplementStore;app:AppState;information:(date:string)=>ReactNode;initialTab?:Tab}){
 const root=useRef<HTMLDivElement>(null);useNutritionHeight(root);
 const [date,setDate]=useState(localDate),[mode,setMode]=useState<"plan"|"actual">("plan"),[tab,setTab]=useState<Tab>(initialTab),[mobile,setMobile]=useState<"list"|"chart">("list");
 useDayRollover(localDate(),setDate);
 const [target,setTarget]=useState<UpperTarget>(defaultUpperTarget),[selectedProduct,setSelectedProduct]=useState<string|null>(null),[query,setQuery]=useState("");
 useEffect(()=>{try{const saved=JSON.parse(localStorage.getItem("routine-fit:nutrient-target:v1")??"null");if(saved&&["adult","15-18","19-29","30-49","50-64","65-74","75+"].includes(saved.age)&&["all","male","female"].includes(saved.sex)&&["general","pregnant","lactating"].includes(saved.stage))setTarget(saved);}catch{/* Browser preferences are optional. */}},[]);
 const changeTarget=(value:UpperTarget)=>{const next=value.stage==="general"?value:{...value,sex:"female" as const};setTarget(next);try{localStorage.setItem("routine-fit:nutrient-target:v1",JSON.stringify(next));}catch{/* Keep using the current selection if storage is unavailable. */}};
 const [editing,setEditing]=useState<SupplementProduct|null|undefined>(),[dialog,setDialog]=useState<"info"|"reference"|"checks"|"history"|"review"|null>(null),[notice,setNotice]=useState("");
 const intake=useMemo(()=>supplementIntake(store.journal,app,date,mode),[store.journal,app,date,mode]),busy=store.busy||store.loading;
 const statusFor=(column:Intake["columns"][number])=>bilateralUpperStatus(column,intake.totals[nutrientKey(column)],intakeColumnIncomplete(intake.rows,column),target);
 const needsReview=(column:Intake["columns"][number])=>{const status=statusFor(column);return (status.percent??0)>=90||/미국 상한 (초과|도달)/.test(status.label);};
 const products=intake.rows.filter(row=>row.name.toLowerCase().includes(query.toLowerCase().trim()));
 const productId=intake.rows.some(row=>row.id===selectedProduct)?selectedProduct:null;
 const [reviewKey,setReviewKey]=useState<string|null>(null);
 const reviewColumn=intake.columns.find(c=>nutrientKey(c)===reviewKey);
 const records=useMemo(()=>store.journal.records.filter(r=>(r.status==="taken"&&r.actualAt?localDate(new Date(r.actualAt)):r.date)===date).sort((a,b)=>(b.actualAt??b.updatedAt).localeCompare(a.actualAt??a.updatedAt)),[store.journal.records,date]);
 const changeDate=(value:string)=>{if(/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))){setDate(value);setNotice("");setQuery("");setSelectedProduct(null);}};
 const save=async(product:SupplementProduct)=>{await store.mutate({action:"save",product});setEditing(undefined);setNotice("제품과 복용 계획을 저장했어요.");};
 return <div ref={root} className="nw-root" data-tab={tab}>
  <header className="nw-header"><h2>영양 정보</h2><div className="nw-context"><label><span>날짜</span><input aria-label="영양정보 날짜" type="date" value={date} onChange={e=>changeDate(e.target.value)}/></label><div className="nw-segment" role="group" aria-label="섭취 합계 방식">{(["actual","plan"] as const).map(value=><button key={value} type="button" aria-pressed={mode===value} onClick={()=>{setMode(value);setQuery("");setSelectedProduct(null);}}>{value==="actual"?"실제 복용":"복용 계획"}</button>)}</div></div><div className="nw-actions"><button type="button" className="button secondary" onClick={()=>setDialog("checks")}>복용 기록</button><button type="button" className="button primary" disabled={busy} onClick={()=>setEditing(null)}><Plus size={15}/><span>제품 등록</span></button><button type="button" className="icon-button" aria-label="비교 대상·계산 기준" title="비교 대상·계산 기준" onClick={()=>setDialog("reference")}><Settings2 size={17}/></button></div></header>
  {store.error&&<div className="nw-error" role="alert"><span>{store.error}</span><button type="button" onClick={()=>void store.reload()}>다시 불러오기</button></div>}
  <div className="nw-stats" aria-label={`${date} ${mode==="actual"?"실제 복용":"복용 계획"} 요약`}><div><span>{mode==="actual"?"복용 기록 제품":"복용 예정 제품"}</span><b>{intake.rows.length}<small>개</small></b></div><div><span>확인된 성분</span><b>{intake.columns.filter(c=>intake.totals[nutrientKey(c)]>0).length}<small>종</small></b></div><button type="button" onClick={()=>{setReviewKey(null);setDialog("review");}}><span>상한 검토</span><b>{intake.columns.filter(needsReview).length}<small>종</small></b></button><div><span>일부 미확인 제품</span><b>{intake.missingCount}<small>개</small></b></div></div>
  <div className="nw-navigation"><div className="nw-tabs" role="group" aria-label="영양정보 화면">{(Object.keys(tabs) as Tab[]).map(value=><button type="button" key={value} aria-pressed={tab===value} onClick={()=>{setTab(value);setQuery("");setMobile("list");}}>{tabs[value]}</button>)}</div><button type="button" className="text-link nw-info-button" onClick={()=>setDialog("info")}>일정 기반 정보<ChevronRight size={14}/></button></div>
  <div className="nw-body" aria-busy={store.loading}>
   {tab==="overview"&&<><div className="nw-mobile-switch nw-segment" role="group" aria-label="영양 요약 보기"><button type="button" aria-pressed={mobile==="list"} onClick={()=>setMobile("list")}>영양제 목록</button><button type="button" aria-pressed={mobile==="chart"} onClick={()=>setMobile("chart")}>영양소 차트</button></div><div className="nw-overview" data-mobile={mobile}>
    <section className="nw-card nw-nutrient-card" aria-label="영양제 선택 목록"><header className="nw-card-head"><div><h3>{mode==="actual"?"복용 기록의 영양제":"복용 중인 영양제"}</h3><small>{mode==="actual"?"선택한 날짜의 실제 기록 기준":"선택한 날짜의 하루 복용 계획 기준"}</small></div></header>
     <button type="button" className="nw-all-products" aria-label="전체 제품 선택" aria-pressed={productId===null} onClick={()=>{setSelectedProduct(null);setMobile("chart");}}><div><b>전체 제품 보기</b><small>같은 영양소를 합산해서 비교해요</small></div><strong>{intake.rows.length}<small>개</small></strong><ChevronRight size={14}/></button>
     <label className="nw-search"><Search size={15}/><input aria-label="영양제 검색" placeholder="영양제 이름 검색" value={query} onChange={e=>setQuery(e.target.value)}/></label>
     <PagedRows key={`${date}:${mode}:${query}`} label="복용 제품 선택" rowHeight={70} items={products} empty={store.loading?"복용 정보를 불러오고 있어요.":intake.rows.length?"검색한 이름의 영양제가 없어요.":mode==="actual"?"이 날짜의 복용 기록이 없어요.":"이 날짜에 예정된 복용 제품이 없어요."} render={row=><button type="button" className="nw-nutrient nw-product-choice" aria-pressed={productId===row.id} aria-label={`${row.name} 성분 구성 선택`} onClick={()=>{setSelectedProduct(row.id);setMobile("chart");}}><div><b title={row.name}>{row.name}</b><small>{row.occurrences}회 · {row.missing?"일부 정보 미확인":"확인된 성분표"}{mode==="actual"?" · 기록 당시 기준":""}</small></div><ChevronRight size={14}/></button>}/>
     {!intake.rows.length&&mode==="actual"&&<button type="button" className="button secondary nw-empty-action" onClick={()=>setMode("plan")}>복용 계획의 제품 보기</button>}
    </section>
    <ProductNutrientComposition key={`${date}:${mode}:${productId??"all"}`} intake={intake} productId={productId} target={target} onTargetChange={changeTarget} mode={mode} onEdit={productId&&store.journal.products.some(p=>p.id===productId)?()=>setEditing(store.journal.products.find(p=>p.id===productId)):undefined} onShowPlan={mode==="actual"?()=>{setMode("plan");setSelectedProduct(null);}:undefined}/>
   </div></>}
   {tab==="table"&&<SupplementIntakeTable key={`${date}:${mode}`} embedded context={{date,mode,target}} journal={store.journal} app={app} busy={busy} onSaveProduct={save} onEditProduct={id=>setEditing(store.journal.products.find(p=>p.id===id))}/>}
   {tab==="products"&&<section className="nw-card nw-product-card"><header className="nw-card-head"><div><h3>등록한 제품·시간</h3><small>제품 설정은 현재 계획에 적용돼요. 과거 복용 기록은 유지해요.</small></div><span>{store.journal.products.length}개</span></header><PagedRows label="등록 제품" rowHeight={76} items={store.journal.products} empty="복용 중인 제품을 등록해 보세요." render={product=><div className="nw-product"><div><b title={product.name}>{product.name}</b><small>{product.active?"사용 중":"일시중지"} · {product.dose||"미확인"}{product.label?.servingUnit??"개"} · {product.slots.map(s=>s.anchor==="fixed"?s.time:`${{breakfast:"아침",lunch:"점심",dinner:"저녁",exercise:"운동 후",bed:"취침 전"}[s.anchor]}`).join(" / ")}</small></div><button type="button" className="text-link" disabled={busy} aria-label={`${product.name} 수정`} onClick={()=>setEditing(product)}>수정</button><button type="button" className="text-link" disabled={busy} onClick={()=>{setNotice("");void store.mutate({action:"archive",productId:product.id,active:!product.active}).catch(()=>{});}}>{product.active?"일시중지":"다시 사용"}</button></div>}/></section>}
   {tab==="history"&&<section className="nw-card nw-product-card"><header className="nw-card-head"><div><h3>{date} 복용 이력</h3><small>미기록·건너뜀·기억나지 않음을 구분해요.</small></div><button type="button" className="text-link" onClick={()=>setDialog("history")}>전체 이력</button></header><PagedRows key={date} label="선택일 복용 이력" rowHeight={70} items={records} empty="이 날짜의 복용 기록이 없어요." render={record=><div className="nw-product"><div><b title={record.snapshot.name}>{record.snapshot.name}</b><small>{record.actualAt?clock(record.actualAt):"실제 시각 미기록"} · {record.dose||"복용량 미확인"}{record.dose?record.snapshot.label?.servingUnit??"개":""}</small></div><span>{supplementStatus[record.status]}</span></div>}/></section>}
  </div>
  <footer className="nw-footer"><span title="상한은 목표량이 아니며, 상한 미만이 적정량이나 안전성을 뜻하지 않아요. 식사·미등록 제품은 제외해요.">영양제에서 확인한 양 · 식사 제외 · 상한은 목표량이 아니에요.</span><button type="button" aria-label="성분표와 계산 도움말" onClick={()=>setDialog("reference")}><HelpCircle size={14}/>계산 기준</button></footer>
  {notice&&<div className="nw-notice" role="status"><span>{notice}</span><button type="button" aria-label="저장 안내 닫기" onClick={()=>setNotice("")}>확인</button></div>}
  {editing!==undefined&&<SupplementProductDialog key={editing?.id??"new"} product={editing??undefined} busy={busy} onClose={()=>{if(!busy)setEditing(undefined);}} onSave={save} onRemove={editing?async()=>{await store.mutate({action:"remove",productId:editing.id});setEditing(undefined);setNotice("제품을 제거했어요. 과거 복용 기록은 유지돼요.");}:undefined}/>}
  {dialog==="reference"&&<Dialog title="비교 대상과 계산 기준" onClose={()=>setDialog(null)}><SupplementUpperTarget target={target} onChange={changeTarget}/><p>막대는 각 영양소의 확인된 제공량을 2025 한국인 영양소 섭취기준의 해당 연령·성별 권장섭취량(RNI), 없으면 충분섭취량(AI)으로 나눈 비율이에요. 연령과 성별을 선택해야 계산하며, 같은 선택을 상한 비교에도 적용해요. 선택은 이 브라우저에 보관해요.</p><p>막대 눈금은 0–200%, 세로선은 100%이며 더 큰 값은 숫자로 그대로 표시해요. 도넛은 각 기준 대비 비율을 그 합으로 나눠 합계 100%로 만든 상대 구성비예요. 서로 다른 성분의 무게를 더하지 않아요. RNI와 AI가 혼합된 참고 시각화이며 영양 균형 점수나 부족·과다 판정이 아니에요.</p><p>식사와 미등록 제품은 제외해요. 단위·형태가 일치하지 않거나 비교 기준이 없는 성분은 비교를 보류해요. RAE·DFE·NE·α-TE·IU는 임의 변환하지 않으며, EPA+DHA의 통합 기준을 EPA·DHA 각각에 적용하지 않아요. 일부 미확인 정보가 있으면 확인된 양의 비율이며 최종 합계가 달라질 수 있어요. 임신 중 단백질은 분기 정보가 없어 비교를 보류해요.</p><p>권장·충분섭취량 100% 초과는 상한 초과가 아니에요. 상한 검토에서는 기존 한국·미국 기준과 적용 대상·급원·형태를 별도로 확인해요.</p><SupplementIntakeRules/></Dialog>}
  {dialog==="info"&&<Dialog title="일정 기반 영양 정보" wide onClose={()=>setDialog(null)}>{information(date)}</Dialog>}
  {dialog==="checks"&&<Dialog title={`${date} 복용 기록`} wide onClose={()=>setDialog(null)}><SupplementChecks store={store} app={app} date={date}/></Dialog>}
  {dialog==="review"&&<Dialog title="전체 제품의 상한 검토" wide onClose={()=>setDialog(null)}><p>선택한 날짜의 {mode==="actual"?"실제 복용":"복용 계획"} 합계 기준이에요. 성분 구성비와 상한 대비 비율을 구분해요.</p><div className="nw-review-list">{intake.columns.filter(needsReview).map(c=><button type="button" key={nutrientKey(c)} onClick={()=>setReviewKey(nutrientKey(c))}><b>{nutrientDisplayName(c.name)}</b><span>{number.format(intake.totals[nutrientKey(c)])} {c.unit}</span><small>{statusFor(c).label}</small></button>)}{!intake.columns.some(needsReview)&&<p>현재 확인된 양에서 상한 검토 대상으로 표시한 성분이 없어요. 미확인 정보나 식사량은 별도로 확인해 주세요.</p>}</div>{reviewColumn&&<div className="nw-detail-chart"><NutrientComposition intake={intake} column={reviewColumn} target={target}/></div>}</Dialog>}
  {dialog==="history"&&<Dialog title="전체 복용 이력" wide onClose={()=>setDialog(null)}><SupplementHistory store={store}/></Dialog>}
 </div>;
}
