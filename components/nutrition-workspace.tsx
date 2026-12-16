"use client";
import { useEffect,useMemo,useRef,useState,type ReactNode } from "react";
import { ChevronLeft,ChevronRight,HelpCircle,Plus,Search,Settings2 } from "lucide-react";
import { localDate,type AppState } from "@/lib/model";
import { intakeColumnIncomplete,nutrientKey,supplementIntake } from "@/lib/supplement-intake";
import { compositionSlices,supplementComposition,supplementProductColor } from "@/lib/supplement-composition";
import { nutrientDisplayName } from "@/lib/supplement-nutrients";
import { bilateralUpperStatus,defaultUpperTarget,type UpperTarget } from "@/lib/supplement-upper-limits";
import { supplementStatus,type SupplementProduct } from "@/lib/supplement-journal";
import type { SupplementStore } from "./use-supplement-journal";
import { Dialog } from "./forms";
import { SupplementChecks,SupplementHistory,SupplementProductDialog } from "./supplement-workspace";
import { SupplementIntakeRules,SupplementIntakeTable,SupplementUpperTarget } from "./supplement-intake-table";

const number=new Intl.NumberFormat("ko-KR",{maximumFractionDigits:3});
const percent=new Intl.NumberFormat("ko-KR",{maximumFractionDigits:1});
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

function PagedRows<T>({items,render,rowHeight=60,label,empty}:{items:T[];render:(item:T,index:number)=>ReactNode;rowHeight?:number;label:string;empty:string}){
 const ref=useRef<HTMLUListElement>(null),[size,setSize]=useState(4),[page,setPage]=useState(0);
 useEffect(()=>{const node=ref.current;if(!node)return;const observer=new ResizeObserver(()=>{const next=Math.max(1,Math.min(12,Math.floor(node.clientHeight/rowHeight)));setSize(old=>old===next?old:next);});observer.observe(node);return()=>observer.disconnect();},[rowHeight]);
 const pages=Math.max(1,Math.ceil(items.length/size)),index=Math.min(page,pages-1),start=index*size;
 return <div className="nw-paged"><ul ref={ref} className="nw-page-list" aria-label={label} style={{gridTemplateRows:`repeat(${size},minmax(0,1fr))`}}>
  {items.length?items.slice(start,start+size).map((item,i)=><li key={start+i}>{render(item,start+i)}</li>):<li className="nw-empty">{empty}</li>}
 </ul><div className="nw-pagination"><small>{items.length}개 · {items.length?`${start+1}–${Math.min(start+size,items.length)}`:"0"}</small><div><button type="button" aria-label={`${label} 이전 페이지`} disabled={index===0} onClick={()=>setPage(index-1)}><ChevronLeft size={15}/></button><span aria-live="polite">{index+1} / {pages}</span><button type="button" aria-label={`${label} 다음 페이지`} disabled={index>=pages-1} onClick={()=>setPage(index+1)}><ChevronRight size={15}/></button></div></div></div>;
}

function NutrientComposition({intake,column,target}:{intake:Intake;column:Intake["columns"][number];target:UpperTarget}){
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

export function NutritionWorkspace({store,app,information,initialTab="overview"}:{store:SupplementStore;app:AppState;information:(date:string)=>ReactNode;initialTab?:Tab}){
 const root=useRef<HTMLDivElement>(null);useNutritionHeight(root);
 const [date,setDate]=useState(localDate),[mode,setMode]=useState<"plan"|"actual">("actual"),[tab,setTab]=useState<Tab>(initialTab),[mobile,setMobile]=useState<"list"|"chart">("list");
 const [target,setTarget]=useState<UpperTarget>(defaultUpperTarget),[selected,setSelected]=useState(""),[query,setQuery]=useState(""),[attention,setAttention]=useState(false);
 const [editing,setEditing]=useState<SupplementProduct|null|undefined>(),[dialog,setDialog]=useState<"info"|"reference"|"checks"|"history"|null>(null),[notice,setNotice]=useState("");
 const intake=useMemo(()=>supplementIntake(store.journal,app,date,mode),[store.journal,app,date,mode]),busy=store.busy||store.loading;
 const statusFor=(column:Intake["columns"][number])=>bilateralUpperStatus(column,intake.totals[nutrientKey(column)],intakeColumnIncomplete(intake.rows,column),target);
 const needsReview=(column:Intake["columns"][number])=>{const status=statusFor(column);return (status.percent??0)>=90||/미국 상한 (초과|도달)/.test(status.label);};
 const columns=intake.columns.filter(column=>(!attention||needsReview(column))&&`${nutrientDisplayName(column.name)} ${column.name}`.toLowerCase().includes(query.toLowerCase().trim()));
 const column=columns.find(c=>nutrientKey(c)===selected)??columns.find(c=>intake.totals[nutrientKey(c)]>0)??columns[0];
 const records=useMemo(()=>store.journal.records.filter(r=>(r.status==="taken"&&r.actualAt?localDate(new Date(r.actualAt)):r.date)===date).sort((a,b)=>(b.actualAt??b.updatedAt).localeCompare(a.actualAt??a.updatedAt)),[store.journal.records,date]);
 const changeDate=(value:string)=>{if(/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value))){setDate(value);setNotice("");setQuery("");setAttention(false);setMobile("list");}};
 const save=async(product:SupplementProduct)=>{await store.mutate({action:"save",product});setEditing(undefined);setNotice("제품과 복용 계획을 저장했어요.");};
 return <div ref={root} className="nw-root" data-tab={tab}>
  <header className="nw-header"><h2>영양 정보</h2><div className="nw-context"><label><span>날짜</span><input aria-label="영양정보 날짜" type="date" value={date} onChange={e=>changeDate(e.target.value)}/></label><div className="nw-segment" role="group" aria-label="섭취 합계 방식">{(["actual","plan"] as const).map(value=><button key={value} type="button" aria-pressed={mode===value} onClick={()=>{setMode(value);setQuery("");setAttention(false);setMobile("list");}}>{value==="actual"?"실제 복용":"복용 계획"}</button>)}</div></div><div className="nw-actions"><button type="button" className="button secondary" onClick={()=>setDialog("checks")}>복용 기록</button><button type="button" className="button primary" disabled={busy} onClick={()=>setEditing(null)}><Plus size={15}/><span>제품 등록</span></button><button type="button" className="icon-button" aria-label="비교 대상·계산 기준" title="비교 대상·계산 기준" onClick={()=>setDialog("reference")}><Settings2 size={17}/></button></div></header>
  {store.error&&<div className="nw-error" role="alert"><span>{store.error}</span><button type="button" onClick={()=>void store.reload()}>다시 불러오기</button></div>}
  <div className="nw-stats" aria-label={`${date} ${mode==="actual"?"실제 복용":"복용 계획"} 요약`}><div><span>{mode==="actual"?"복용 기록 제품":"복용 예정 제품"}</span><b>{intake.rows.length}<small>개</small></b></div><div><span>확인된 성분</span><b>{intake.columns.filter(c=>intake.totals[nutrientKey(c)]>0).length}<small>종</small></b></div><button type="button" aria-pressed={attention} onClick={()=>{setTab("overview");setAttention(v=>!v);setQuery("");setMobile("list");}}><span>상한 검토</span><b>{intake.columns.filter(needsReview).length}<small>종</small></b></button><div><span>일부 미확인 제품</span><b>{intake.missingCount}<small>개</small></b></div></div>
  <div className="nw-navigation"><div className="nw-tabs" role="group" aria-label="영양정보 화면">{(Object.keys(tabs) as Tab[]).map(value=><button type="button" key={value} aria-pressed={tab===value} onClick={()=>{setTab(value);setQuery("");setMobile("list");}}>{tabs[value]}</button>)}</div><button type="button" className="text-link nw-info-button" onClick={()=>setDialog("info")}>일정 기반 정보<ChevronRight size={14}/></button></div>
  <div className="nw-body" aria-busy={store.loading}>
   {tab==="overview"&&<><div className="nw-mobile-switch nw-segment" role="group" aria-label="영양 요약 보기"><button type="button" aria-pressed={mobile==="list"} onClick={()=>setMobile("list")}>성분 목록</button><button type="button" aria-pressed={mobile==="chart"} disabled={!column} onClick={()=>setMobile("chart")}>제품별 차트</button></div><div className="nw-overview" data-mobile={mobile}><section className="nw-card nw-nutrient-card" aria-label="내 영양성분 목록"><header className="nw-card-head"><div><h3>내가 복용하는 영양성분</h3><small>{mode==="actual"?"기록 당시 성분표 기준":"선택한 날짜의 복용 계획 기준"}</small></div>{attention&&<button type="button" className="text-link" onClick={()=>setAttention(false)}>전체 보기</button>}</header><label className="nw-search"><Search size={15}/><input aria-label="영양소 검색" placeholder="영양소 이름 검색" value={query} onChange={e=>setQuery(e.target.value)}/></label><PagedRows key={`${date}:${mode}:${query}:${attention}`} label="영양성분" rowHeight={60} items={columns} empty={store.loading?"복용 정보를 불러오고 있어요.":intake.rows.length?"표시할 성분이 없어요. 제품의 성분표를 확인해 주세요.":mode==="actual"?"이 날짜의 복용 기록이 없어요. 복용 계획으로도 확인할 수 있어요.":"이 날짜에 예정된 복용 제품이 없어요."} render={c=>{const key=nutrientKey(c),status=statusFor(c),value=intake.totals[key];return <button type="button" className="nw-nutrient" aria-pressed={column&&nutrientKey(column)===key} aria-label={`${nutrientDisplayName(c.name)} 성분 선택`} onClick={()=>{setSelected(key);setMobile("chart");}}><div><b>{nutrientDisplayName(c.name)}</b><small data-level={status.level}>{value===undefined?"확인된 양 없음":status.label}</small></div><strong>{value===undefined?"-":`${status.incomplete?"≥ ":""}${number.format(value)}`}<small>{c.unit}</small></strong><ChevronRight size={14}/></button>;}}/>{!intake.rows.length&&mode==="actual"&&<button type="button" className="button secondary nw-empty-action" onClick={()=>setMode("plan")}>복용 계획으로 보기</button>}</section>
   {column?<NutrientComposition intake={intake} column={column} target={target}/>:<section className="nw-card nw-chart-card nw-empty-chart"><div className="nw-placeholder-ring" aria-hidden="true"/><h3>영양소를 선택하면 비중을 보여드려요</h3><p>{mode==="actual"?"복용 기록을 남기거나 복용 계획을 확인해 주세요.":"제품의 성분표를 등록하면 확인된 함량으로 계산해요."}</p></section>}</div></>}
   {tab==="table"&&<SupplementIntakeTable key={`${date}:${mode}`} embedded context={{date,mode,target}} journal={store.journal} app={app} busy={busy} onSaveProduct={save} onEditProduct={id=>setEditing(store.journal.products.find(p=>p.id===id))}/>}
   {tab==="products"&&<section className="nw-card nw-product-card"><header className="nw-card-head"><div><h3>등록한 제품·시간</h3><small>제품 설정은 현재 계획에 적용돼요. 과거 복용 기록은 유지해요.</small></div><span>{store.journal.products.length}개</span></header><PagedRows label="등록 제품" rowHeight={76} items={store.journal.products} empty="복용 중인 제품을 등록해 보세요." render={product=><div className="nw-product"><div><b title={product.name}>{product.name}</b><small>{product.active?"사용 중":"일시중지"} · {product.dose||"미확인"}{product.label?.servingUnit??"개"} · {product.slots.map(s=>s.anchor==="fixed"?s.time:`${{breakfast:"아침",lunch:"점심",dinner:"저녁",exercise:"운동 후",bed:"취침 전"}[s.anchor]}`).join(" / ")}</small></div><button type="button" className="text-link" disabled={busy} aria-label={`${product.name} 수정`} onClick={()=>setEditing(product)}>수정</button><button type="button" className="text-link" disabled={busy} onClick={()=>{setNotice("");void store.mutate({action:"archive",productId:product.id,active:!product.active}).catch(()=>{});}}>{product.active?"일시중지":"다시 사용"}</button></div>}/></section>}
   {tab==="history"&&<section className="nw-card nw-product-card"><header className="nw-card-head"><div><h3>{date} 복용 이력</h3><small>미기록·건너뜀·기억나지 않음을 구분해요.</small></div><button type="button" className="text-link" onClick={()=>setDialog("history")}>전체 이력</button></header><PagedRows key={date} label="선택일 복용 이력" rowHeight={70} items={records} empty="이 날짜의 복용 기록이 없어요." render={record=><div className="nw-product"><div><b title={record.snapshot.name}>{record.snapshot.name}</b><small>{record.actualAt?clock(record.actualAt):"실제 시각 미기록"} · {record.dose||"복용량 미확인"}{record.dose?record.snapshot.label?.servingUnit??"개":""}</small></div><span>{supplementStatus[record.status]}</span></div>}/></section>}
  </div>
  <footer className="nw-footer"><span title="상한은 목표량이 아니며, 상한 미만이 적정량이나 안전성을 뜻하지 않아요. 식사·미등록 제품은 제외해요.">영양제에서 확인한 양 · 식사 제외 · 상한은 목표량이 아니에요.</span><button type="button" aria-label="성분표와 계산 도움말" onClick={()=>setDialog("reference")}><HelpCircle size={14}/>계산 기준</button></footer>
  {notice&&<div className="nw-notice" role="status"><span>{notice}</span><button type="button" aria-label="저장 안내 닫기" onClick={()=>setNotice("")}>확인</button></div>}
  {editing!==undefined&&<SupplementProductDialog key={editing?.id??"new"} product={editing??undefined} busy={busy} onClose={()=>{if(!busy)setEditing(undefined);}} onSave={save} onRemove={editing?async()=>{await store.mutate({action:"remove",productId:editing.id});setEditing(undefined);setNotice("제품을 제거했어요. 과거 복용 기록은 유지돼요.");}:undefined}/>}
  {dialog==="reference"&&<Dialog title="비교 대상과 계산 기준" onClose={()=>setDialog(null)}><SupplementUpperTarget target={target} onChange={setTarget}/><p>같은 날짜·복용 기준을 요약, 차트, 전체 성분표에 함께 적용해요. 차트의 비율은 한 영양소의 확인된 제품별 함량을 분모로 계산하며 미확인을 0으로 처리하지 않아요.</p><SupplementIntakeRules/></Dialog>}
  {dialog==="info"&&<Dialog title="일정 기반 영양 정보" wide onClose={()=>setDialog(null)}>{information(date)}</Dialog>}
  {dialog==="checks"&&<Dialog title={`${date} 복용 기록`} wide onClose={()=>setDialog(null)}><SupplementChecks store={store} app={app} date={date}/></Dialog>}
  {dialog==="history"&&<Dialog title="전체 복용 이력" wide onClose={()=>setDialog(null)}><SupplementHistory store={store}/></Dialog>}
 </div>;
}
