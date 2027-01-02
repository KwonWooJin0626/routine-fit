// Isolated local UI fixture. No credentials or production data are used.
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const modulePath=process.env.PLAYWRIGHT_MODULE,chromePath=process.env.CHROME_PATH;
const {chromium}=await import(modulePath?pathToFileURL(modulePath).href:"playwright");
const out="outputs/block-removal";
await mkdir(out,{recursive:true});
await build({entryPoints:["lib/model.ts","lib/planner-model.ts","lib/planner.ts"],bundle:true,platform:"node",format:"esm",outdir:out,outExtension:{".js":".mjs"}});
const {defaultAnswers,defaultSchedule,localDate}=await import("../outputs/block-removal/model.mjs");
const {plannerSchema}=await import("../outputs/block-removal/planner-model.mjs");
const {addDate,weekday,occursOn}=await import("../outputs/block-removal/planner.mjs");
const today=localDate(),lastWeek=addDate(today,-7),nextWeek=addDate(today,7);
const block=(v={})=>({id:"class",groupId:"family",title:"영어 수업",category:"study",kind:"fixed",date:lastWeek,weekdays:[weekday(today)],excludedDates:[],start:"14:00",end:"15:00",mental:3,physical:2,shade:1,location:"",task:"",...v});
const {id,kind,date,weekdays,excludedDates,...content}=block();
const fixture=()=>({version:1,consentAt:"2026-12-02T00:00:00Z",consentVersion:"test",answers:{...defaultAnswers,name:"제거 검증"},schedule:defaultSchedule,inbody:[],days:[],planner:{setupComplete:true,templates:[{...content,id:"library"}],records:[{blockId:"class",date:lastWeek,title:"영어 수업",start:"14:00",end:"15:00",status:"done",recordedAt:`${lastWeek}T07:00:00Z`}],blocks:[block(),block({id:"solo",groupId:"solo",title:"병원 예약",kind:"once",date:today,weekdays:[],start:"10:00",end:"11:00"})]}});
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
await new Promise(r=>server.listen(5191,"127.0.0.1",r));
const browser=await chromium.launch({headless:true,...(chromePath?{executablePath:chromePath}:{channel:"chrome"})});
const errors=[],planned=(id,date)=>app.planner.blocks.some(b=>b.id===id&&occursOn(b,date));
try{
  for(const viewport of [{width:1360,height:900},{width:390,height:844}]){
    app=fixture();
    const context=await browser.newContext({viewport}),page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
    await page.goto("http://127.0.0.1:5191");
    const open=async id=>{await page.locator(`[data-block-id="${id}"] .sp-event-open`).click();await page.getByRole("button",{name:"블록 제거",exact:true}).click();};
    const dialog=page.getByRole("dialog",{name:"‘영어 수업’ 블록 제거",exact:true}),library=dialog.getByRole("switch",{name:"보관함에서도 삭제하기"});
    const confirm=dialog.getByRole("button",{name:"제거",exact:true}),undo=page.getByRole("button",{name:"되돌리기",exact:true});
    const enabled=async()=>{for(let n=0;n<40&&await undo.isDisabled();n++)await page.waitForTimeout(50);assert.ok(await undo.isEnabled());};
    const undone=async()=>{await undo.click();await page.locator('.sp-history button[aria-label="되돌리기"]:disabled').waitFor();assert.deepEqual(app.planner.blocks,fixture().planner.blocks);assert.equal(app.planner.templates.length,1);};

    await open("class");await dialog.waitFor();
    assert.ok(await dialog.getByRole("radio",{name:/이 블록만 제거/}).isChecked());assert.equal(await library.count(),0,"library switch belongs to remove-all");
    await dialog.getByRole("button",{name:"취소",exact:true}).click();await dialog.waitFor({state:"detached"});
    assert.ok(await page.getByLabel("블록 제목",{exact:true}).isVisible(),"cancel returns to the editor");
    await page.getByRole("button",{name:"블록 제거",exact:true}).click();
    failNext=true;await confirm.click();await dialog.getByRole("alert").waitFor();
    await confirm.click();await enabled();
    assert.ok(!planned("class",today)&&planned("class",nextWeek));
    const box=await undo.boundingBox();assert.ok(box.y>=0&&box.y+box.height<=viewport.height,"undo is on screen");
    await page.screenshot({path:`${out}/undo-${viewport.width}.png`});await undone();

    await open("class");await dialog.getByRole("radio",{name:/같은 블록 모두 제거/}).check();
    assert.equal(await library.getAttribute("aria-checked"),"false");await library.click();
    await page.screenshot({path:`${out}/dialog-${viewport.width}.png`});
    await confirm.click();await enabled();
    assert.ok(planned("class",lastWeek)&&!planned("class",today)&&!planned("class",nextWeek));assert.equal(app.planner.templates.length,0);assert.equal(app.planner.records.length,1);
    await undone();

    await open("solo");await enabled();
    assert.equal(await page.locator("dialog[open]").count(),0,"a single block is removed without a question");assert.ok(!planned("solo",today));await undone();

    await page.getByRole("button",{name:"꺼내쓰는 블록 · To-do",exact:true}).click();
    await page.locator(".sp-drawer").filter({has:page.locator(".sp-template")}).locator("summary").click();
    await page.getByRole("button",{name:"영어 수업 상세 정보 펼치기",exact:true}).click();
    await page.getByRole("button",{name:"영어 수업 블록 제거",exact:true}).click();await dialog.waitFor();
    await page.screenshot({path:`${out}/library-${viewport.width}.png`});
    await confirm.click();await enabled();assert.equal(app.planner.templates.length,0);assert.ok(planned("class",today));await undone();
    await context.close();
  }
  assert.deepEqual(errors,[]);
  console.log("PASS block removal: one, all, library switch, single block without a question, save failure, undo, desktop and mobile.");
}finally{await browser.close();await new Promise(r=>server.close(r));}
