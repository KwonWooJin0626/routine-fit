// Existing-account fixture with a dense week. All API responses are synthetic.
import {build} from 'esbuild';
import {createServer} from 'node:http';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,sep,dirname} from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from '../outputs/browser-tools/node_modules/playwright-core/index.mjs';
const baseline=process.argv.includes('--baseline');await mkdir('outputs/planner-toolbar',{recursive:true});
await build({stdin:{contents:'import React from "react";import{createRoot}from"react-dom/client";import RoutineFit from"./components/routine-fit";createRoot(document.getElementById("root")).render(<RoutineFit user={{name:"검증 사용자",email:"qa@example.test"}}/>);',resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',jsx:'automatic',outfile:'outputs/planner-toolbar/ui.js',define:{'process.env.NODE_ENV':'"production"'}});
await build({stdin:{contents:'export {stateSchema,defaultAnswers,defaultSchedule} from "./lib/model";export {emptySupplementJournal} from "./lib/supplement-journal";export {emptyRecommendationMemory} from "./lib/recommendation-model";',resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',outfile:'outputs/planner-toolbar/model.mjs'});
const {defaultAnswers,defaultSchedule,emptySupplementJournal,emptyRecommendationMemory}=await import('../outputs/planner-toolbar/model.mjs');
async function readStyle(path){let css=await readFile(path,'utf8');for(const match of [...css.matchAll(/@import\s+["'](\.[^"']+\.css)["'];/g)])css=css.replace(match[0],await readStyle(resolve(dirname(path),match[1])));return css;}
const layout=await readFile('app/layout.tsx','utf8'),css=(await Promise.all([...layout.matchAll(/import "\.\/(.+\.css)"/g)].map(m=>readStyle('app/'+m[1])))).join('\n');
const server=createServer(async(req,res)=>{try{let path;if(req.url==='/ui.js')path='outputs/planner-toolbar/ui.js';else if(req.url.startsWith('/pet/')){path=resolve('public','.'+req.url);assert.ok(path.startsWith(resolve('public')+sep));}if(path){res.setHeader('content-type',path.endsWith('.js')?'application/javascript':'image/webp');res.end(await readFile(path));return;}res.setHeader('content-type','text/html;charset=utf-8');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><div id="root"></div><script src="/ui.js"></script>');}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(5189,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'chrome'}),results=[];
try{for(const [width,height] of [[1590,900],[1360,768],[390,844]]){
 const context=await browser.newContext({viewport:{width,height},timezoneId:'Asia/Seoul',reducedMotion:'reduce'}),p=await context.newPage(),errors=[];let writes=0;
 const blocks=Array.from({length:4},(_,i)=>({id:'block'+i,title:['생화학 수업','점심','과제','헬스'][i],category:['study','meal','task','exercise'][i],kind:'fixed',date:'2026-12-01',until:'2027-01-01',weekdays:[0,1,2,3,4,5,6],excludedDates:[],start:['09:00','12:00','13:00','16:00'][i],end:['12:00','13:00','16:00','18:00'][i],mental:3,physical:2,mentalSource:'unknown',physicalSource:'unknown',shade:1,location:'',task:''}));
 const app={version:1,consentVersion:'2026-10-growth-v1',consentAt:'2026-12-01T00:00:00Z',answers:{...defaultAnswers,name:'검증 사용자'},schedule:defaultSchedule,days:[],inbody:[],planner:{setupComplete:true,blocks,templates:[]}},original=JSON.stringify(app);
 p.on('pageerror',e=>errors.push(e.message));await p.route('**/api/**',async route=>{const r=route.request(),path=new URL(r.url()).pathname;if(r.method()!=='GET')writes++;const data=path==='/api/state'?{state:app,revision:1}:path==='/api/pet'?{document:null,view:null,revision:0,appRevision:1}:path==='/api/sleep'?{profile:null,records:[],mailConfigured:false,schedulerConfigured:false}:path==='/api/supplements'?{journal:emptySupplementJournal(),revision:0}:path==='/api/recommendations'?{memory:emptyRecommendationMemory()}:{};await route.fulfill({contentType:'application/json',body:JSON.stringify(data)});});
 await p.clock.install({time:new Date('2026-12-06T12:00:00+09:00')});await p.addInitScript(()=>localStorage.setItem('routine-fit-plan-view','week'));
 await p.goto('http://127.0.0.1:5189/',{waitUntil:'networkidle'});if(width===390)await p.getByRole('button',{name:'메뉴 열기',exact:true}).click();await p.getByRole('navigation',{name:'주 메뉴',exact:true}).getByRole('button',{name:'계획 세우기',exact:true}).click();
 await p.getByRole('group',{name:'시간대 표시 방식',exact:true}).getByRole('button',{name:'전체 시간 · 계획 편집',exact:true}).click();await p.locator('.sp-scroll:not(.compact)').waitFor();
 // Allow the layout's ResizeObserver/RAF to settle without wall-clock sleeps.
 await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const metric=await p.evaluate(()=>{const scroll=document.querySelector('.sp-scroll').getBoundingClientRect(),calendar=document.querySelector('.sp-calendar').getBoundingClientRect(),header=document.querySelector('.sp-toolbar').getBoundingClientRect(),nav=document.querySelector('.space-bottom-nav')?.getBoundingClientRect();return {top:scroll.top,height:scroll.height,visible:Math.max(0,Math.min(scroll.bottom,nav?.height?nav.top:innerHeight)-Math.max(scroll.top,0)),header:header.height,calendarTop:calendar.top,pageOverflow:document.documentElement.scrollWidth>innerWidth+1};});
 results.push({width,height,...metric});await p.screenshot({path:`outputs/planner-toolbar/${baseline?'before':'after'}-${width}.png`,fullPage:true});
 if(!baseline){
  assert.equal(await p.locator('.sp-topbar').getByRole('group',{name:'계획과 실천 기록',exact:true}).count(),0);assert.equal(await p.locator('.sp-topbar').getByRole('group',{name:'시간대 표시 방식',exact:true}).count(),1);
  assert.equal(metric.pageOverflow,false);assert.ok(metric.visible>=180,'usable timetable height');
  assert.equal(await p.getByRole('button',{name:'선택 날짜 일정',exact:true}).count(),0);assert.equal(await p.locator('.sp-workspace-dock').count(),0);assert.equal(await p.locator('.sp-toolbar').getByText('시간표 도움말',{exact:true}).count(),1);
  const tools=p.locator('.sp-topbar');assert.equal(await tools.getByRole('button',{name:'꺼내쓰는 블록 · To-do',exact:true}).count(),1);if(width===1590){const a=await tools.getByRole('group',{name:'계획표 보기',exact:true}).boundingBox(),b=await tools.getByRole('group',{name:'시간대 표시 방식',exact:true}).boundingBox();assert.ok(Math.abs(a.y-b.y)<12,'view and mode controls share top row');}
  const previous=JSON.parse(await readFile('outputs/planner-toolbar/baseline.json','utf8').catch(()=>'[]')).find(m=>m.width===width);if(previous)assert.ok(metric.visible>=previous.visible-1,`more visible timetable at ${width}px: ${previous.visible} → ${metric.visible}`);
  await p.getByRole('button',{name:'빈 시간 숨기기 · 정리 보기',exact:true}).click();await p.locator('.sp-scroll.compact').waitFor();
  assert.equal(await p.getByRole('button',{name:'✓ 실천 기록',exact:true}).count(),0);assert.equal(await p.getByRole('button',{name:'계획하기',exact:true}).count(),0);await p.getByRole('button',{name:'전체 시간 · 계획 편집',exact:true}).click();await p.locator('.sp-scroll:not(.compact)').waitFor();
  await p.getByRole('switch',{name:'평일만 보기',exact:true}).click();assert.equal(await p.locator('.sp-grid-head button').count(),5);await p.getByRole('switch',{name:'평일만 보기',exact:true}).click();assert.equal(await p.locator('.sp-grid-head button').count(),7);
  await p.locator('summary[aria-label="시간표 도움말"]').click();assert.ok(await p.locator('#sp-time-view-help').isVisible());await p.locator('summary[aria-label="시간표 도움말"]').click();
  await p.getByRole('button',{name:'방금 한 To-do 기록',exact:true}).click();await p.getByRole('dialog').waitFor();await p.getByRole('dialog').getByRole('button',{name:'닫기',exact:true}).first().click();
  await tools.getByRole('button',{name:'꺼내쓰는 블록 · To-do',exact:true}).click();await p.getByRole('complementary',{name:'To-do와 블록 보관함',exact:true}).waitFor();await p.getByRole('button',{name:'보관함 닫기',exact:true}).click();
  await p.getByRole('button',{name:'월간',exact:true}).click();await p.locator('.month-planner').waitFor();assert.equal(await tools.getByRole('group',{name:'시간대 표시 방식',exact:true}).count(),0);await p.getByRole('button',{name:'주간',exact:true}).click();
  assert.equal(writes,0);assert.equal(JSON.stringify(app),original);assert.deepEqual(errors,[]);
 }
 console.log(`${baseline?'BASELINE':'PASS'} ${width}×${height}: ${Math.round(metric.visible)}px visible timetable; controls and data ${baseline?'captured':'preserved'}`);await context.close();
}}finally{await browser.close();await new Promise(r=>server.close(r));}
await writeFile(`outputs/planner-toolbar/${baseline?'baseline':'after'}.json`,JSON.stringify(results,null,2));
