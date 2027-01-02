// Midnight rollover, browser Back between menus, and deadlines that do not fit, in the public demo. No account writes.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '../outputs/browser-tools/node_modules/playwright-core/index.mjs';
const base=process.env.DESK_URL||'http://127.0.0.1:5174',dir='outputs/day-back-deadline';await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
async function run(width,height,phone){
 const context=await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,timezoneId:'Asia/Seoul',reducedMotion:'reduce'}),p=await context.newPage(),errors=[];let writes=0,loads=0;p.setDefaultTimeout(6000);
 p.on('pageerror',e=>errors.push(e.message));p.on('load',()=>loads++);p.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&/\/api\/(state|pet|sleep|plan)(\?|$)/.test(r.url()))writes++;});
 await p.clock.install({time:new Date('2027-03-02T22:30:00+09:00')});await p.goto(base,{waitUntil:'load',timeout:30000});await p.getByRole('button',{name:'먼저 체험해보기'}).first().click();
 const nav=name=>p.getByRole('navigation',{name:phone?'모바일 주요 메뉴':'주 메뉴'}).getByRole('button',{name}),shot=name=>p.screenshot({path:`${dir}/${name}-${width}.png`}),dialog=()=>p.locator('dialog[open]');
 const current=()=>p.locator('main.content').getAttribute('data-space'),at=async view=>{await p.waitForFunction(v=>document.querySelector('main.content')?.dataset.space===v,view);};
 const morning=async at=>{await p.clock.setFixedTime(new Date(at));await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));};
 const shown=()=>phone?p.locator('#check-date').inputValue():p.locator('.desk-head h1').innerText(),day=(m,d,w)=>phone?`2027-0${m}-0${d}`:`${m}월 ${d}일 ${w}요일`;
 const expectDay=async text=>{for(let i=0;i<40&&await shown()!==text;i++)await p.waitForTimeout(50);assert.equal(await shown(),text);};
 // Back walks through the menus without leaving or reloading the page.
 await nav(/계획/).click();await at('planner');await nav(/성장/).click();await at('analysis');await nav(/강아지/).click();await at('dog');assert.match(p.url(),/\?view=dog$/);
 await p.goBack();await at('analysis');await p.goBack();await at('planner');await p.goForward();await at('analysis');await p.goBack();await p.goBack();await at('today');assert.ok(!p.url().includes('view='));assert.equal(loads,1);
 // With a dialog open, Back closes only the dialog.
 await nav(/계획/).click();await at('planner');await nav(/실천|오늘/).click();await at('today');
 await p.locator(phone?'.tg-home':'.desk-today').getByRole('button',{name:phone?'추가':/마감 있는 일/,exact:phone}).first().click();
 if(!phone)await p.getByRole('button',{name:'마감 있는 일 추가'}).click({timeout:1500}).catch(()=>{});
 await dialog().waitFor();await p.goBack();await dialog().waitFor({state:'detached'});assert.equal(await current(),'today');await p.goBack();await at('planner');await p.goBack();await at('today');
 // Work longer than twelve hours is saved, and what does not fit is said on the first screen.
 const open=async()=>{if(phone)await p.locator('.tg-home').getByRole('button',{name:'추가',exact:true}).first().click();else{await p.getByRole('button',{name:/마감 있는 일/}).first().click();await p.getByRole('button',{name:'마감 있는 일 추가'}).click({timeout:1500}).catch(()=>{});}await dialog().waitFor();};
 await open();await dialog().getByLabel('무엇을 끝내야 하나요').fill('기출 3회독');await dialog().getByLabel('마감 날짜').fill('2027-03-06');await dialog().getByLabel('걸릴 것 같은 시간').fill('40');await dialog().getByRole('button',{name:'저장하고 나눠 보기'}).click();
 await dialog().getByText('이렇게 나눠 담을게요').waitFor();await shot('backplan');await dialog().getByRole('button',{name:'계획에 넣기'}).click();await dialog().waitFor({state:'detached'});
 if(!phone)await p.locator('.tg-due').getByText('42시간 부족').waitFor();
 if(!phone&&!await p.getByText(/담음, .* 부족/).count())await p.getByRole('button',{name:/마감 있는 일|기출/}).first().click();
 const note=p.getByText(/시간.* 담음, .*시간.* 부족/).first();await note.scrollIntoViewIfNeeded();console.log(width,await note.innerText(),'|',(await p.locator('.toast').innerText().catch(()=>'')).replace(/\n/g,' '));await shot('short');
 // The next morning is today; a day chosen on purpose stays.
 await expectDay(day(3,2,'화'));await morning('2027-03-03T07:30:00+09:00');await expectDay(day(3,3,'수'));await shot('morning');
 if(phone)await p.locator('#check-date').fill('2027-03-01');else await p.getByRole('button',{name:'3월 1일 월요일'}).click();await expectDay(day(3,1,'월'));
 await morning('2027-03-04T07:30:00+09:00');await p.waitForTimeout(400);await expectDay(day(3,1,'월'));
 // An open day plan follows as well.
 await nav(/계획/).click();await p.getByRole('button',{name:'하루',exact:true}).click();await p.getByRole('button',{name:'오늘',exact:true}).first().click();await p.getByText('3월 4일 목요일').first().waitFor();
 await morning('2027-03-05T07:30:00+09:00');await p.getByText('3월 5일 금요일').first().waitFor();await nav(/영양/).click();await at('supplements');const dose=p.locator('main input[type=date]').first();assert.equal(await dose.inputValue(),'2027-03-05');await morning('2027-03-06T07:30:00+09:00');await p.waitForTimeout(400);assert.equal(await dose.inputValue(),'2027-03-06');
 assert.equal(writes,0);assert.deepEqual(errors,[]);await context.close();
}
try{await Promise.all([run(390,844,true),run(1440,780,false)]);console.log('PASS midnight rollover, Back between menus and over a dialog, deadlines over 12 hours and their missing time; no account writes or errors');}
catch(e){let i=0;for(const c of browser.contexts())for(const p of c.pages())await p.screenshot({path:`${dir}/failed-${i++}.png`}).catch(()=>{});throw e;}finally{await browser.close();}
