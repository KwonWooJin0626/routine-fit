// Touch targets, sliding choices, drawn ticks and undo beside removal notices, in the public demo. No account writes.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '../outputs/browser-tools/node_modules/playwright-core/index.mjs';
const base=process.env.DESK_URL||'http://127.0.0.1:5174',dir='outputs/touch-motion';await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
// Height that really answers a touch through the middle of each control, including the area drawn around it.
const shortTargets=()=>{const short=[];let count=0;
 for(const e of document.querySelectorAll('.app-main :is(button,a[href],summary,select,input:not([type=hidden]))')){
  const r=e.getBoundingClientRect();if(r.width<2||r.height<2||r.left>=innerWidth||r.right<=0||getComputedStyle(e).visibility==='hidden'||e.closest('details:not([open])>:not(summary)')||e.closest('.month-grid'))continue; // The whole day cell answers, not only the number and titles inside it.
  e.scrollIntoView({block:'center',behavior:'instant'});const q=e.getBoundingClientRect(),x=q.left+q.width/2,y=q.top+q.height/2,name=(e.innerText||e.ariaLabel||e.type).trim().slice(0,20);
  const own=at=>{const hit=document.elementFromPoint(x,at);return !!hit&&(e.contains(hit)||!!hit.closest('label')?.contains(e));};
  count++;let up=0,down=0;if(!own(y)){short.push(`${name} is covered`);continue;}while(up<40&&own(y-up-1))up++;while(down<40&&own(y+down+1))down++;
  if(up+down+1<44)short.push(`${name} ${up+down+1}px`);}
 scrollTo(0,0);return {count,short,side:document.documentElement.scrollWidth-innerWidth};};
async function run(width,height,phone){
 const context=await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,timezoneId:'Asia/Seoul'}),p=await context.newPage(),errors=[];let writes=0;p.setDefaultTimeout(6000);
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&/\/api\/(state|pet|sleep|plan)(\?|$)/.test(r.url()))writes++;});
 await p.goto(base,{waitUntil:'domcontentloaded',timeout:30000});await p.getByRole('button',{name:'먼저 체험해보기'}).first().click();
 const nav=p.getByRole('navigation',{name:phone?'모바일 주요 메뉴':'주 메뉴'}).getByRole('button'),notice=p.locator('.toast'),undo=notice.getByRole('button',{name:'되돌리기'});
 const check=title=>p.getByRole('checkbox',{name:phone?`${title} To-do 완료`:`${title} 완료`}),field=p.getByLabel(phone?'To-do 제목':'할 일 제목');
 for(const title of ['끝낼 일','지울 일']){await field.fill(title);await field.press('Enter');await check(title).waitFor();}
 // The tick is visible before a finished row leaves the phone list.
 await check('끝낼 일').click();assert.ok(await check('끝낼 일').isChecked());if(phone)await check('끝낼 일').waitFor({state:'detached'});
 // A to-do removed from Today comes back, even from another screen.
 if(phone)await p.getByRole('button',{name:'지울 일 수정'}).click();else{await p.getByRole('button',{name:'지울 일',exact:true}).click();await p.locator('.desk-side').getByRole('button',{name:/수정|고치/}).first().click();}
 await p.locator('dialog[open]').last().getByRole('button',{name:/삭제/}).first().click();await p.locator('.todo-delete-confirm').getByRole('button',{name:/삭제/}).last().click();
 await undo.waitFor();assert.equal(await check('지울 일').count(),0);await p.screenshot({path:`${dir}/undo-${width}.png`});
 await nav.nth(5).click();await undo.click();await notice.getByText('되돌렸어요').waitFor();assert.equal(await undo.count(),0);await nav.nth(0).click();await check('지울 일').waitFor();
 // The chosen pill slides from the previous choice.
 await nav.nth(3).click();await p.getByRole('button',{name:'하루',exact:true}).first().click();
 assert.equal(await p.evaluate(()=>document.getAnimations().filter(a=>a.effect.pseudoElement==='::before'&&a.effect.target.matches('.lc-toggle>button')).length),1);
 // A schedule removed in the planner comes back.
 await nav.nth(1).click();await p.getByRole('button',{name:'첫 일정 등록하기'}).click();await p.getByRole('textbox').first().fill('영어 수업');await p.locator('input[type=time]').nth(0).fill('14:00');await p.locator('input[type=time]').nth(1).fill('15:00');
 await p.getByRole('button',{name:/등록|저장/}).last().click();const event=p.locator('.sp-event-open');await event.first().click();await p.getByRole('button',{name:/제거|삭제/}).first().click();await undo.waitFor();assert.equal(await event.count(),0);await undo.click();await event.first().waitFor();
 if(phone)for(let i=0;i<6;i++){await nav.nth(i).click();await p.waitForTimeout(300);const m=await p.evaluate(shortTargets);assert.ok(m.count>8);assert.deepEqual(m.short,[],`screen ${i} at ${width}px`);assert.ok(m.side<=0);await p.screenshot({path:`${dir}/phone-${width}-${i}.png`});}
 assert.equal(writes,0);assert.deepEqual(errors,[]);await context.close();
}
try{await Promise.all([run(1440,780,false),run(390,844,true),run(320,640,true)]);console.log('PASS phone touch targets, tick, sliding choice, undo for to-dos and schedules; PC and two phone sizes; no account writes or errors');}finally{await browser.close();}
