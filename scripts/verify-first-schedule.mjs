import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '../outputs/browser-tools/node_modules/playwright-core/index.mjs';
const base=process.env.FIRST_SCHEDULE_URL||'http://127.0.0.1:5174',tag=base.includes('127.0.0.1')?'local':'live';
await mkdir('outputs/first-schedule',{recursive:true});const browser=await chromium.launch({headless:true,channel:'chrome'});
try{for(const width of [1440,390]){
 const context=await browser.newContext({viewport:{width,height:width===390?844:1000},timezoneId:'Asia/Seoul',reducedMotion:'reduce'}),p=await context.newPage(),errors=[];let writes=0,stage='entry';
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&/\/api\/(pet|sleep|state|plan)(\?|$)/.test(r.url()))writes++;});
 const nav=async name=>{if(width===390)await p.getByRole('button',{name:'메뉴 열기',exact:true}).click();await p.getByRole('navigation',{name:'주 메뉴',exact:true}).getByRole('button',{name,exact:true}).click();};
 const guide=()=>p.getByRole('region',{name:'첫 일정 사용 안내'}),form=()=>p.locator('#first-schedule-form');
 try{
 await p.clock.install({time:new Date('2026-12-06T12:00:00+09:00')});await p.goto(base,{waitUntil:'networkidle',timeout:90000});await p.getByRole('button',{name:'먼저 체험해보기',exact:true}).click();
 await p.getByRole('button',{name:'일정 등록하기',exact:true}).click();await guide().waitFor();
 assert.equal(await p.getByRole('dialog').count(),0,'no blocking overview tour');
 await p.screenshot({path:`outputs/first-schedule/${tag}-${width}-welcome.png`,fullPage:true});
 stage='defer and resume';await guide().getByRole('button',{name:'나중에 할게요',exact:true}).click();await guide().waitFor({state:'hidden'});await nav('내 정보');await nav('계획 세우기');
 await p.getByRole('button',{name:'첫 일정 안내 다시 보기',exact:true}).click();await guide().getByRole('button',{name:'첫 일정 등록하기',exact:true}).click();
 stage='draft survives close and navigation';assert.equal(await form().getByLabel('일정 이름',{exact:true}).inputValue(),'');assert.equal(await form().getByLabel('시작 시간',{exact:true}).inputValue(),'');
 await form().getByLabel('일정 이름',{exact:true}).fill('첫 수업');await form().getByLabel('시작 시간',{exact:true}).fill('09:00');await form().getByLabel('종료 시간',{exact:true}).fill('10:00');
 await p.getByRole('button',{name:'닫고 나중에 작성',exact:true}).click();await nav('내 정보');await nav('계획 세우기');await p.getByRole('button',{name:'첫 일정 이어서 작성',exact:true}).click();
 assert.equal(await form().getByLabel('일정 이름',{exact:true}).inputValue(),'첫 수업');assert.equal(await form().getByLabel('시작 시간',{exact:true}).inputValue(),'09:00');
 assert.equal(await form().getByLabel('매주 반복하기',{exact:false}).isChecked(),false);
 await p.screenshot({path:`outputs/first-schedule/${tag}-${width}-form.png`,fullPage:true});
 stage='save actual plan only';await p.locator('button[form="first-schedule-form"]').click();await form().waitFor({state:'hidden'});await guide().getByText('첫 일정이 등록됐어요!',{exact:true}).waitFor();
 const block=p.locator('.sp-event').filter({hasText:'첫 수업'});await block.waitFor();assert.equal(await block.getAttribute('data-execution'),'planned');assert.equal(await p.locator('.sp-event.is-first-created').count(),1);
 const rect=await block.boundingBox();assert.ok(rect.y>=60&&rect.y+rect.height<=((width===390?844:1000)-65),'new block is visible above the fixed navigation');
 await p.screenshot({path:`outputs/first-schedule/${tag}-${width}-saved.png`,fullPage:true});
 stage='actual execution and optional companion';await block.getByRole('button',{name:/일정 완료/}).click();await p.getByRole('button',{name:'예정대로 했어요 · 반영',exact:true}).click();await p.getByRole('dialog').waitFor({state:'hidden'});
 await guide().getByText('실제 실천까지 기록했어요!',{exact:true}).waitFor();await guide().getByRole('button',{name:'안내 완료',exact:true}).click();await guide().waitFor({state:'hidden'});
 await nav('내 정보');await nav('계획 세우기');assert.equal(await guide().count(),0,'guide stays completed after navigating');
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);assert.equal(writes,0);assert.deepEqual(errors,[]);
 console.log(`PASS ${tag} ${width}px: first guide → defer/resume → draft across navigation → plan save/highlight → actual time → optional dog; no account writes`);
 }catch(e){console.error('FAIL at '+stage+': '+e.message);await p.screenshot({path:`outputs/first-schedule/${tag}-${width}-failure.png`,fullPage:true,timeout:5000}).catch(()=>{});throw Error(stage+': '+e.message);}finally{await context.close();}
}}finally{await browser.close();}
