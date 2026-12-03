import {build,transform} from 'esbuild';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const motionCode=await transform(await readFile('lib/pet-bath-motion.ts','utf8'),{loader:'ts',format:'esm'});
const {bathMotion,BATH_DURATION}=await import('data:text/javascript;base64,'+Buffer.from(motionCode.code).toString('base64'));
const sprays=Array.from({length:Math.ceil(BATH_DURATION/20)},(_,i)=>bathMotion(i*20).droplets),allDrops=sprays.flat();
assert.ok(Math.max(...sprays.map(d=>d.length))>70,'fuller radial spray');
assert.ok(allDrops.every(d=>d.x>20&&d.x<540&&d.y>20&&d.y<540),'spray stays inside stage');
assert.ok(allDrops.some(d=>d.x<170)&&allDrops.some(d=>d.x>390)&&allDrops.some(d=>d.y<230)&&allDrops.some(d=>d.y>430),'water surrounds puppy in all directions');
assert.ok(allDrops.some(d=>d.behind)&&allDrops.some(d=>!d.behind),'both rear and front water layers');
assert.equal(bathMotion(BATH_DURATION-150).droplets.length,0,'spray settles before idle');
await mkdir('outputs/bath',{recursive:true});
await build({stdin:{contents:`import React,{useState}from'react';import{createRoot}from'react-dom/client';import{PetBathAnimation}from'./components/pet-bath-animation';function Test(){const[playing,setPlaying]=useState(false),[done,setDone]=useState(0),[error,setError]=useState(0);const params=new URLSearchParams(location.search);return <><button disabled={playing} onClick={()=>setPlaying(true)}>목욕</button><div style={{width:'min(100%,500px)',background:'#fff4ee'}}>{playing?<PetBathAnimation name="솜이" baseState={params.has('tired')?'tired':'idle'} reducedMotion={params.has('reduced')} onDone={()=>{setDone(x=>x+1);setPlaying(false)}} onError={()=>{setError(x=>x+1);setPlaying(false)}}/>:<span data-idle>대기</span>}</div><span data-done>{done}</span><span data-error>{error}</span></>}createRoot(document.getElementById('root')).render(<Test/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',jsx:'automatic',outfile:'outputs/bath/ui.js',define:{'process.env.NODE_ENV':'"production"'}});
const css=await readFile('app/pet.css','utf8');
const server=createServer(async(req,res)=>{try{
 let path;if(req.url==='/ui.js')path='outputs/bath/ui.js';else if(req.url.startsWith('/pet/')){path=resolve('public','.'+req.url);assert.ok(path.startsWith(resolve('public')+sep));}
 if(path){res.writeHead(200,{'Content-Type':path.endsWith('.js')?'application/javascript':path.endsWith('.png')?'image/png':'image/webp'});res.end(await readFile(path));return;}
 res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});res.end(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script src="/ui.js"></script>`);
}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(5189,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
 for(const config of [{width:390,query:'',motion:'no-preference'},{width:1360,query:'?tired',motion:'no-preference'},{width:390,query:'',motion:'reduce'},{width:390,query:'?reduced',motion:'no-preference'}]){
  const context=await browser.newContext({viewport:{width:config.width,height:800},reducedMotion:config.motion});const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:5189/'+config.query);
  await page.evaluate(()=>{window.samples=[];new MutationObserver(()=>{const c=document.querySelector('.pet-bath-stage>canvas[data-frame]');if(c)window.samples.push({...c.dataset});}).observe(document.body,{subtree:true,attributes:true});});
  await page.getByRole('button',{name:'목욕',exact:true}).click();await page.locator('.pet-bath-stage>canvas.ready').waitFor();
  const reduced=config.motion==='reduce'||config.query.includes('reduced');
  if(!reduced){
   await page.locator('.pet-bath-stage>canvas[data-phase="shake"]:not([data-droplets="0"])').waitFor();
   assert.equal(await page.getByRole('button',{name:'목욕',exact:true}).isDisabled(),true);
   await page.screenshot({path:`outputs/bath/shake-${config.width}.png`});
   assert.equal(await page.locator('.pet-bath-stage>canvas').evaluate(c=>c.getContext('2d').getImageData(0,0,1,1).data[3]),0,'no rectangular background');
  }
  await page.locator('[data-idle]').waitFor();assert.equal(await page.locator('[data-done]').textContent(),'1');assert.equal(await page.locator('[data-error]').textContent(),'0');
  const samples=await page.evaluate(()=>window.samples),phases=[...new Set(samples.map(s=>s.phase))],frames=[...new Set(samples.map(s=>s.frame))];
  assert.equal(new Set(samples.map(s=>s.scale)).size,1,'no per-frame zoom');assert.equal(new Set(samples.map(s=>s.floor)).size,1,'fixed floor');
  const ratio=Number(samples[0].bodyHeight)/Number(samples[0].referenceHeight);assert.ok(ratio>.9&&ratio<1.1,'same character scale as original');
  if(reduced){assert.deepEqual(phases,['finish']);assert.deepEqual(frames,['1']);assert.ok(samples.every(s=>s.droplets==='0'));}
  else{assert.deepEqual(phases,['prepare','shake','settle','finish']);assert.equal(frames.length,16);assert.ok(samples.some(s=>Number(s.droplets)>0),'flying water is visible');assert.ok(samples.filter(s=>Number(s.droplets)>0).every(s=>['shake','settle'].includes(s.phase)),'water only during and after shaking');}
  assert.deepEqual(errors,[]);console.log(`PASS ${config.width}px ${config.query||'idle'} ${config.motion}: ${phases.join(' → ')}, ${frames.length} poses, constant scale/floor, completed once`);
  await context.close();
 }
 const context=await browser.newContext(),page=await context.newPage();await page.route('**/bath-wet-dog-shake-v2.png',r=>r.abort());await page.goto('http://127.0.0.1:5189/');await page.getByRole('button',{name:'목욕',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[data-error]')?.textContent==='1');assert.equal(await page.locator('[data-done]').textContent(),'0');assert.ok(await page.getByRole('button',{name:'목욕',exact:true}).isEnabled());console.log('PASS failed asset: returns to idle and permits retry');await context.close();
}finally{await browser.close();await new Promise(r=>server.close(r));}
