// Public demo only. No credentials and no writes to account APIs.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '../outputs/browser-tools/node_modules/playwright-core/index.mjs';
const base=process.env.TODO_URL||'http://127.0.0.1:5174',tag=base.includes('127.0.0.1')?'local':'live';
await mkdir('outputs/todo-sessions',{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{for(const width of [1440,390]){
 const context=await browser.newContext({viewport:{width,height:width===390?844:1000},timezoneId:'Asia/Seoul',reducedMotion:'reduce',...(width===390?{isMobile:true,hasTouch:true}:{})}),p=await context.newPage(),errors=[];let writes=0,stage='entry';
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&/\/api\/(state|pet|plan)(\?|$)/.test(r.url()))writes++;});
 const nav=async name=>{if(width===390)await p.getByRole('button',{name:'메뉴 열기',exact:true}).click();await p.getByRole('navigation',{name:'주 메뉴'}).getByRole('button',{name:new RegExp('^'+name)}).click();};
 const closeNotice=async()=>{const b=p.getByRole('button',{name:'실천 반영 안내 닫기',exact:true});if(await b.isVisible())await b.click();};
 const save=async()=>{await p.getByRole('dialog').getByRole('button',{name:'실천 기록 저장',exact:true}).click();await p.getByRole('dialog').waitFor({state:'hidden'});await closeNotice();};
 try{
 await p.clock.install({time:new Date('2026-12-05T16:00:00+09:00')});await p.goto(base,{waitUntil:'networkidle'});await p.getByRole('button',{name:'먼저 체험해보기',exact:true}).click();
 await p.getByRole('textbox',{name:'To-do 제목',exact:true}).fill('실천 과제');await p.getByRole('button',{name:'To-do 추가',exact:true}).click();
 await nav('계획 세우기');await p.getByRole('button',{name:'하루',exact:true}).click();
 stage='plan preserved';await p.getByRole('button',{name:'전체 시간 · 계획 편집',exact:true}).click();await p.getByRole('button',{name:'2026-12-05 09:00 블록 추가',exact:true}).click();
 const editor=p.getByRole(width===390?'dialog':'region',{name:'새 일정 블록',exact:true});await editor.getByLabel('블록 제목',{exact:true}).fill('원래 계획');await editor.getByRole('button',{name:'블록 저장',exact:true}).click();await editor.waitFor({state:'detached'});
 stage='drag actual';await p.getByRole('button',{name:'✓ 실천 기록',exact:true}).click();await p.getByLabel('기록할 To-do',{exact:true}).selectOption({label:'실천 과제'});
 const scroll=p.locator('.sp-scroll'),column=p.locator('.sp-day-column[data-date="2026-12-05"]');
 await scroll.evaluate(e=>{e.scrollTop=14*48-70;});await scroll.scrollIntoViewIfNeeded();await p.waitForTimeout(100);
 const box=await column.boundingBox(),x=box.x+box.width*.5,y=box.y+14*48;
 if(width===390){
  const cdp=await context.newCDPSession(p),touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:1}]});
  // Moving immediately must scroll instead of opening a record.
  const before=await scroll.evaluate(e=>e.scrollTop);await touch('touchStart',x,y);await touch('touchMove',x,y-65);await touch('touchEnd');await p.waitForTimeout(120);assert.equal(await p.getByRole('dialog').count(),0);assert.ok(await scroll.evaluate(e=>e.scrollTop)>=before);
  await scroll.evaluate(e=>{e.scrollTop=14*48-70;});await p.waitForTimeout(100);const b=await column.boundingBox(),sy=b.y+14*48;
  await touch('touchStart',x,sy);await p.waitForTimeout(480);await touch('touchMove',x,sy+24);await touch('touchEnd');
 }else{await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x,y+24,{steps:8});await p.mouse.up();}
 let d=p.getByRole('dialog');await d.waitFor();assert.equal(await d.getByLabel('시작 시각',{exact:true}).inputValue(),'14:00');assert.equal(await d.getByLabel('종료 시각',{exact:true}).inputValue(),'14:30');assert.match(await d.innerText(),/실제 30분/);await save();
 let actual=p.locator('.sp-actual-block');await actual.waitFor();assert.equal(await actual.count(),1);assert.match(await actual.first().getAttribute('aria-label'),/14:00–14:30/);assert.equal(await p.locator('.sp-event').count(),1);assert.match(await p.locator('.sp-event').innerText(),/원래 계획/);
 stage='repeated quick record';await p.getByRole('button',{name:'방금 한 To-do 기록',exact:true}).click();d=p.getByRole('dialog');await d.getByLabel('끝난 시각',{exact:true}).fill('15:00');await d.getByRole('button',{name:'10분',exact:true}).click();assert.match(await d.innerText(),/14:50–15:00/);await save();assert.equal(await actual.count(),2);
 stage='edit without duplicate';await actual.filter({has:p.locator('strong',{hasText:'실천 과제'})}).first().click();d=p.getByRole('dialog');await d.getByRole('button',{name:'종료 시각 5분 앞당기기',exact:true}).click();await d.getByRole('button',{name:'변경사항 저장',exact:true}).click();await d.waitFor({state:'hidden'});assert.equal(await actual.count(),2);
 stage='separate To-do/library + totals';await p.getByRole('button',{name:'꺼내쓰는 블록 · To-do',exact:true}).click();const aside=p.getByRole('complementary',{name:'To-do와 블록 보관함'});await aside.getByRole('button',{name:'To-do',exact:true}).click();assert.match(await aside.innerText(),/실제 35분 · 2회/);await aside.getByRole('button',{name:'블록 보관함',exact:true}).click();assert.equal(await aside.locator('.todo-list').count(),0);await aside.getByRole('button',{name:'To-do',exact:true}).click();assert.equal(await aside.locator('.todo-row').count(),1);
 await aside.getByRole('button',{name:'보관함 닫기',exact:true}).click();
 stage='new To-do during actual recording';await p.getByRole('button',{name:'방금 한 To-do 기록',exact:true}).click();d=p.getByRole('dialog');await d.getByLabel('To-do',{exact:true}).selectOption('new');await d.getByLabel('새 To-do 이름',{exact:true}).fill('독서 실천');await d.getByLabel('카테고리',{exact:true}).selectOption('growth');await d.getByRole('button',{name:'시작 시각',exact:true}).click();await d.getByLabel('시작 시각',{exact:true}).fill('12:00');await d.getByRole('button',{name:'1시간',exact:true}).click();await d.getByRole('checkbox',{name:'이 To-do를 모두 끝냈어요',exact:true}).check();await p.screenshot({path:`outputs/todo-sessions/${tag}-${width}-confirm.png`});await save();assert.equal(await actual.count(),3);
 stage='future/overlap validation retains input';await p.getByRole('button',{name:'방금 한 To-do 기록',exact:true}).click();d=p.getByRole('dialog');await d.getByLabel('끝난 시각',{exact:true}).fill('18:00');await d.getByRole('button',{name:'실천 기록 저장',exact:true}).click();await d.getByRole('alert').filter({hasText:'아직 지나지 않은'}).waitFor();await d.getByLabel('끝난 시각',{exact:true}).fill('15:00');await d.getByRole('button',{name:'10분',exact:true}).click();await d.getByRole('button',{name:'실천 기록 저장',exact:true}).click();await d.getByRole('alert').filter({hasText:'겹쳐요'}).waitFor();await d.getByRole('button',{name:'취소',exact:true}).click();assert.equal(await actual.count(),3);
 stage='cancel actual leaves goal';await actual.filter({hasText:'독서 실천'}).click();d=p.getByRole('dialog');await d.getByRole('button',{name:'실천 기록 삭제',exact:true}).click();await d.waitFor({state:'hidden'});assert.equal(await actual.count(),2);
 await p.getByRole('button',{name:'빈 시간 숨기기 · 정리 보기',exact:true}).click();assert.equal(await actual.count(),2);await p.locator('.sp-workspace').screenshot({path:`outputs/todo-sessions/${tag}-${width}-planner.png`});
 stage='week/month actual views';await p.getByRole('button',{name:'주간',exact:true}).click();assert.equal(await actual.count(),2);await p.getByRole('switch',{name:'평일만 보기',exact:true}).click();assert.equal(await actual.count(),0);await p.getByRole('switch',{name:'평일만 보기',exact:true}).click();assert.equal(await actual.count(),2);await p.getByRole('button',{name:'월간',exact:true}).click();await p.getByRole('button',{name:'선택한 날짜 일정',exact:true}).click();d=p.getByRole('dialog');assert.match(await d.innerText(),/실제 수행 기록 · 2회/);await d.getByRole('button',{name:'닫기',exact:true}).first().click();
 await nav('실천 체크');assert.match(await p.getByRole('region',{name:'To-do',exact:true}).innerText(),/실제 35분 · 2회/);await p.getByRole('checkbox',{name:'실천 과제 To-do 완료',exact:true}).click();const completed=p.getByRole('button',{name:/완료한 활동과 기록/});await completed.click();d=p.getByRole('dialog');assert.match(await d.innerText(),/독서 실천/);await d.getByRole('button',{name:'닫기',exact:true}).first().click();
 assert.equal(writes,0);assert.deepEqual(errors,[]);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
 console.log(`PASS ${tag} ${width}px: actual drag${width===390?' (native long press + ordinary scrolling)':''}, 10/30/60 presets, new/existing To-do, repeat sessions/totals, edit/cancel, independent goals, preserved plans, separate library, future/overlap errors, compact display; zero account writes/runtime errors/overflow`);
 }catch(e){console.error(`FAIL ${tag} ${width}px at ${stage}`);await p.screenshot({path:`outputs/todo-sessions/${tag}-${width}-failure.png`,fullPage:true});console.error((await p.locator('body').innerText()).slice(-2200));throw e;}finally{await context.close();}
}}finally{await browser.close();}
