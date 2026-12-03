import {build} from 'esbuild';
import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
await mkdir('outputs/brush',{recursive:true});
await build({stdin:{contents:`import React,{useState}from'react';import{createRoot}from'react-dom/client';import{PetBrushAnimation}from'./components/pet-brush-animation';function Test(){const[playing,setPlaying]=useState(false),[done,setDone]=useState(0),[error,setError]=useState(0);const params=new URLSearchParams(location.search);return <><button disabled={playing} onClick={()=>setPlaying(true)}>빗질</button><div style={{width:'min(100%,500px)',background:'#fff4ee'}}>{playing?<PetBrushAnimation name="솜이" baseState={params.has('tired')?'tired':'idle'} reducedMotion={params.has('reduced')} onDone={()=>{setDone(x=>x+1);setPlaying(false)}} onError={()=>{setError(x=>x+1);setPlaying(false)}}/>:<span data-idle>대기</span>}</div><span data-done>{done}</span><span data-error>{error}</span></>}createRoot(document.getElementById('root')).render(<Test/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',jsx:'automatic',outfile:'outputs/brush/ui.js',define:{'process.env.NODE_ENV':'"production"'}});
const css=await readFile('app/pet.css','utf8');
const server=createServer(async(req,res)=>{try{
 let path;if(req.url==='/ui.js')path='outputs/brush/ui.js';else if(req.url.startsWith('/pet/')){path=resolve('public','.'+req.url);assert.ok(path.startsWith(resolve('public')+sep));}
 if(path){res.writeHead(200,{'Content-Type':path.endsWith('.js')?'application/javascript':path.endsWith('.png')?'image/png':'image/webp'});res.end(await readFile(path));return;}
 res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});res.end(`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style><div id="root"></div><script src="/ui.js"></script>`);
}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(5188,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'chrome'});
try{
 for(const config of [{width:390,query:'',motion:'no-preference'},{width:1360,query:'?tired',motion:'no-preference'},{width:390,query:'',motion:'reduce'},{width:390,query:'?reduced',motion:'no-preference'}]){
  const context=await browser.newContext({viewport:{width:config.width,height:800},reducedMotion:config.motion});const page=await context.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:5188/'+config.query);
  await page.evaluate(()=>{window.samples=[];new MutationObserver(()=>{const c=document.querySelector('.pet-brush-stage>canvas[data-frame]');if(c)window.samples.push({...c.dataset});}).observe(document.body,{subtree:true,attributes:true});});
  await page.getByRole('button',{name:'빗질',exact:true}).click();await page.locator('.pet-brush-stage>canvas.ready').waitFor();
  const reduced=config.motion==='reduce'||config.query.includes('reduced');
  if(!reduced){
   await page.locator('.pet-brush-stage>canvas[data-phase="nuzzle"][data-brush="true"]').waitFor();
   assert.equal(await page.getByRole('button',{name:'빗질',exact:true}).isDisabled(),true);
   await page.screenshot({path:`outputs/brush/nuzzle-${config.width}.png`});
   assert.equal(await page.locator('.pet-brush-stage>canvas').evaluate(c=>c.getContext('2d').getImageData(0,0,1,1).data[3]),0,'no rectangular background');
  }
  await page.locator('[data-idle]').waitFor();assert.equal(await page.locator('[data-done]').textContent(),'1');assert.equal(await page.locator('[data-error]').textContent(),'0');
  const samples=await page.evaluate(()=>window.samples),phases=[...new Set(samples.map(s=>s.phase))],frames=[...new Set(samples.map(s=>s.frame))];
  assert.equal(new Set(samples.map(s=>s.scale)).size,1,'no per-frame zoom');assert.equal(new Set(samples.map(s=>s.floor)).size,1,'fixed floor');
  const ratio=Number(samples[0].bodyHeight)/Number(samples[0].referenceHeight);assert.ok(ratio>.9&&ratio<1.1,'same character scale as original');
  if(reduced){assert.deepEqual(phases,['finish']);assert.deepEqual(frames,['1']);assert.ok(samples.every(s=>s.brush==='false'));}
  else{assert.deepEqual(phases,['stretch','nuzzle','sit','finish']);assert.equal(frames.length,16);assert.ok(samples.filter(s=>s.brush==='true').every(s=>s.phase==='nuzzle'));}
  assert.deepEqual(errors,[]);console.log(`PASS ${config.width}px ${config.query||'idle'} ${config.motion}: ${phases.join(' → ')}, ${frames.length} poses, constant scale/floor, completed once`);
  await context.close();
 }
 const context=await browser.newContext(),page=await context.newPage();await page.route('**/brush-nuzzle-v1.png',r=>r.abort());await page.goto('http://127.0.0.1:5188/');await page.getByRole('button',{name:'빗질',exact:true}).click();await page.waitForFunction(()=>document.querySelector('[data-error]')?.textContent==='1');assert.equal(await page.locator('[data-done]').textContent(),'0');assert.ok(await page.getByRole('button',{name:'빗질',exact:true}).isEnabled());console.log('PASS failed asset: returns to idle and permits retry');await context.close();
}finally{await browser.close();await new Promise(r=>server.close(r));}
