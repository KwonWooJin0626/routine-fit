// Public demo only; no production account writes.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '../outputs/browser-tools/node_modules/playwright-core/index.mjs';
const base=process.env.TOOLBAR_TEST_URL||'https://routine-fit-seven.vercel.app';await mkdir('outputs/planner-toolbar',{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{for(const width of [1590,390]){
 const p=await browser.newPage({viewport:{width,height:width===390?844:900},timezoneId:'Asia/Seoul',reducedMotion:'reduce'}),errors=[];let writes=0;
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&/\/api\/(pet|sleep|state|plan)(\?|$)/.test(r.url()))writes++;});
 await p.clock.install({time:new Date('2026-12-06T12:00:00+09:00')});await p.goto(base,{waitUntil:'networkidle'});await p.getByRole('button',{name:'먼저 체험해보기',exact:true}).click();await p.getByRole('button',{name:'일정 등록하기',exact:true}).click();
 await p.getByRole('button',{name:'첫 일정 등록하기',exact:true}).click();const form=p.locator('#first-schedule-form');await form.getByLabel('일정 이름',{exact:true}).fill('시간표 표시 검증');await form.getByLabel('시작 시간',{exact:true}).fill('09:00');await form.getByLabel('종료 시간',{exact:true}).fill('18:00');await form.getByLabel('매주 반복하기',{exact:false}).check();for(const day of ['월','화','수','목','금','토','일'])await form.getByLabel(day,{exact:true}).check();await p.locator('button[form="first-schedule-form"]').click();await form.waitFor({state:'hidden'});await p.getByRole('button',{name:'안내 완료',exact:true}).click();await p.getByRole('button',{name:'주간',exact:true}).click();
 const header=p.locator('.sp-topbar');assert.equal(await header.getByRole('group',{name:'계획과 실천 기록',exact:true}).count(),0);assert.equal(await header.getByRole('group',{name:'시간대 표시 방식',exact:true}).count(),1);
 await p.getByRole('button',{name:'전체 시간 · 계획 편집',exact:true}).click();await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const metric=await p.locator('.sp-scroll').evaluate(node=>({height:node.getBoundingClientRect().height,header:node.closest('.sp-calendar').querySelector('.sp-toolbar').getBoundingClientRect().height}));assert.ok(metric.height>=180);
 await p.screenshot({path:`outputs/planner-toolbar/live-${width}.png`,fullPage:true});
 await p.getByRole('button',{name:'빈 시간 숨기기 · 정리 보기',exact:true}).click();await p.locator('.sp-scroll.compact').waitFor();assert.equal(await p.getByRole('button',{name:'✓ 실천 기록',exact:true}).count(),0);assert.equal(await p.getByRole('button',{name:'계획하기',exact:true}).count(),0);await p.getByRole('button',{name:'전체 시간 · 계획 편집',exact:true}).click();await p.locator('.sp-scroll:not(.compact)').waitFor();
 await p.getByRole('switch',{name:'평일만 보기',exact:true}).click();assert.equal(await p.locator('.sp-grid-head button').count(),5);await p.getByRole('switch',{name:'평일만 보기',exact:true}).click();assert.equal(await p.locator('.sp-grid-head button').count(),7);
 await p.getByRole('button',{name:'방금 한 To-do 기록',exact:true}).click();await p.getByRole('dialog').waitFor();await p.getByRole('dialog').getByRole('button',{name:'닫기',exact:true}).first().click();
 assert.equal(await p.getByRole('button',{name:'선택 날짜 일정',exact:true}).count(),0);assert.equal(await p.locator('.sp-workspace-dock').count(),0);await p.locator('.sp-topbar').getByRole('button',{name:'꺼내쓰는 블록 · To-do',exact:true}).click();await p.getByRole('button',{name:'보관함 닫기',exact:true}).click();assert.equal(await p.locator('.sp-event[data-execution="confirmed"]').count(),0);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.equal(writes,0);assert.deepEqual(errors,[]);
 console.log(`PASS ${base} ${width}px: planning-only timetable; record-mode toggle absent; actions in top right, ${Math.round(metric.height)}px timetable, all toggles/quick To-do available; no account writes`);await p.close();
}}finally{await browser.close();}
