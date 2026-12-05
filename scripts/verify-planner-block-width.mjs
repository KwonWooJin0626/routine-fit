// Read-only fixtures reproducing a week with confirmed plans and separate actual work.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {mkdir,readFile} from 'node:fs/promises';
import {build} from 'esbuild';
import {chromium} from '../outputs/browser-tools/node_modules/playwright-core/index.mjs';
await mkdir('outputs/planner-width',{recursive:true});
await build({entryPoints:['lib/model.ts'],bundle:true,platform:'node',format:'esm',outfile:'outputs/planner-width/model.mjs'});
const {defaultAnswers,defaultSchedule}=await import('../outputs/planner-width/model.mjs');
const dates=['2026-11-30','2026-12-01','2026-12-02','2026-12-03'],at=(date,time)=>new Date(date+'T'+time+':00+09:00').toISOString();
const blocks=dates.map((date,i)=>({id:'plan'+i,title:i===1?'헬스':'줄기세포공학',category:i===1?'exercise':'study',date,kind:'once',weekdays:[],excludedDates:[],start:i===1?'11:00':'09:00',end:i===1?'13:00':'10:30',mental:3,physical:2,shade:1,location:'',task:''}));
const record=(id,date,start,end,sources)=>({id,title:'줄기세포공학',type:'study',start:at(date,start),end:at(date,end),sources,status:'done',intensity:'moderate',feeling:'same',cancelled:false,updatedAt:at('2026-12-05','16:00')});
const matching=record('exact',dates[0],'09:00','10:30',[{kind:'planner',id:'plan0',date:dates[0]}]);
const independent=record('later',dates[1],'14:00','15:00',[{kind:'manual',id:'later',date:dates[1]}]);
const partial=record('partial',dates[2],'09:15','10:00',[{kind:'planner',id:'plan2',date:dates[2]}]);
let compare=true;
const fixture=()=>({version:1,consentAt:at('2026-12-05','16:00'),consentVersion:'2026-10-growth-v1',answers:{...defaultAnswers,name:'폭 검증'},schedule:defaultSchedule,days:[],inbody:[],planner:{setupComplete:true,blocks,templates:[],records:[{blockId:'plan0',date:dates[0],status:'done',title:'줄기세포공학',start:'09:00',end:'10:30',recordedAt:at('2026-12-05','16:00')}]},activityJournal:{records:[matching,independent,...(compare?[partial]:[])],receipts:[]}});
const source=`import React from 'react';import{createRoot}from'react-dom/client';import{ScheduleWorkspace}from'./components/schedule-workspace';createRoot(document.getElementById('root')).render(<div className="rf-v2"><ScheduleWorkspace initialDate="2026-12-03" state={window.fixture} busy={false} onSave={async()=>{}} onGenerate={()=>{}} onSettings={()=>{}} onEditActual={r=>window.edited=r.id} onRecord={async(b,d,s)=>{window.edited=b.id+':'+s}}/></div>);`;
await build({stdin:{contents:source,resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',jsx:'automatic',outfile:'outputs/planner-width/ui.js',define:{'process.env.NODE_ENV':'"production"'}});
const css=(await Promise.all(['globals','spaces','planner','ux-refresh','planner-time-edit','planner-month','planner-compact','first-steps','planner-soft','todo-sessions'].map(n=>readFile('app/'+n+'.css','utf8')))).join('\n').replace(/@import[^;]+;/g,'');
const server=createServer(async(req,res)=>{if(req.url==='/ui.js'){res.setHeader('Content-Type','application/javascript');res.end(await readFile('outputs/planner-width/ui.js'));return;}res.setHeader('Content-Type','text/html; charset=utf-8');res.end(`<html><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}body{margin:0;padding:12px;font-family:Arial,sans-serif;background:#f5f6f9}</style><div id="root"></div><script>window.fixture=${JSON.stringify(fixture())};localStorage.setItem('routine-fit-plan-view','week');</script><script src="/ui.js"></script></html>`);});
await new Promise(r=>server.listen(5188,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'chrome'});
try{for(const width of [1440,390]){
 const context=await browser.newContext({viewport:{width,height:1000},timezoneId:'Asia/Seoul'}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 const open=async()=>{await p.goto('http://127.0.0.1:5188');await p.locator('[data-block-id="plan0"]').waitFor();};
 compare=true;await open();
 assert.equal(await p.locator('[data-actual-id="exact"]').count(),0,'exact execution remains a confirmed badge');
 const plan=p.locator('[data-block-id="plan0"]');await plan.getByRole('button',{name:'줄기세포공학 실제 수행 수정',exact:true}).click();assert.equal(await p.evaluate(()=>window.edited),'plan0:edit');
 const size=async locator=>locator.evaluate(e=>({width:e.getBoundingClientRect().width,column:e.closest('.sp-day-column').getBoundingClientRect().width}));
 for(const id of ['plan0','plan1','plan3']){const s=await size(p.locator('[data-block-id="'+id+'"]'));assert.ok(s.width>s.column*.95,'unrelated times retain full width');}
 for(const locator of [p.locator('[data-block-id="plan2"]'),p.locator('[data-actual-id="partial"]')]){const s=await size(locator);assert.ok(s.width>=145&&s.width<s.column*.55,'distinct overlapping facts retain readable comparison columns');}
 assert.equal(await p.locator('[data-block-id="plan3"] strong').evaluate(e=>e.scrollWidth>e.clientWidth+1),false);
 const range=await p.locator('[data-block-id="plan2"]').getAttribute('style');assert.match(range,/height: 72px/);
 const scroller=p.locator('.sp-scroll');assert.ok(await scroller.evaluate(e=>e.scrollWidth>e.clientWidth));await scroller.evaluate(e=>e.scrollLeft=e.scrollWidth);assert.ok(await scroller.evaluate(e=>e.scrollLeft>0));await scroller.evaluate(e=>e.scrollLeft=0);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);await p.screenshot({path:`outputs/planner-width/compare-${width}.png`,fullPage:true});
 compare=false;await open();assert.equal(await p.locator('[data-actual-id="exact"]').count(),0);const later=await size(p.locator('[data-actual-id="later"]'));assert.ok(later.width>later.column*.95,'actual work at another time uses full column');for(const id of ['plan0','plan1','plan2','plan3']){const s=await size(p.locator('[data-block-id="'+id+'"]'));assert.ok(s.width>s.column*.95);}
 assert.deepEqual(errors,[]);await p.screenshot({path:`outputs/planner-width/normal-${width}.png`,fullPage:true});console.log(`PASS ${width}px: exact plan/actual shown once with editable badge; unrelated times stay full width; true overlaps use readable columns/internal horizontal scroll; labels/time positions preserved; no overflow/errors`);await context.close();
}}finally{await browser.close();await new Promise(r=>server.close(r));}
