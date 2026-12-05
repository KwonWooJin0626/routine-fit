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
function Fixture(){const[state,setState]=useState(window.fixture);return <div className="rf-v2"><div className="content" data-space="planner"><ScheduleWorkspace state={state} initialDate="2026-12-03" busy={false} onGenerate={()=>{}} onSettings={()=>{}} onSave={async(planner)=>{const r=await fetch('/state',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(planner)});const body=await r.json();if(!r.ok)throw Error(body.error);setState(body);window.fixture=body;}}/></div></div>}createRoot(document.getElementById('root')).render(<Fixture/>);`;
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
async function longPress(page,id){await settled(page);const b=page.locator(`[data-block-id="${id}"] .sp-event-open`);await b.scrollIntoViewIfNeeded();const r=await b.boundingBox();await page.mouse.move(r.x+r.width*.5,r.y+r.height*.5);await page.mouse.down();await page.waitForTimeout(520);await page.mouse.up();await page.locator(`[data-block-id="${id}"].is-time-selected`).waitFor();}
async function drag(page,locator,dy,targetDate){await locator.scrollIntoViewIfNeeded();const r=await locator.boundingBox();const x=r.x+r.width*.5,y=r.y+r.height*.5;let toX=x;if(targetDate){const col=await page.locator(`.sp-day-column[data-date="${targetDate}"]`).boundingBox();toX=col.x+col.width*.5;}await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(toX,y+dy,{steps:8});await page.waitForTimeout(40);await page.mouse.up();}


try{
 app.planner.blocks.push(block({id:'weekend',title:'주말 약속',date:'2026-12-05',start:'14:00',end:'15:00'}));
 for(const viewport of [{width:1360,height:900},{width:390,height:844}]){
  const {page,context}=await open({viewport,isMobile:viewport.width===390,hasTouch:viewport.width===390});
  const toggle=page.getByRole('switch',{name:'평일만 보기',exact:true});
  assert.equal(await page.locator('.sp-day-column').count(),7);
  const before=JSON.stringify(app.planner);const saveCount=saves;
  await toggle.click();assert.equal(await page.locator('.sp-day-column').count(),5);
  assert.equal(await page.locator('[data-block-id="weekend"]').count(),0);
  await page.reload();await toggle.waitFor();await page.waitForFunction(()=>document.querySelectorAll('.sp-day-column').length===5);
  assert.equal(await toggle.getAttribute('aria-checked'),'true');
  await toggle.click();await page.waitForFunction(()=>document.querySelectorAll('.sp-day-column').length===7);
  assert.equal(await page.locator('[data-block-id="weekend"]').count(),1);
  assert.equal(JSON.stringify(app.planner),before);assert.equal(saves,saveCount);
  const scroll=page.locator('.sp-scroll');
  const initial=await page.locator('.sp-hours').boundingBox();
  const overflow=await scroll.evaluate(el=>el.scrollWidth>el.clientWidth);
  if(viewport.width===390){
   assert.ok(overflow,'mobile has horizontal overflow');
   await scroll.evaluate(el=>{el.scrollLeft=0;});
   const cdp=await context.newCDPSession(page);const r=await scroll.boundingBox();
   const touch=async(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
   await touch('touchStart',r.x+r.width-20,r.y+95);
   for(let i=1;i<=8;i++){await touch('touchMove',r.x+r.width-20-i*22,r.y+95);await page.waitForTimeout(20);}
   await touch('touchEnd');await page.waitForTimeout(180);
   assert.ok(await scroll.evaluate(el=>el.scrollLeft>20),'native horizontal swipe');
   await scroll.evaluate(el=>{el.scrollLeft=400;});
   const after=await page.locator('.sp-hours').boundingBox();assert.ok(Math.abs(after.x-initial.x)<2,'time column pinned');
   assert.ok(await scroll.evaluate(el=>el.scrollLeft>0));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),'no page-level horizontal overflow');
  }
  await page.screenshot({path:`outputs/planner-time/weekdays-${viewport.width}.png`,fullPage:true});
  await page.getByRole('button',{name:'하루',exact:true}).click();assert.equal(await toggle.count(),0);
  await page.getByRole('button',{name:'월간',exact:true}).click();assert.equal(await toggle.count(),0);
  await context.close();
 }
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS weekdays: 5/7 columns, persistence, weekend preservation, no writes, sticky hours, internal horizontal scroll, day/month unchanged');
}finally{await browser.close();await new Promise(r=>server.close(r));}
