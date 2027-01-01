// Time growth in the public demo: day circle, deadlines, habits, weekly review and quarter. No credentials, no account writes.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '../outputs/browser-tools/node_modules/playwright-core/index.mjs';
const base=process.env.DESK_URL||'http://127.0.0.1:5174',dir='outputs/time-growth';await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'}),sizes=[[1440,780],[1280,585],[1000,700]];
try{
 const context=await browser.newContext({viewport:{width:1440,height:780},timezoneId:'Asia/Seoul',reducedMotion:'reduce'}),p=await context.newPage(),errors=[];let writes=0;
 p.setDefaultTimeout(6000);p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&/\/api\/(state|pet|sleep|plan)(\?|$)/.test(r.url()))writes++;});
 const shot=name=>p.screenshot({path:`${dir}/${name}.png`}),button=(name,exact=true)=>p.getByRole('button',{name,exact}),dialog=()=>p.locator('dialog[open]');
 const fit=async name=>{for(const [width,height] of sizes){await p.setViewportSize({width,height});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const m=await p.evaluate(()=>({page:document.documentElement.scrollHeight-innerHeight,side:document.documentElement.scrollWidth-innerWidth,cut:[...document.querySelectorAll('.desk-today .desk-column')].filter(e=>e.scrollHeight>e.clientHeight+1).map(e=>e.className)}));assert.deepEqual(m,{page:0,side:0,cut:[]},`${name} ${width}x${height}`);}await p.setViewportSize({width:1440,height:780});};
 // A Sunday evening in the middle of a quarter: the weekly review is due.
 await p.clock.install({time:new Date('2027-02-14T21:10:00+09:00')});await p.goto(base,{waitUntil:'domcontentloaded',timeout:30000});await button('먼저 체험해보기').click();await p.locator('.desk-today').waitFor();
 const nav=name=>p.getByRole('navigation',{name:'주 메뉴'}).getByRole('button',{name}).click();
 // Quarter goal with a milestone and a measured value.
 await nav(/성장/);await button('분기').click();await shot('quarter-empty');await button('첫 목표 정하기').click();
 await dialog().getByLabel('무엇을 키우고 싶나요').fill('영어로 발표하기');await dialog().getByLabel('일주일에 쓸 시간 (선택)').fill('3');
 await dialog().getByLabel('마일스톤 이름').fill('5분 발표 녹음');await dialog().getByLabel('날짜').fill('2027-02-18');await dialog().getByRole('button',{name:'추가'}).click();
 await dialog().getByLabel('마일스톤 이름').fill('모의 발표');await dialog().getByLabel('날짜').fill('2027-03-20');
 await dialog().getByLabel(/잴 수 있는 것도/).check();await dialog().getByLabel('무엇을 재나요').fill('모의 점수');await dialog().getByLabel('단위').fill('점');await dialog().getByLabel('지금',{exact:true}).fill('60');await dialog().getByLabel('목표',{exact:true}).fill('90');await shot('goal-dialog');
 await dialog().getByRole('button',{name:'저장',exact:true}).click();await button('수치 적기').click();await dialog().getByLabel('값 (점)').fill('72');await dialog().getByRole('button',{name:'저장',exact:true}).click();await p.getByText('72 / 90점').waitFor();
 // Deadline, back-planned and placed.
 await nav(/오늘|실천/);await p.locator('.tg-due').click();await button('마감 있는 일 추가').click();await dialog().getByLabel('무엇을 끝내야 하나요').fill('발표 자료');await dialog().getByLabel('마감 날짜').fill('2027-02-19');await dialog().getByLabel('걸릴 것 같은 시간').fill('4');await dialog().getByLabel('분기 목표 (선택)').selectOption({label:'영어로 발표하기'});
 await dialog().getByRole('button',{name:'저장하고 나눠 보기'}).click();await dialog().getByText('이렇게 나눠 담을게요').waitFor();await shot('backplan');await dialog().getByRole('button',{name:'계획에 넣기'}).click();await dialog().waitFor({state:'detached'});
 await p.locator('.tg-due').click();await p.locator('.desk-side').getByText('계획에 나눠 담았어요').waitFor();await fit('deadline panel');await shot('deadlines');
 // Placing can be taken back in one step.
 await p.locator('.desk-side').getByRole('button',{name:/발표 자료/}).click();await dialog().getByRole('button',{name:'담은 시간 모두 빼기'}).click();await dialog().getByRole('button',{name:'계획에 넣기'}).click();await dialog().waitFor({state:'detached'});
 // Habit after waking up, from a routine that serves the goal.
 await button('습관 잇기').click();await dialog().getByLabel(/일어난 뒤/).check();await dialog().getByLabel('분기 목표 (선택)').selectOption({label:'영어로 발표하기'});await dialog().locator('.tg-ideas button').first().click();await shot('habit-dialog');await dialog().getByRole('button',{name:'이어 붙이기'}).click();
 const habit=p.locator('.tg-stack');await habit.getByText(/지금 이어서/).waitFor();await habit.getByRole('checkbox').check();await habit.getByRole('button',{name:'시간 적기'}).click();await dialog().waitFor();await shot('habit-time');await dialog().getByRole('button',{name:/기록|저장|반영/}).last().click();await dialog().waitFor({state:'detached'});await fit('habit');
 // Day circle on Monday, where sessions were placed, and today.
 await button('하루 원').click();await p.locator('.day-circle svg').waitFor();await fit('day circle');await shot('circle-today');await button('다음 주').click();await button('2월 15일 월요일').click();await p.locator('.dc-plan').first().waitFor();await shot('circle-plan');await p.locator('.dc-plan').first().click();await p.locator('.desk-side').getByRole('heading',{name:'발표 자료'}).waitFor();await button('오늘로').click();
 for(let i=1;i<=8;i++){await p.getByLabel('할 일 제목').fill(`할 일 ${i}`);await p.getByLabel('할 일 제목').press('Enter');await button(`할 일 ${i}`).waitFor();}await fit('crowded');
 // Weekly review, closed once and not asked again.
 await p.locator('.tg-review-card').click();await shot('review-1');for(let i=0;i<4;i++)await dialog().getByRole('button',{name:'다음',exact:true}).click();await dialog().getByLabel(/챙기고 싶은 것/).fill('발표 연습');await shot('review-5');await dialog().getByRole('button',{name:'한 주 마무리'}).click();await dialog().waitFor({state:'detached'});assert.equal(await p.locator('.tg-review-card').count(),0);
 await nav(/성장/);await button('분기').click();await p.locator('.qv-goal').waitFor();await fit('quarter');await shot('quarter');
 // Phone.
 await p.setViewportSize({width:390,height:844});const over=async name=>assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),name);await over('phone quarter');await shot('phone-quarter');
 await p.getByRole('navigation',{name:'모바일 주요 메뉴'}).getByRole('button',{name:'실천 체크'}).click();await p.locator('.tg-day>summary').click();await p.locator('.day-circle').waitFor();await over('phone today');await p.screenshot({path:`${dir}/phone-today.png`,fullPage:true});
 await p.locator('.tg-home').getByRole('button',{name:/발표 자료/}).click();await over('phone backplan');await shot('phone-backplan');
 assert.equal(writes,0);assert.deepEqual(errors,[]);console.log('PASS goal, milestone, measure, deadline back-planning and undo, habit, day circle, weekly review, quarter; PC and phone; no account writes or errors');
}catch(e){for(const c of browser.contexts())for(const p of c.pages())await p.screenshot({path:`${dir}/failed.png`}).catch(()=>{});throw e;}finally{await browser.close();}
