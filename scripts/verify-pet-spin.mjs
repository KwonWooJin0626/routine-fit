import {build} from 'esbuild';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
await mkdir('outputs/spin',{recursive:true});
await build({stdin:{contents:`import React,{useState}from'react';import{createRoot}from'react-dom/client';import{PetSpinAnimation}from'./components/pet-spin-animation';function Test(){const[playing,setPlaying]=useState(false),[done,setDone]=useState(0);return <><button onClick={()=>setPlaying(true)}>재생</button><div style={{width:'min(100%,400px)'}}>{playing?<PetSpinAnimation name="솜이" reducedMotion={false} onDone={()=>{setDone(x=>x+1);setPlaying(false)}}/>:<span data-idle>대기</span>}</div><span data-done>{done}</span></>}createRoot(document.getElementById('root')).render(<Test/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',jsx:'automatic',outfile:'outputs/spin/ui.js',define:{'process.env.NODE_ENV':'"production"'}});
const css=await readFile('app/pet.css','utf8');
const server=createServer(async(req,res)=>{try{let path;if(req.url==='/ui.js')path='outputs/spin/ui.js';else if(req.url.startsWith('/pet/')){path=resolve('public','.'+req.url);assert.ok(path.startsWith(resolve('public')+'/')||path.startsWith(resolve('public')+'\\'));}if(path){res.writeHead(200,{'Content-Type':path.endsWith('.js')?'application/javascript':path.endsWith('.png')?'image/png':'image/webp'});res.end(await readFile(path));return;}res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});res.end(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script src="/ui.js"></script>`);}catch(e){res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(5187,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'chrome'});
try{for(const reducedMotion of ['no-preference','reduce']){
const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion});const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:5187');
await page.evaluate(()=>{window.framesSeen=[];window.jumpFrames=[];window.phases=[];window.pathSeen=[];new MutationObserver(()=>{const c=document.querySelector('.pet-spin-stage>canvas[data-frame]');if(!c)return;const frame=c.dataset.frame;if(frame&&!window.framesSeen.includes(frame))window.framesSeen.push(frame);if(c.dataset.jumpFrame&&window.jumpFrames.at(-1)!==c.dataset.jumpFrame)window.jumpFrames.push(c.dataset.jumpFrame);if(window.phases.at(-1)!==c.dataset.phase)window.phases.push(c.dataset.phase);const [x,y]=c.dataset.position.split(',').map(Number);window.pathSeen.push({x,y,lap:Number(c.dataset.lap),phase:c.dataset.phase});}).observe(document.getElementById('root'),{subtree:true,attributes:true});});
await page.getByRole('button',{name:'재생'}).click();await page.locator('.pet-spin-stage>canvas.ready').waitFor();
await page.screenshot({path:`outputs/spin/${reducedMotion}-front.png`});
const ratio=await page.locator('.pet-spin-stage>canvas').evaluate(c=>Number(c.dataset.bodyHeight)/Number(c.dataset.referenceHeight));assert.ok(ratio>.9&&ratio<1.1,'reaction body matches resting body height');
if(reducedMotion==='no-preference'){
 await page.waitForTimeout(650);await page.screenshot({path:'outputs/spin/back.png'});
 await page.locator('.pet-spin-stage>canvas[data-phase="jump"][data-jump-frame="3"]').waitFor();
 await page.screenshot({path:'outputs/spin/jump.png'});
}
await page.locator('[data-idle]').waitFor();assert.equal(await page.locator('[data-done]').textContent(),'1');const frames=await page.evaluate(()=>window.framesSeen);
if(reducedMotion==='reduce')assert.deepEqual(frames,['24']);else assert.equal(frames.length,24,frames.join(','));assert.deepEqual(errors,[]);
const positions=await page.evaluate(()=>window.pathSeen);
const {phases,jumpFrames}=await page.evaluate(()=>({phases:window.phases,jumpFrames:window.jumpFrames}));
if(reducedMotion==='no-preference'){
 assert.deepEqual(phases,['start','run','settle','jump','finish'],'circle then the existing jump, then resting fade');
 assert.deepEqual(jumpFrames,['1','2','3','4','5','4','3','2'],'reuse exactly one existing happy sequence');
 assert.ok(positions.filter(p=>p.phase==='jump').every(p=>p.lap===1&&p.x===280&&p.y===500),'jump only after one completed lap, at home position');
 assert.ok(Math.min(...positions.map(p=>p.x))<212&&Math.max(...positions.map(p=>p.x))>278,'actual horizontal orbit');
 assert.ok(Math.min(...positions.map(p=>p.y))<489&&Math.max(...positions.map(p=>p.y))>511,'ground-plane orbit');
 assert.ok(positions.every((p,i)=>p.lap>=0&&p.lap<=1&&(!i||p.lap>=positions[i-1].lap)),'exactly one monotonic lap');
 assert.equal(positions.at(-1).lap,1);assert.equal(positions.at(-1).x,280);assert.equal(positions.at(-1).y,500);
}else{
 assert.ok(positions.every(p=>p.x===280&&p.y===500),'reduced motion static');
 assert.deepEqual(jumpFrames,[],'skip jumping for reduced motion');assert.deepEqual(phases,['finish']);
}
console.log(`PASS ${reducedMotion}: circle frames ${frames.join(',')}, jump ${jumpFrames.join(',')}, completed once and returned to idle`);await context.close();
}}finally{await browser.close();await new Promise(r=>server.close(r));}
