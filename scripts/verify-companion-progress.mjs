// Local fixtures + real route handlers; no auth bypass is installed in the app.
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {readFile,mkdir,writeFile} from "node:fs/promises";
import {pathToFileURL} from "node:url";
import {build} from "esbuild";
const {chromium}=await import(process.env.PLAYWRIGHT_MODULE?pathToFileURL(process.env.PLAYWRIGHT_MODULE).href:"playwright");
await mkdir("outputs/companion",{recursive:true});
await build({stdin:{resolveDir:process.cwd(),contents:`export * from './lib/pet-api';export * from './lib/state-api';export * from './lib/activity-journal';export * from './lib/pet-engine';export * from './lib/companion-view';export * from './lib/model';`},bundle:true,platform:"node",format:"esm",outfile:"outputs/companion/core.mjs"});
const {createPetHandlers,createStateHandlers,applyJournalCommand,newPetDocument,companionView,stateSchema,defaultAnswers,defaultSchedule,localDate}=await import("../outputs/companion/core.mjs");
const at=Date.now()-3000,begin=at-24*3600000,iso=h=>new Date(begin+h*3600000).toISOString();
const record=(type,from,to,extra={})=>({id:`fixture-${type}`,title:`검증 ${type}`,type,start:iso(from),end:iso(to),intensity:"moderate",status:"done",cancelled:false,feeling:"same",sources:[{kind:"manual",id:type,date:localDate(new Date(iso(from)))}],updatedAt:iso(to),...extra});
let app={version:1,consentAt:iso(0),consentVersion:"2026-10-growth-v1",answers:{...defaultAnswers,name:"검증"},schedule:defaultSchedule,days:[],inbody:[],activityJournal:{records:[record("sleep",0,7),record("study",7,17,{growthKind:"task"}),record("meal",20,20,{mealMinutes:180,fullness:80}),record("commute",20,22),record("rest",22,24)],receipts:[]}};
let doc=newPetDocument("솜이","fixture",new Date(begin-3600000));doc.records=app.activityJournal.records;
let revision=1,petRevision=1,failNext=false;const identity=async()=>"local-fixture-user";
const petHandlers=createPetHandlers(identity,{get:async()=>({document:doc,view:companionView(doc,app),revision:petRevision,appRevision:revision}),mutate:async(_user,input,now)=>{
  assert.equal(input.appRevision,revision);const next=applyJournalCommand(doc,app,input,now);app=stateSchema.parse(next.app);doc=next.document;revision++;petRevision++;
  return {...next,app,document:doc,view:companionView(doc,app),revision:petRevision,appRevision:revision};
}});
const stateHandlers=createStateHandlers(identity,{get:async()=>({payload:JSON.stringify(app),revision}),save:async(_user,payload,expected)=>{if(expected!==revision)return null;app=stateSchema.parse(JSON.parse(payload));return ++revision;},remove:async()=>{throw Error("not used");}});
const css=(await Promise.all(["globals","pet","spaces","ux-refresh","companion-progress"].map(f=>readFile(`app/${f}.css`,"utf8")))).join("\n").replace(/@import[^;]+;/g,"");
const ui=`import React,{useState}from'react';import{createRoot}from'react-dom/client';import{PetHome}from'./components/pet-companion';import{CompanionProgress}from'./components/companion-progress';import{ExecutionConfirmDialog}from'./components/execution-confirm-dialog';import{usePetCompanion}from'./components/use-pet-companion';import{humanDocument}from'./lib/activity-journal';
function Fixture(){const[state,setState]=useState(window.fixture.state),[revision,setRevision]=useState(window.fixture.revision),[draft,setDraft]=useState(null),[busy,setBusy]=useState(false);const pet=usePetCompanion(state,revision,false,(s,r)=>{setState(s);setRevision(r)});const save=async lifeBurden=>{const r=await fetch('/api/state',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({state:{...state,lifeBurden},revision})});const b=await r.json();if(!r.ok)throw Error(b.error);setState({...state,lifeBurden});setRevision(b.revision)};return <div className="rf-v2"><PetHome pet={pet.result} busy={busy} loading={pet.loading} error={pet.error} onSettings={()=>{}} onCheckin={()=>{}} onRecord={setDraft} onCommand={pet.mutate}/>{pet.result?.document&&<CompanionProgress app={state} pet={pet.result} busy={busy} onSave={save} onEdit={r=>setDraft({source:r.sources[0],title:r.title,type:r.type,minutes:60,existing:r})}/>} {draft&&<ExecutionConfirmDialog draft={draft} document={humanDocument(state,pet.result?.document)} busy={busy} onClose={()=>setDraft(null)} onSave={async c=>{setBusy(true);try{await pet.mutate(c)}finally{setBusy(false)}}}/>}</div>}createRoot(document.getElementById('root')).render(<Fixture/>);`;
await build({stdin:{resolveDir:process.cwd(),contents:ui,loader:"tsx"},bundle:true,platform:"browser",jsx:"automatic",define:{"process.env.NODE_ENV":'"production"'},outfile:"outputs/companion/ui.js"});
const server=createServer(async(req,res)=>{try{
 if(req.url.startsWith('/api/')){
   if(failNext&&req.method==="PUT"){failNext=false;res.writeHead(503,{"Content-Type":"application/json"});res.end(JSON.stringify({error:"검증용 저장 실패"}));return;}
   let body="";for await(const c of req)body+=c;const request=new Request('http://127.0.0.1:5188'+req.url,{method:req.method,headers:req.headers,...(body?{body}:{})});
   const h=req.url==='/api/pet'?petHandlers:stateHandlers,response=await h[req.method](request);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(await response.text());return;
 }
 if(req.url==='/ui.js'){res.writeHead(200,{'Content-Type':'application/javascript'});res.end(await readFile('outputs/companion/ui.js'));return;}
 if(/^\/pet\/samoyed-puppy\/aligned-v2\/[a-z-]+\.webp$/.test(req.url)){res.writeHead(200,{'Content-Type':'image/webp'});res.end(await readFile('public'+req.url));return;}
 res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css} body{padding:16px;background:#f4f6f9}.rf-v2{max-width:1050px;margin:auto}</style><div id="root"></div><script>window.fixture=${JSON.stringify({state:app,revision})}</script><script src="/ui.js"></script>`);
}catch(e){res.writeHead(500);res.end(e.message);}});
await new Promise(r=>server.listen(5188,'127.0.0.1',r));
const browser=await chromium.launch({headless:true,channel:'chrome'}),errors=[];
try{
 const context=await browser.newContext({viewport:{width:1280,height:1000}}),page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5188');await page.getByRole('heading',{name:'생활 부담 80 / 100'}).waitFor();
 await page.getByText('오늘 마음과 컨디션 남기기',{exact:false}).click();await page.getByLabel('오늘 마음의 부담',{exact:true}).selectOption('4');await page.getByLabel('오늘 컨디션',{exact:true}).selectOption('2');
 failNext=true;await page.getByRole('button',{name:'오늘 피드백 저장',exact:true}).click();await page.getByRole('alert').filter({hasText:'검증용 저장 실패'}).waitFor();assert.equal(app.lifeBurden,undefined);
 await page.getByRole('button',{name:'오늘 피드백 저장',exact:true}).click();await page.getByRole('status').filter({hasText:'피드백과 개인화 설정을 저장'}).waitFor();assert.equal(app.lifeBurden.feedback.length,1);
 await page.reload();await page.getByRole('heading',{name:'생활 부담 80 / 100'}).waitFor();await page.getByText('오늘 마음과 컨디션 남기기',{exact:false}).click();assert.equal(await page.getByLabel('오늘 마음의 부담',{exact:true}).inputValue(),'4');
 await page.getByRole('button',{name:'전체 기록 보기',exact:true}).click();await page.getByLabel('활동 종류',{exact:true}).selectOption('task');assert.ok((await page.getByRole('dialog').innerText()).includes('📖'));await page.getByRole('button',{name:'닫기',exact:true}).click();
 const rest=page.locator('.companion-log-row').filter({hasText:'검증 rest'});await rest.locator('summary').click();await rest.getByRole('button',{name:'수행 기록 수정·취소'}).click();await page.getByRole('button',{name:'이 수행 기록 취소',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});await page.getByRole('heading',{name:'생활 부담 94 / 100'}).waitFor();assert.ok(app.activityJournal.records.find(r=>r.type==='rest').cancelled);
 await page.getByRole('button',{name:'활동',exact:true}).click();await page.getByLabel('활동 이름',{exact:true}).fill('브라우저 실천');await page.getByLabel('어떤 활동이었나요?',{exact:true}).selectOption('growth');await page.getByRole('button',{name:'60분',exact:true}).click();await page.getByRole('button',{name:'실제 수행으로 반영',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});await page.getByRole('heading',{name:'생활 부담 100 / 100'}).waitFor();assert.ok(app.activityJournal.records.some(r=>r.title==='브라우저 실천'));
 await page.screenshot({path:'outputs/companion/desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'전체 기록 보기',exact:true}).click();await page.getByRole('dialog').waitFor();assert.ok(await page.getByLabel('실천 기록 날짜',{exact:true}).isVisible());await page.screenshot({path:'outputs/companion/mobile.png',fullPage:true});
 await writeFile('outputs/companion/fixture-state.json',JSON.stringify(app,null,2));assert.deepEqual(errors,[]);
 console.log('PASS UI -> actual API handlers -> validated persisted state -> reload: reference 80, feedback retry, category emoji filter, cancellation 94, new activity 100, mobile history, no runtime errors. Fixtures only.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
