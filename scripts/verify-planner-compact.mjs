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
 app.planner.templates.push({...block(),id:'library',title:'재사용 블록'});
 for(const viewport of [{width:1360,height:900},{width:390,height:844}]){
  const {page,context}=await open({viewport});
  await page.getByRole('button',{name:'월간',exact:true}).click();
  await page.getByRole('button',{name:'꺼내쓰는 블록 · To-do',exact:true}).click();
  await page.getByRole('button',{name:'보관함 닫기',exact:true}).waitFor();
  assert.ok(await page.getByLabel('카테고리별 블록 보관함',{exact:true}).isVisible());
  if(viewport.width>=1000){const cal=await page.locator('.month-planner').boundingBox();const side=await page.locator('.sp-side-panel').boundingBox();assert.ok(cal.x+cal.width<=side.x,'calendar does not overlap library');assert.ok(side.width>=300&&side.width<=350);}
  else assert.ok(!(await page.locator('.sp-planning-canvas').isVisible()),'mobile library replaces calendar');
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.sp-side-panel').count(),0);
  await page.getByRole('button',{name:'주간',exact:true}).click();
  await page.locator('[data-block-id="flex"] .sp-event-open').click();
  const dialog=page.getByRole(viewport.width>=1000?'region':'dialog',{name:'일정 블록 수정',exact:true});
  await dialog.waitFor();
  if(viewport.width>=1000){const cal=await page.locator('.sp-calendar').boundingBox();const side=await dialog.boundingBox();assert.ok(cal.x+cal.width<=side.x,'calendar does not overlap editor');assert.equal(await page.locator('dialog[open]').count(),0);}
  await dialog.getByLabel('블록 제목',{exact:true}).fill('수정한 과제');
  if(viewport.width>=1000){page.once('dialog',d=>d.dismiss());await page.locator('[data-block-id="repeat"] .sp-event-open').click();assert.equal(await dialog.getByLabel('블록 제목',{exact:true}).inputValue(),'수정한 과제','discard cancelled keeps draft');}

  await page.screenshot({path:`outputs/planner-time/editor-${viewport.width}.png`});
  const save=dialog.getByRole('button',{name:'블록 저장',exact:true});
  let rect=await save.boundingBox();assert.ok(rect.y>=0&&rect.y+rect.height<=viewport.height,'save visible');
  failNext=true;await save.click();await dialog.getByRole('alert').waitFor();
  assert.equal(await dialog.getByLabel('블록 제목',{exact:true}).inputValue(),'수정한 과제');
  await save.click();await dialog.waitFor({state:'detached'});
  assert.equal(state().title,'수정한 과제');
  await page.getByRole('button',{name:'꺼내쓰는 블록 · To-do',exact:true}).click();
  await page.screenshot({path:`outputs/planner-time/panel-${viewport.width}.png`,fullPage:true});
  if(viewport.width>=1000){
   await page.getByRole('button',{name:'전체 시간 · 계획 편집',exact:true}).click();
   await page.locator('.sp-drawer').filter({has:page.locator('.sp-template')}).locator('summary').click();
   const target=page.locator('.sp-day-column[data-date="2026-12-03"] .sp-slot').nth(24);
   await target.scrollIntoViewIfNeeded();await page.locator('.sp-template').dragTo(target);
   const edit=page.getByRole('region',{name:'새 일정 블록',exact:true});await edit.waitFor();
   assert.equal(await edit.getByLabel('블록 제목',{exact:true}).inputValue(),'재사용 블록');
   await edit.getByRole('button',{name:'취소',exact:true}).click();
   assert.ok(await page.getByRole('button',{name:'보관함 닫기',exact:true}).isVisible(),'library restored after editing');
  }
  await page.getByRole('button',{name:'보관함 닫기',exact:true}).click();
  assert.ok(await page.locator('.sp-calendar').isVisible());

  await context.close();
 }
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS non-overlapping panel: desktop library/editor geometry, mobile replacement, Escape, unsaved draft guard, fixed save footer, failure/retry.');
}finally{await browser.close();await new Promise(r=>server.close(r));}
