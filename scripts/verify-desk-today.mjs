// PC one-screen layout in the public demo. No credentials and no writes to account APIs.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '../outputs/browser-tools/node_modules/playwright-core/index.mjs';
const base=process.env.DESK_URL||'http://127.0.0.1:5174',dir='outputs/desk-today';await mkdir(dir,{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'}),sizes=[[1440,780],[1280,585],[1366,625],[1000,700],[1920,950]];
try{
 const context=await browser.newContext({viewport:{width:1440,height:780},timezoneId:'Asia/Seoul',reducedMotion:'reduce'}),p=await context.newPage(),errors=[];let writes=0;
 p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&/\/api\/(state|pet|sleep|plan)(\?|$)/.test(r.url()))writes++;});
 // Nothing may leave the window, and a column may not hide content without its own scroll area.
 const fit=async name=>{for(const [width,height] of sizes){await p.setViewportSize({width,height});await p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  const m=await p.evaluate(()=>({page:document.documentElement.scrollHeight-innerHeight,side:document.documentElement.scrollWidth-innerWidth,cut:[...document.querySelectorAll('.desk-today .desk-column')].filter(e=>e.scrollHeight>e.clientHeight+1).map(e=>e.className)}));
  assert.deepEqual(m,{page:0,side:0,cut:[]},`${name} ${width}x${height}`);}await p.setViewportSize({width:1440,height:780});};
 const side=p.locator('.desk-side'),state=name=>side.getByRole('button',{name:new RegExp('^'+name)}),close=()=>side.getByRole('button',{name:'닫기',exact:true}).click();
 await p.clock.install({time:new Date('2026-12-30T15:10:00+09:00')});await p.goto(base,{waitUntil:'networkidle',timeout:60000});await p.getByRole('button',{name:'먼저 체험해보기',exact:true}).click();await p.locator('.desk-today').waitFor();await fit('empty day');
 for(let i=1;i<=12;i++){await p.getByLabel('할 일 제목').fill(i===3?'이름이 아주 길어서 한 줄에 다 들어가지 않는 할 일 이름을 적었을 때':`할 일 ${i}`);await p.getByLabel('할 일 제목').press('Enter');await p.getByRole('button',{name:i===3?/^이름이/:`할 일 ${i}`,exact:true}).waitFor();}
 await p.getByRole('button',{name:/개 더 보기$/}).first().waitFor();await fit('twelve to-dos');
 await p.getByLabel('할 일 12 완료').click();await side.getByText('해냈어요!',{exact:true}).waitFor();
 const row=p.getByRole('button',{name:'할 일 11',exact:true});await row.click();await side.getByRole('heading',{name:'할 일 11'}).waitFor();await fit('to-do panel');await p.keyboard.press('Escape');await p.waitForFunction(()=>document.activeElement?.textContent==='할 일 11');
 await state('컨디션').click();await side.getByRole('button',{name:'괜찮아요',exact:true}).click();await side.getByRole('button',{name:'괜찮아요',pressed:true}).waitFor();await fit('condition panel');await close();await state('컨디션 괜찮아요').waitFor();
 await state('수면').click();await side.getByLabel('실제로 잠든 시각').fill('2026-12-29T23:50');await side.getByLabel('실제로 일어난 시각').fill('2026-12-30T07:10');await side.getByRole('button',{name:'실제 수면 저장·반영'}).click();await side.getByRole('status').filter({hasText:'7.3시간'}).waitFor();await close();await state('수면 7시간 20분').waitFor();
 await p.getByRole('button',{name:'더 고르기',exact:true}).click();await side.getByRole('button',{name:/루틴 추천 관리/}).waitFor();await fit('practice panel');await close();
 await p.getByRole('button',{name:'12월 29일 화요일'}).click();await p.getByRole('heading',{name:'12월 29일 화요일'}).waitFor();assert.equal(await p.getByLabel('할 일 제목').count(),0);await fit('past date');
 await p.getByRole('button',{name:'다음 주',exact:true}).click();await p.getByRole('heading',{name:'1월 5일 화요일'}).waitFor();assert.equal(await p.getByRole('button',{name:'계획에 없던 일 기록'}).count(),0,'the future cannot be recorded');await p.getByRole('button',{name:'오늘로',exact:true}).click();
 await p.screenshot({path:`${dir}/today.png`});
 await p.getByRole('navigation',{name:'주 메뉴'}).getByRole('button',{name:'강아지',exact:true}).click();await fit('before adoption');await p.getByRole('button',{name:'사모예드와 함께 시작',exact:true}).click();await p.getByRole('button',{name:'함께 시작하기',exact:true}).click();await p.locator('.desk-pet').waitFor();await fit('adopted dog');await p.screenshot({path:`${dir}/dog.png`});
 await p.setViewportSize({width:390,height:844});await p.getByRole('navigation',{name:'모바일 주요 메뉴'}).getByRole('button',{name:'실천 체크'}).click();await p.locator('.today-hub').waitFor();assert.equal(await p.locator('.desk-today').count(),0,'phones keep their own layout');
 assert.equal(writes,0);assert.deepEqual(errors,[]);console.log('PASS PC one screen: every state fits five window sizes, panels save and return focus, dates, dog page, phone layout; no account writes or errors');
}finally{await browser.close();}
