// Synthetic signed-in account over intercepted HTTP only. Never contacts account APIs.
import {build} from 'esbuild';
import {createServer} from 'node:http';
import {mkdir,readFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from '../outputs/browser-tools/node_modules/playwright-core/index.mjs';
await mkdir('outputs/first-schedule',{recursive:true});
await build({stdin:{contents:'import React from "react";import{createRoot}from"react-dom/client";import RoutineFit from"./components/routine-fit";createRoot(document.getElementById("root")).render(<RoutineFit user={{name:"검증 사용자",email:"qa@example.test"}}/>);',resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',jsx:'automatic',outfile:'outputs/first-schedule/account.js',define:{'process.env.NODE_ENV':'"production"'}});
await build({stdin:{contents:'export {buildPlannedDay} from "./lib/planner";export {stateSchema,defaultAnswers,defaultSchedule} from "./lib/model";export {emptySupplementJournal} from "./lib/supplement-journal";export {emptyRecommendationMemory} from "./lib/recommendation-model";',resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',outfile:'outputs/first-schedule/server.mjs'});
const {buildPlannedDay,stateSchema,emptySupplementJournal,emptyRecommendationMemory}=await import('../outputs/first-schedule/server.mjs');
const layout=await readFile('app/layout.tsx','utf8'),css=(await Promise.all([...layout.matchAll(/import "\.\/(.+\.css)"/g)].map(m=>readFile('app/'+m[1],'utf8')))).join('\n');
const server=createServer(async(req,res)=>{try{let path;if(req.url==='/account.js')path='outputs/first-schedule/account.js';else if(req.url.startsWith('/pet/')){path=resolve('public','.'+req.url);assert.ok(path.startsWith(resolve('public')+sep));}if(path){res.setHeader('content-type',path.endsWith('.js')?'application/javascript':'image/webp');res.end(await readFile(path));return;}res.setHeader('content-type','text/html;charset=utf-8');res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><div id="root"></div><script src="/account.js"></script>');}catch{res.statusCode=404;res.end();}});
await new Promise(r=>server.listen(5188,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'chrome'});
try{for(const width of [1440,390]){
 let account=null,revision=0,failOnce=true,saves=0;const context=await browser.newContext({viewport:{width,height:950},timezoneId:'Asia/Seoul',reducedMotion:'reduce'}),p=await context.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/api/**',async route=>{const request=route.request(),path=new URL(request.url()).pathname;let body={},status=200;
  if(path==='/api/state'){
   if(request.method()==='PUT'){const input=request.postDataJSON();if(input.state.planner?.blocks.length&&failOnce){failOnce=false;status=503;body={error:'검증용 저장 실패. 입력을 유지했어요.'};}else{account=stateSchema.parse(input.state);revision++;saves++;body={revision};}}
   else body={state:account,revision};
  }else if(path==='/api/plan'){const i=request.postDataJSON();body={day:buildPlannedDay(i.answers,i.checkin,i.mode,i.schedule,i.history,i.inbody,undefined,i.refresh,i.planner,{memory:emptyRecommendationMemory()})};}
  else if(path==='/api/sleep')body={profile:null,records:[],mailConfigured:false,schedulerConfigured:false};
  else if(path==='/api/pet')body={document:null,view:null,revision:0,appRevision:revision};
  else if(path==='/api/supplements')body={journal:emptySupplementJournal(),revision:0};
  else if(path==='/api/recommendations')body={memory:emptyRecommendationMemory()};
  await route.fulfill({status,contentType:'application/json',body:JSON.stringify(body)});
 });
 await p.goto('http://127.0.0.1:5188/');await p.locator('.landing-header button').click();await p.getByRole('checkbox').check();await p.getByRole('button',{name:'닉네임 입력하기',exact:true}).click();await p.getByLabel('이름 또는 닉네임',{exact:true}).fill('처음 사용자');await p.getByRole('button',{name:'계획표로 시작',exact:true}).click();
 const guide=p.getByRole('region',{name:'첫 일정 사용 안내'});await guide.waitFor();assert.equal(await p.getByRole('dialog').count(),0);assert.equal(account.planner.gettingStarted.status,'active');
 await guide.getByRole('button',{name:'첫 일정 등록하기',exact:true}).click();const form=p.locator('#first-schedule-form');await form.getByLabel('일정 이름',{exact:true}).fill('반복 수업');await form.getByLabel('시작 시간',{exact:true}).fill('09:00');await form.getByLabel('종료 시간',{exact:true}).fill('10:00');
 await form.getByLabel('매주 반복하기',{exact:false}).check();await form.getByLabel('종료일 없이 반복',{exact:true}).uncheck();await form.getByLabel('반복 종료일',{exact:true}).fill('2027-01-06');
 await p.locator('button[form="first-schedule-form"]').click();await form.getByRole('alert').filter({hasText:'검증용 저장 실패'}).waitFor();assert.equal(await form.getByLabel('일정 이름',{exact:true}).inputValue(),'반복 수업');assert.equal(account.planner.blocks.length,0);assert.equal(account.planner.gettingStarted.status,'active');
 await p.locator('button[form="first-schedule-form"]').dblclick();await form.waitFor({state:'hidden'});assert.equal(saves,2,'profile and one plan saved, failed save and double-click add no duplicate');assert.equal(account.planner.blocks.length,1);assert.equal(account.planner.blocks[0].kind,'fixed');assert.equal(account.planner.blocks[0].until,'2027-01-06');assert.equal(account.planner.gettingStarted.status,'registered');assert.equal(account.activityJournal,undefined);
 await guide.getByRole('button',{name:'안내 완료',exact:true}).click();assert.equal(account.planner.gettingStarted.dismissed,true);account={...account,planner:{...account.planner,blocks:[]}};
 await p.reload({waitUntil:'networkidle'});if(width===390)await p.getByRole('button',{name:'메뉴 열기',exact:true}).click();await p.getByRole('navigation',{name:'주 메뉴',exact:true}).getByRole('button',{name:'계획 세우기',exact:true}).click();assert.equal(await guide.count(),0,'reload and empty calendar never restart a completed tour');
 assert.deepEqual(errors,[]);console.log(`PASS ${width}px synthetic signed-in account: consent/nickname → first plan; repeat period; failed save retains draft; retry/double-click saves once; completion survives reload/deletion`);await context.close();
}}finally{await browser.close();await new Promise(r=>server.close(r));}
