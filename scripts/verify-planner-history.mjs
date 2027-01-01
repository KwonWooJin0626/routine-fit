// Isolated local UI fixture. No credentials or production data are used.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const modulePath=process.env.PLAYWRIGHT_MODULE,chromePath=process.env.CHROME_PATH;
const {chromium}=await import(modulePath?pathToFileURL(modulePath).href:"playwright");
const out="outputs/planner-history";
await mkdir(out,{recursive:true});
await build({entryPoints:["lib/model.ts","lib/planner-model.ts","lib/planner.ts"],bundle:true,platform:"node",format:"esm",outdir:out,outExtension:{".js":".mjs"}});
const {defaultAnswers,defaultSchedule,localDate}=await import("../outputs/planner-history/model.mjs");
const {plannerSchema}=await import("../outputs/planner-history/planner-model.mjs");
const {addDate,weekday}=await import("../outputs/planner-history/planner.mjs");
const today=localDate(),lastWeek=addDate(today,-7),nextWeek=addDate(today,7);
const block=(v={})=>({id:"class",groupId:"family",title:"영어 수업",category:"study",kind:"fixed",date:lastWeek,weekdays:[weekday(today)],excludedDates:[],start:"14:00",end:"15:00",mental:3,physical:2,shade:1,location:"",task:"",...v});
const {id,kind,date,weekdays,excludedDates,...content}=block();
const fixture=()=>({version:1,consentAt:"2026-12-02T00:00:00Z",consentVersion:"test",answers:{...defaultAnswers,name:"되돌리기 검증"},schedule:defaultSchedule,inbody:[],days:[],planner:{setupComplete:true,templates:[{...content,id:"library"}],records:[{blockId:"class",date:lastWeek,title:"영어 수업",start:"14:00",end:"15:00",status:"done",recordedAt:`${lastWeek}T07:00:00Z`}],blocks:[block(),block({id:"solo",groupId:"solo",title:"병원 예약",kind:"once",date:today,weekdays:[],start:"10:00",end:"11:00"})]}});
let app=fixture(),failNext=false;
const source=`import React,{useState} from 'react';import{createRoot}from'react-dom/client';import{ScheduleWorkspace}from'./components/schedule-workspace';
function Fixture(){const[state,setState]=useState(window.fixture);return <div className="rf-v2"><div className="content" data-space="planner"><ScheduleWorkspace state={state} initialDate="${today}" busy={false} onGenerate={()=>{}} onSettings={()=>{}} onSave={async(planner)=>{const r=await fetch('/state',{method:'PUT',body:JSON.stringify(planner)});const body=await r.json();if(!r.ok)throw Error(body.error);setState(body);}}/></div></div>}createRoot(document.getElementById('root')).render(<Fixture/>);`;
await build({stdin:{contents:source,resolveDir:process.cwd(),loader:"tsx"},bundle:true,platform:"browser",jsx:"automatic",outfile:`${out}/ui.js`,define:{"process.env.NODE_ENV":'"production"'}});
const sheets=[...(await readFile("app/layout.tsx","utf8")).matchAll(/import "\.\/([\w-]+\.css)"/g)].map(m=>m[1]);
const load=async name=>{const text=await readFile(`app/${name}`,"utf8");let css="";for(const m of text.matchAll(/@import\s+"\.\/([\w-]+\.css)"[^;]*;/g))css+=await load(m[1]);return css+text.replace(/@import[^;]+;/g,"");};
const css=(await Promise.all(sheets.map(load))).join("\n");
const server=createServer(async(req,res)=>{
  if(req.url==="/state"){
    let body="";for await(const c of req)body+=c;
    if(failNext){failNext=false;res.writeHead(503);res.end(JSON.stringify({error:"검증용 저장 실패"}));return;}
    app={...app,planner:plannerSchema.parse(JSON.parse(body))};res.end(JSON.stringify(app));return;
  }
  if(req.url==="/ui.js"){res.writeHead(200,{"Content-Type":"application/javascript"});res.end(await readFile(`${out}/ui.js`));return;}
  res.writeHead(200,{"Content-Type":"text/html; charset=utf-8"});res.end(`<!doctype html><html lang="ko"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script>window.fixture=${JSON.stringify(app)};localStorage.setItem('routine-fit-plan-view','day');</script><script src="/ui.js"></script></html>`);
});
await new Promise(r=>server.listen(5192,"127.0.0.1",r));
const browser=await chromium.launch({headless:true,...(chromePath?{executablePath:chromePath}:{channel:"chrome"})});
const errors=[];
try{
  for(const viewport of [{width:1360,height:900},{width:390,height:844}]){
    app=fixture();
    const context=await browser.newContext({viewport}),page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
    await page.goto("http://127.0.0.1:5192");
    const undo=page.getByRole("button",{name:"되돌리기",exact:true}),redo=page.getByRole("button",{name:"다시 실행",exact:true});
    const until=async check=>{for(let n=0;n<60&&!await check();n++)await page.waitForTimeout(50);assert.ok(await check(),check.toString());};
    const title=id=>app.planner.blocks.find(b=>b.id===id)?.title;
    assert.ok(await undo.isDisabled()&&await redo.isDisabled());assert.equal(await page.locator(".sp-undo").count(),0);
    const toggle=await page.locator(".sp-main-view").boundingBox(),box=await undo.boundingBox(),end=await redo.boundingBox(),top=await page.locator(".sp-top-actions").boundingBox();
    assert.ok(box.x>=toggle.x+toggle.width&&box.x-toggle.x-toggle.width<=12&&Math.abs(box.y+box.height/2-toggle.y-toggle.height/2)<2,"beside the view switch");
    assert.ok(top.y>=end.y+end.height||end.x+end.width<=top.x,"no overlap with the actions");assert.ok(top.x+top.width<=viewport.width,"actions stay on screen");
    const before=(await page.locator(".sp-calendar").boundingBox()).y;

    // 1. edit, 2. remove
    await page.locator('[data-block-id="solo"] .sp-event-open').click();
    assert.ok(await undo.isDisabled(),"locked while the editor is open");
    await page.getByLabel("블록 제목",{exact:true}).fill("치과 예약");await page.getByRole("button",{name:/^블록 저장|겹쳐도/}).click();
    await until(async()=>title("solo")==="치과 예약"&&await undo.isEnabled());
    await page.locator('[data-block-id="solo"] .sp-event-open').click();await page.getByRole("button",{name:"블록 제거",exact:true}).click();
    await until(async()=>!title("solo")&&await undo.isEnabled());
    assert.equal((await page.locator(".sp-calendar").boundingBox()).y,before,"the calendar does not move after a change");

    failNext=true;await undo.click();await page.getByText("검증용 저장 실패").first().waitFor();assert.ok(!title("solo")&&await undo.isEnabled(),"a failed save keeps the step");
    await undo.click();await until(async()=>title("solo")==="치과 예약"&&await redo.isEnabled());
    await page.screenshot({path:`${out}/history-${viewport.width}.png`});
    await undo.click();await until(async()=>title("solo")==="병원 예약"&&await undo.isDisabled());
    assert.deepEqual(app.planner.blocks.map(b=>b.id),["class","solo"]);
    await redo.click();await until(async()=>title("solo")==="치과 예약"&&await undo.isEnabled());
    await page.locator("body").press("Control+Shift+z");await until(async()=>!title("solo")&&await redo.isDisabled());
    await page.locator("body").press("Control+z");await until(async()=>title("solo")==="치과 예약"&&await redo.isEnabled());
    // A new change clears redo.
    await page.locator('[data-block-id="solo"] .sp-event-open').click();await page.getByLabel("블록 제목",{exact:true}).fill("안과 예약");await page.getByRole("button",{name:/^블록 저장|겹쳐도/}).click();
    await until(async()=>title("solo")==="안과 예약"&&await undo.isEnabled());assert.ok(await redo.isDisabled());
    await context.close();
  }
  assert.deepEqual(errors,[]);
  console.log("PASS planner history: placement, edit, remove, undo, redo, shortcuts, save failure, desktop and mobile.");
}finally{await browser.close();await new Promise(r=>server.close(r));}
