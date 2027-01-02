// Every readable word is 12px or larger, and nothing is pushed out or cut off, in the public demo. No account writes.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '../outputs/browser-tools/node_modules/playwright-core/index.mjs';
const base=process.env.DESK_URL||'http://127.0.0.1:5174',report=!!process.env.REPORT,dir=`outputs/small-text${process.env.REPORT?`/${process.env.REPORT}`:''}`;await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'}),problems=[];
// Words on screen below 12px, text cut by its own box, and sideways scrolling.
const look=()=>{const small=[],cut=[],seen=new Set(),top=[...document.querySelectorAll('dialog[open]')].at(-1),root=top??document.body;
 // A month cell shortens a long title and opens it in full on a tap; the dog's room only crops its backdrop.
 const walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
 while(walk.nextNode()){const text=walk.currentNode.data.trim(),e=walk.currentNode.parentElement;if(!text||!e||['SCRIPT','STYLE','OPTION','TITLE','NOSCRIPT'].includes(e.tagName))continue;
  const range=document.createRange();range.selectNodeContents(walk.currentNode);const box=range.getBoundingClientRect(),style=getComputedStyle(e);if(box.width<2||box.height<2||style.visibility==='hidden'||e.closest('.sr-only')||e.closest('details:not([open])>:not(summary)'))continue;
  // A drawing scales its own letters, so the size on screen counts.
  const svg=e.closest('svg'),size=parseFloat(style.fontSize)*(svg?(svg.getScreenCTM()?.a??1):1);if(size<11.95)small.push(`${text.slice(0,24)} ${Math.round(size*10)/10}px .${String(e.className?.baseVal??e.className).split(' ')[0]||e.tagName}<${String(e.parentElement?.className?.baseVal??e.parentElement?.className).split(' ')[0]}`);
  let b=e;for(let i=0;i<3&&b&&!seen.has(b);i++,b=b.parentElement){seen.add(b);const s=getComputedStyle(b);if(b.tagName!=='INPUT'&&!b.matches('.month-chip,.pet-home')&&/hidden|clip/.test(s.overflowX)&&b.scrollWidth>b.clientWidth+1&&b.clientWidth>4)cut.push(`${text.slice(0,24)} ${b.scrollWidth}>${b.clientWidth} .${String(b.className).split(' ')[0]}`);}
 }
 // Neighbouring menu names must not run into each other.
 const names=top?[]:[...document.querySelectorAll('.space-bottom-nav button')].map(b=>{const r=document.createRange();r.selectNodeContents(b.lastChild);return r.getBoundingClientRect();});names.forEach((b,i)=>{if(i&&b.width&&b.left<names[i-1].right-.5)cut.push(`menu name ${i+1} overlaps`);});
 return {small,cut,side:document.documentElement.scrollWidth-innerWidth};};
async function run(width,height,phone){
 const context=await browser.newContext({viewport:{width,height},isMobile:phone,hasTouch:phone,timezoneId:'Asia/Seoul',locale:'ko-KR',reducedMotion:'reduce'}),p=await context.newPage();let writes=0;p.setDefaultTimeout(5000);
 p.on('pageerror',e=>problems.push(`${width} ${e.message}`));p.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&/\/api\/(state|pet|sleep|plan)(\?|$)/.test(r.url()))writes++;});
 await p.clock.install({time:new Date('2027-03-02T10:30:00+09:00')});await p.goto(base,{waitUntil:'load',timeout:30000});
 const check=async name=>{await p.waitForTimeout(250);const m=await p.evaluate(look);for(const [kind,rows] of [['small',m.small],['cut',m.cut]])for(const r of new Set(rows))problems.push(`${width} ${name} ${kind}: ${r}`);if(m.side>0)problems.push(`${width} ${name} side ${m.side}`);await p.screenshot({path:`${dir}/${width}-${name}.png`,fullPage:phone&&!await p.locator('dialog[open]').count()});};
 const button=(name,exact=false)=>p.getByRole('button',{name,exact}),dialog=()=>p.locator('dialog[open]').last(),nav=name=>p.getByRole('navigation',{name:phone?'모바일 주요 메뉴':'주 메뉴'}).getByRole('button',{name}).click();
 const step=async(name,act)=>{try{await act();}catch(e){problems.push(`${width} ${name} not reached: ${e.message.split('\n')[0]}`);}};
 await check('landing');await button('먼저 체험해보기').first().click();await check('today-empty');
 // A day with a class, a meeting that overlaps, a to-do, a deadline, a dog and a recorded activity.
 await step('seed',async()=>{
  await nav(/계획/);await check('plan-guide');await button('첫 일정 등록하기').click();await p.getByLabel('일정 이름').fill('자료구조와 알고리즘 수업');await p.getByLabel('시작 시간').fill('10:30');await p.getByLabel('종료 시간').fill('11:45');await check('plan-first');
  await p.locator('button[form=first-schedule-form]').click();await p.getByText('첫 일정이 등록됐어요!').waitFor();
  await nav(/강아지/);await check('dog-empty');await button(/사모예드와 함께 시작|함께 시작/).first().click();await button('함께 시작하기').click();await dialog().waitFor({state:'detached'});
  await p.clock.setFixedTime(new Date('2027-03-02T14:30:00+09:00'));await nav(/실천|오늘/);const field=p.getByLabel(phone?'To-do 제목':'할 일 제목');for(const t of ['어린이집 준비물 챙기기','장보기'])if(await field.count()){await field.fill(t);await field.press('Enter');await p.waitForTimeout(150);}
  await button(phone?'계획에 없던 활동 기록':'계획에 없던 일 기록').click();await check('activity');await dialog().locator('select').first().selectOption({label:'운동'});await button('60분').click();await button('실제 수행으로 반영').click();await dialog().waitFor({state:'detached'});
 });
 await step('today',async()=>{await check('today');});
 await step('plan',async()=>{await nav(/계획/);for(const v of ['월간','주간','하루']){await button(v,true).click();await check(`plan-${v}`);}await button('주간',true).click();await button('전체 시간 · 계획 편집').click();await check('plan-full');await button(/꺼내쓰는 블록/).first().click();await check('plan-library');});
 await step('nutrition',async()=>{await nav(/영양/);await check('nutrition');for(const t of ['전체 성분표','제품·시간','복용 이력']){await button(t,true).or(p.getByRole('tab',{name:t,exact:true})).first().click();await check(`nutrition-${t.replace(/\W/g,'')||t}`);}await button(/제품 등록/).first().click();await check('nutrition-add');await p.keyboard.press('Escape');});
 await step('growth',async()=>{await nav(/성장/);for(const v of ['하루','주간','분기']){await button(v,true).click();await check(`growth-${v}`);}await button('주간',true).click();const load=button('스트레스·체력 부담');if(await load.isVisible())await load.click();await check('growth-load');for(const t of [/시간·부담 자세히/,/이번 주 돌아보기/,/주간 기록 자세히/]){await button(t).first().click();await check(`growth-${String(t).slice(1,4)}`);await p.keyboard.press('Escape');await p.waitForTimeout(100);}});
 await step('dog',async()=>{await nav(/강아지/);await check('dog');});
 await step('settings',async()=>{await nav(/내 정보/);await check('settings');await button('신체 기록').click();await check('body');});
 if(writes)problems.push(`${width} wrote ${writes}`);await context.close();
}
try{await Promise.all([run(390,844,true),run(320,640,true),run(1440,780,false),run(1000,700,false)]);}finally{await browser.close();}
if(report){const {writeFile}=await import('node:fs/promises');await writeFile(`${dir}/report.txt`,problems.join('\n'));console.log('recorded',problems.length);}
else{assert.deepEqual(problems,[]);console.log('PASS every word is 12px or larger with nothing cut or pushed out; PC and two phone sizes; no account writes or errors');}
