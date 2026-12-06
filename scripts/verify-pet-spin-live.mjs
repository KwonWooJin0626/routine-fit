// Exercise the real snack flow in public demo only; no account writes.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '../outputs/browser-tools/node_modules/playwright-core/index.mjs';
const base=process.env.SPIN_TEST_URL||'https://routine-fit-seven.vercel.app';
await mkdir('outputs/spin',{recursive:true});
const browser=await chromium.launch({headless:true,channel:'chrome'});
try{for(const width of [1360,390]){
 const context=await browser.newContext({viewport:{width,height:950},timezoneId:'Asia/Seoul',reducedMotion:'no-preference'}),p=await context.newPage(),errors=[];let writes=0;
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>{if(['POST','PUT','PATCH','DELETE'].includes(r.method())&&/\/api\/(pet|sleep|state|plan)(\?|$)/.test(r.url()))writes++;});
 await p.clock.install({time:new Date('2026-12-06T12:00:00+09:00')});
 await p.goto(base,{waitUntil:'networkidle'});await p.getByRole('button',{name:'먼저 체험해보기',exact:true}).click();
 if(width===390)await p.getByRole('button',{name:'메뉴 열기',exact:true}).click();
 await p.getByRole('navigation',{name:'주 메뉴',exact:true}).getByRole('button',{name:'강아지',exact:true}).click();
 await p.getByRole('button',{name:'사모예드와 함께 시작',exact:true}).click();await p.getByRole('dialog').getByRole('button',{name:'함께 시작하기',exact:true}).click();
 await p.getByRole('button',{name:'가방·상점',exact:true}).click();await p.getByRole('button',{name:'바삭 뼈다귀 쿠키 구매 · 5코인',exact:true}).click();
 await p.getByRole('button',{name:'간식 주기 · 3회 남음',exact:true}).click();
 await p.evaluate(()=>{
  window.runSamples=[];window.runPhases=[];window.fragmentFrame=null;let last='';
  new MutationObserver(()=>{
   const c=document.querySelector('.pet-spin-stage>canvas[data-phase]');if(!c)return;
   if(window.runPhases.at(-1)!==c.dataset.phase)window.runPhases.push(c.dataset.phase);
   const frame=c.dataset.frame;if(c.dataset.phase!=='run'||last===frame)return;last=frame;
   const {data}=c.getContext('2d').getImageData(0,0,560,560),seen=new Uint8Array(560*560),q=new Int32Array(560*560);let bodies=0,top=560,bottom=0,left=560,right=0;
   for(let i=0;i<seen.length;i++){
    if(seen[i]||data[i*4+3]<=128)continue;
    let head=0,tail=1;q[0]=i;seen[i]=1;
    while(head<tail){const v=q[head++],x=v%560,y=Math.floor(v/560);top=Math.min(top,y);bottom=Math.max(bottom,y+1);left=Math.min(left,x);right=Math.max(right,x+1);for(const n of [x>0?v-1:-1,x<559?v+1:-1,y>0?v-560:-1,y<559?v+560:-1]){if(n<0||seen[n]||data[n*4+3]<=128)continue;seen[n]=1;q[tail++]=n;}}
    if(tail>32)bodies++;
   }
   window.runSamples.push({frame,bodies,height:bottom-top,left,right,top,bottom});
   if(frame==='17')window.fragmentFrame=c.toDataURL();
  }).observe(document.body,{subtree:true,attributes:true});
 });
 await p.getByRole('button',{name:'바삭 뼈다귀 쿠키 먹이기',exact:true}).click();
 await p.locator('.pet-spin-stage>canvas[data-phase="run"]').waitFor();
 await p.waitForFunction(()=>window.fragmentFrame!==null);
 await p.locator('.pet-home-art').screenshot({path:'outputs/spin/live-'+width+'.png'});
 await p.waitForFunction(()=>document.querySelector('.pet-bond b')?.textContent==='3 / 50');
 assert.equal(await p.locator('.pet-spin-stage').count(),0);
 const result=await p.evaluate(()=>({samples:window.runSamples,phases:window.runPhases}));
 assert.deepEqual(result.phases,['start','run','settle','jump','finish']);assert.ok(result.samples.length>=18);
 assert.ok(result.samples.some(s=>s.frame==='17')&&result.samples.some(s=>s.frame==='18'));
 assert.ok(result.samples.every(s=>s.bodies===1),'no adjacent pose fragment: '+JSON.stringify(result.samples));
 assert.ok(result.samples.every(s=>Math.abs(s.height-348)<=3&&s.left>0&&s.right<560&&s.top>0&&s.bottom<560),'stable size and no clipping');
 assert.equal(writes,0);assert.deepEqual(errors,[]);
 console.log('PASS '+base+' '+width+'px: buy → feed → one clean silhouette per running frame → original jump → affinity +3; no account writes');
 await context.close();
}}finally{await browser.close();}
