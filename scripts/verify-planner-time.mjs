// Isolated local UI fixture. No credentials or production data are used.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const modulePath=process.env.PLAYWRIGHT_MODULE;
const {chromium}=await import(modulePath?pathToFileURL(modulePath).href:"playwright");
await mkdir("outputs/planner-time",{recursive:true});
await build({entryPoints:["lib/model.ts","lib/planner-model.ts"],bundle:true,platform:"node",format:"esm",outdir:"outputs/planner-time",outExtension:{".js":".mjs"}});
const {defaultAnswers,defaultSchedule}=await import("../outputs/planner-time/model.mjs");
const {plannerSchema}=await import("../outputs/planner-time/planner-model.mjs");
const block=(v={})=>({id:"flex",title:"유동 과제",category:"task",kind:"once",date:"2026-12-03",weekdays:[],excludedDates:[],start:"14:00",end:"15:00",mental:3,physical:2,shade:1,location:"",task:"",...v});
const fixture=()=>({version:1,consentAt:"2026-12-02T00:00:00Z",consentVersion:"test",answers:{...defaultAnswers,name:"조작 검증"},schedule:defaultSchedule,inbody:[],days:[],planner:{setupComplete:true,blocks:[block(),block({id:"repeat",title:"반복 수업",kind:"fixed",weekdays:[4],date:"2026-12-03",until:"2026-12-31",start:"10:00",end:"11:00"})],templates:[],records:[{blockId:"repeat",date:"2026-12-03",title:"반복 수업",start:"10:00",end:"11:00",status:"done",recordedAt:"2026-12-03T02:00:00Z"}]}});
let app=fixture(),failNext=false,saves=0;
const source=`import React,{useState} from 'react';import{createRoot}from'react-dom/client';import{ScheduleWorkspace}from'./components/schedule-workspace';
function Fixture(){const[state,setState]=useState(window.fixture);return <div className="rf-v2"><ScheduleWorkspace state={state} initialDate="2026-12-03" busy={false} onGenerate={()=>{}} onSettings={()=>{}} onSave={async(planner)=>{const r=await fetch('/state',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(planner)});const body=await r.json();if(!r.ok)throw Error(body.error);setState(body);window.fixture=body;}}/></div>}createRoot(document.getElementById('root')).render(<Fixture/>);`;
await build({stdin:{contents:source,resolveDir:process.cwd(),loader:"tsx"},bundle:true,platform:"browser",jsx:"automatic",outfile:"outputs/planner-time/ui.js",define:{"process.env.NODE_ENV":'"production"'}});
const css=(await Promise.all(["globals","spaces","planner","ux-refresh","planner-time-edit","planner-month","planner-compact","first-steps","planner-soft","todo-sessions"].map(n=>readFile(`app/${n}.css`,"utf8")))).join("\n").replace(/@import[^;]+;/g,"");
const server=createServer(async(req,res)=>{try{
  if(req.url==="/state"&&req.method==="PUT"){
    let body="";for await(const c of req)body+=c;
    if(failNext){failNext=false;res.writeHead(503,{"Content-Type":"application/json"});res.end(JSON.stringify({error:"검증용 저장 실패"}));return;}
    app={...app,planner:plannerSchema.parse(JSON.parse(body))};saves++;res.writeHead(200,{"Content-Type":"application/json"});res.end(JSON.stringify(app));return;
  }
  if(req.url==="/ui.js"){res.writeHead(200,{"Content-Type":"application/javascript"});res.end(await readFile("outputs/planner-time/ui.js"));return;}
  if(req.url==="/favicon.ico"){res.writeHead(204);res.end();return;}
  res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});res.end(`<html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css} body{margin:0;padding:16px;background:#f4f6f9;font-family:Arial,sans-serif}.rf-v2{max-width:1350px;margin:auto}</style><div id="root"></div><script>window.fixture=${JSON.stringify(app)};localStorage.setItem('routine-fit-plan-view','week');</script><script src="/ui.js"></script></html>`);
}catch(e){res.writeHead(500);res.end(e.message);}});
await new Promise(r=>server.listen(5189,"127.0.0.1",r));
const browser=await chromium.launch({headless:true,channel:"chrome"});
const errors=[];
async function open(options={}){const context=await browser.newContext({viewport:{width:1360,height:1000},...options});const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));await page.goto("http://127.0.0.1:5189");await page.locator('[data-block-id="flex"]').waitFor();return {page,context};}
const state=()=>app.planner.blocks.find(b=>b.id==="flex");
const wait=async check=>{for(let i=0;i<70;i++){if(check())return;await new Promise(r=>setTimeout(r,50));}assert.ok(check(),"expected saved plan");};
async function settled(page){await page.waitForFunction(()=>!document.querySelector('.is-time-selected')&&!Array.from(document.querySelectorAll('.sp-time-edit-bar')).some(e=>e.textContent.includes('저장하고 있어요')));await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
async function centerInTimeline(locator){await locator.scrollIntoViewIfNeeded();await locator.evaluate(e=>{const s=e.closest('.sp-scroll');if(s){const r=e.getBoundingClientRect(),v=s.getBoundingClientRect();s.scrollTop+=r.top+r.height/2-(v.top+v.height/2);}});await locator.page().evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
async function longPress(page,id){await settled(page);const b=page.locator(`[data-block-id="${id}"] .sp-event-open`);await centerInTimeline(b);const r=await b.boundingBox();await page.mouse.move(r.x+r.width*.5,r.y+r.height*.5);await page.mouse.down();await page.waitForTimeout(520);await page.mouse.up();await page.locator(`[data-block-id="${id}"].is-time-selected`).waitFor();}
async function drag(page,locator,dy,targetDate){await centerInTimeline(locator);const r=await locator.boundingBox();const x=r.x+r.width*.5,y=r.y+r.height*.5;let toX=x;if(targetDate){const col=await page.locator(`.sp-day-column[data-date="${targetDate}"]`).boundingBox();toX=col.x+col.width*.5;}await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(toX,y+dy,{steps:8});await page.waitForTimeout(40);await page.mouse.up();}
try{
  const {page}=await open();
  await longPress(page,"flex");assert.ok(await page.getByRole("button",{name:"유동 과제 종료 시간 조절",exact:true}).isVisible());
  await drag(page,page.locator('[data-block-id="flex"] .sp-event-open'),24);
  await wait(()=>state().start==="14:30");assert.equal(state().end,"15:30");
  await page.reload();await page.locator('[data-block-id="flex"]').waitFor();assert.equal(await page.locator('[data-block-id="flex"] small').first().textContent(),"14:30–15:30");
  await longPress(page,"flex");
  const covered=await page.getByRole("button",{name:"유동 과제 종료 시간 조절",exact:true}).boundingBox();
  await page.evaluate(r=>{const t=document.createElement('div');t.className='toast';t.id='fixture-toast';t.textContent='저장 완료';Object.assign(t.style,{position:'fixed',left:r.x+'px',top:r.y+'px',bottom:'auto',width:r.width+'px',height:r.height+'px',zIndex:'9999'});document.querySelector('.rf-v2').append(t);},covered);
  await drag(page,page.getByRole("button",{name:"유동 과제 종료 시간 조절",exact:true}),24);
  await page.locator('#fixture-toast').evaluate(e=>e.remove());
  await wait(()=>state().end==="16:00");assert.equal(state().start,"14:30");
  await longPress(page,"flex");await drag(page,page.getByRole("button",{name:"유동 과제 시작 시간 조절",exact:true}),-12);
  await wait(()=>state().start==="14:15");assert.equal(state().end,"16:00");
  await longPress(page,"flex");await drag(page,page.locator('[data-block-id="flex"] .sp-event-open'),0,"2026-12-04");
  await wait(()=>state().date==="2026-12-04");assert.equal(state().start,"14:15");assert.equal(state().end,"16:00");
  await longPress(page,"flex");const savedBeforeCancel=saves;
  let cancelBox=await page.locator('[data-block-id="flex"] .sp-event-open').boundingBox();
  await page.mouse.move(cancelBox.x+cancelBox.width*.5,cancelBox.y+cancelBox.height*.5);await page.mouse.down();await page.mouse.move(cancelBox.x+cancelBox.width*.5,cancelBox.y+cancelBox.height*.5+24,{steps:4});await page.keyboard.press("Escape");await page.mouse.up();assert.equal(saves,savedBeforeCancel);
  const before=structuredClone(app.planner.records);
  await longPress(page,"repeat");await drag(page,page.locator('[data-block-id="repeat"] .sp-event-open'),24);
  await page.getByRole("dialog").waitFor();assert.equal(saves,4);await page.getByRole("button",{name:"변경 저장",exact:true}).click();
  await wait(()=>app.planner.blocks.length===3);assert.deepEqual(app.planner.records,before);
  assert.ok(app.planner.blocks.find(b=>b.id==="repeat").excludedDates.includes("2026-12-03"));
  await longPress(page,"flex");const beforeFailure=structuredClone(state());failNext=true;
  await drag(page,page.locator('[data-block-id="flex"] .sp-event-open'),12);
  await page.getByRole("alert").filter({hasText:"원래 일정을 유지"}).waitFor();assert.deepEqual(state(),beforeFailure);
  await page.screenshot({path:"outputs/planner-time/desktop.png",fullPage:true});
  console.log("PASS desktop: hold, move, both resize handles, weekday move, repeat exception, record preservation, reload, save failure rollback");
  await page.context().close();
  app=fixture();const mobile=await open({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1});const p=mobile.page,cdp=await mobile.context.newCDPSession(p);
  const touch=async(type,x,y)=>cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"||type==="touchCancel"?[]:[{x,y,id:1}]});
  let box=await p.locator('[data-block-id="flex"] .sp-event-open').boundingBox();
  await p.locator('[data-block-id="flex"]').scrollIntoViewIfNeeded();box=await p.locator('[data-block-id="flex"] .sp-event-open').boundingBox();
  await touch("touchStart",box.x+box.width*.5,box.y+box.height*.5);await p.waitForTimeout(520);await touch("touchEnd");
  await p.locator('[data-block-id="flex"].is-time-selected').waitFor();
  const handle=p.getByRole("button",{name:"유동 과제 종료 시간 조절",exact:true});await handle.scrollIntoViewIfNeeded();box=await handle.boundingBox();
  let x=box.x+box.width*.5,y=box.y+box.height*.5;
  await touch("touchStart",x,y);await touch("touchMove",x,y+24);await p.waitForTimeout(40);await touch("touchEnd");
  await wait(()=>state().end==="15:30");
  await settled(p);
  await p.locator('[data-block-id="flex"]').scrollIntoViewIfNeeded();box=await p.locator('[data-block-id="flex"] .sp-event-open').boundingBox();
  await touch("touchStart",box.x+box.width*.5,box.y+box.height*.5);await p.waitForTimeout(520);await touch("touchEnd");
  await p.locator('[data-block-id="flex"].is-time-selected').waitFor();await p.screenshot({path:"outputs/planner-time/mobile-selected.png",fullPage:true});
  box=await p.locator('[data-block-id="flex"] .sp-event-open').boundingBox();x=box.x+box.width*.5;y=box.y+box.height*.5;
  await touch("touchStart",x,y);await touch("touchMove",x,y+24);await p.waitForTimeout(40);await touch("touchEnd");
  await wait(()=>state().start==="14:30");assert.equal(state().end,"16:00");
  await p.screenshot({path:"outputs/planner-time/mobile.png",fullPage:true});assert.deepEqual(errors,[]);
  console.log("PASS mobile: native touch long press, full axis expansion, touch resize and move; no browser runtime errors");
  await mobile.context.close();
  app=fixture();app.planner.blocks.push(block({id:"conflict",title:"겹침 테스트",start:"15:00",end:"16:00"}));
  const overlap=await open();await longPress(overlap.page,"flex");await drag(overlap.page,overlap.page.locator('[data-block-id="flex"] .sp-event-open'),24);
  await overlap.page.getByRole("button",{name:"겹침을 유지하고 저장",exact:true}).waitFor();assert.equal(state().start,"14:00");
  await overlap.page.getByRole("button",{name:"취소",exact:true}).click();assert.equal(state().start,"14:00");
  await longPress(overlap.page,"flex");await drag(overlap.page,overlap.page.locator('[data-block-id="flex"] .sp-event-open'),24);
  await overlap.page.getByRole("button",{name:"겹침을 유지하고 저장",exact:true}).click();await wait(()=>state().start==="14:30");
  assert.equal(app.planner.blocks.find(b=>b.id==="conflict").start,"15:00");
  console.log("PASS overlapping drop: confirm/cancel without pushing other plans; Escape cancels active drag");
}finally{await browser.close();await new Promise(r=>server.close(r));}
