import {build} from 'esbuild';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
await mkdir('outputs/spin',{recursive:true});
await build({stdin:{contents:'import React,{useState}from"react";import{createRoot}from"react-dom/client";import{PetSpinAnimation}from"./components/pet-spin-animation";import{PetAnimator}from"./components/pet-animator";function Test(){const[playing,setPlaying]=useState(false),[done,setDone]=useState(0);const params=new URLSearchParams(location.search),baseState=params.has("tired")?"tired":"idle";return <><button disabled={playing} onClick={()=>setPlaying(true)}>재생</button><div style={{width:"min(100%,400px)"}}>{playing?<PetSpinAnimation baseState={baseState} name="솜이" reducedMotion={params.has("reduced")} onDone={()=>{setDone(x=>x+1);setPlaying(false)}}/>:<div data-idle><PetAnimator baseState={baseState} name="솜이" reducedMotion/></div>}</div><span data-done>{done}</span></>}createRoot(document.getElementById("root")).render(<Test/>);',resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'browser',jsx:'automatic',outfile:'outputs/spin/ui.js',define:{'process.env.NODE_ENV':'"production"'}});
const css=await readFile('app/pet.css','utf8');
const server=createServer(async(req,res)=>{try{
 let path;if(req.url==='/ui.js')path='outputs/spin/ui.js';else if(req.url.startsWith('/pet/')){path=resolve('public','.'+req.url);assert.ok(path.startsWith(resolve('public')+sep));}
 if(path){res.writeHead(200,{'Content-Type':path.endsWith('.js')?'application/javascript':path.endsWith('.png')?'image/png':'image/webp'});res.end(await readFile(path));return;}
 res.writeHead(200,{'Content-Type':'text/html;charset=utf-8'});res.end('<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style><div id="root"></div><script src="/ui.js"></script>');
}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(5187,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'chrome'});
try{for(const config of [{width:390,tired:false},{width:390,tired:true},{width:1360,tired:false},{width:1360,tired:true},{width:390,tired:true,osReduced:true},{width:390,tired:true,reduced:true}]){
 const context=await browser.newContext({viewport:{width:config.width,height:844},reducedMotion:config.osReduced?'reduce':'no-preference'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5187/?'+(config.tired?'tired&':'')+(config.reduced?'reduced':''));await page.locator('[data-idle] canvas.ready').waitFor();
 const reference=await page.evaluate(async()=>{
  // Measure rendered pixels, not just the component's self-reported first frame.
  window.measurePuppy=c=>{const {data}=c.getContext('2d').getImageData(0,0,560,560);let top=560,bottom=0,left=560,right=0,reds=0;const rows=new Array(560).fill(0);
   for(let y=0;y<560;y++)for(let x=0;x<560;x++){const i=(y*560+x)*4;if(data[i+3]<=128)continue;top=Math.min(top,y);bottom=Math.max(bottom,y+1);left=Math.min(left,x);right=Math.max(right,x+1);if(data[i]>90&&data[i]>data[i+1]*1.6&&data[i]>data[i+2]*1.6){rows[y]++;reds++;}}
   const seen=new Uint8Array(560*560),queue=new Int32Array(560*560);let bodies=0;
   for(let pixel=0;pixel<seen.length;pixel++){
    if(seen[pixel]||data[pixel*4+3]<=128)continue;
    let head=0,tail=1;queue[0]=pixel;seen[pixel]=1;
    while(head<tail){const p=queue[head++],x=p%560,y=Math.floor(p/560);for(const next of [x>0?p-1:-1,x<559?p+1:-1,y>0?p-560:-1,y<559?p+560:-1]){if(next<0||seen[next]||data[next*4+3]<=128)continue;seen[next]=1;queue[tail++]=next;}}
    if(tail>32)bodies++;
   }
   let count=0,neck=top;for(let y=top;y<bottom;y++){count+=rows[y];if(count>=reds*.25){neck=y;break;}}return {height:bottom-top,head:neck-top,left,right,top,bottom,bodies};};
  const image=new Image();image.src='/pet/samoyed-puppy/aligned-v3/poster-idle.webp';await image.decode();const c=document.createElement('canvas');c.width=c.height=560;c.getContext('2d').drawImage(image,0,0);const ref=window.measurePuppy(c);
  window.framesSeen=[];window.jumpFrames=[];window.phases=[];window.samples=[];window.frameCaptures={};let lastKey='';new MutationObserver(()=>{const c=document.querySelector('.pet-spin-stage>canvas[data-frame]');if(!c)return;
   if(!window.framesSeen.includes(c.dataset.frame))window.framesSeen.push(c.dataset.frame);if(c.dataset.jumpFrame&&window.jumpFrames.at(-1)!==c.dataset.jumpFrame)window.jumpFrames.push(c.dataset.jumpFrame);if(window.phases.at(-1)!==c.dataset.phase)window.phases.push(c.dataset.phase);
   const key=[c.dataset.phase,c.dataset.frame,c.dataset.jumpFrame].join(':');if(key===lastKey)return;lastKey=key;
   if(c.dataset.phase==='run'&&['17','18'].includes(c.dataset.frame))window.frameCaptures[c.dataset.frame]=c.toDataURL();
   const [x,y]=c.dataset.position.split(',').map(Number);window.samples.push({phase:c.dataset.phase,frame:c.dataset.frame,jump:c.dataset.jumpFrame,x,y,lap:Number(c.dataset.lap),referencePose:c.dataset.referencePose,referenceHeight:Number(c.dataset.referenceHeight),pixels:window.measurePuppy(c)});
  }).observe(document.getElementById('root'),{subtree:true,attributes:true});return ref;
 });
 const reduced=config.osReduced||config.reduced;
 if(config.tired&&config.width===390&&!reduced)await page.locator('[data-idle] .pet-stage').screenshot({path:'outputs/spin/resting-tired.png'});
 await page.getByRole('button',{name:'재생',exact:true}).click();await page.locator('.pet-spin-stage>canvas.ready').waitFor();
 if(!reduced){
  if(config.tired&&config.width===390){await page.locator('.pet-spin-stage>canvas[data-phase="run"]').waitFor();await page.locator('.pet-spin-stage').screenshot({path:'outputs/spin/run-from-tired.png'});}
  await page.locator('.pet-spin-stage>canvas[data-phase="jump"]').waitFor();
  if(config.tired&&config.width===390)await page.locator('.pet-spin-stage').screenshot({path:'outputs/spin/jump-from-tired.png'});
 }
 await page.locator('[data-idle]').waitFor();assert.equal(await page.locator('[data-done]').textContent(),'1');assert.deepEqual(errors,[]);
 const seen=await page.evaluate(()=>({frames:window.framesSeen,jump:window.jumpFrames,phases:window.phases,samples:window.samples}));
 assert.ok(seen.samples.every(s=>s.referencePose==='idle'&&s.referenceHeight===reference.height),'tired/idle use the same canonical physical size');
 if(reduced){assert.deepEqual(seen.frames,['24']);assert.deepEqual(seen.jump,[]);assert.deepEqual(seen.phases,['finish']);assert.ok(seen.samples.every(s=>s.x===280&&s.y===500));}
 else{
  assert.equal(seen.frames.length,24);assert.deepEqual(seen.phases,['start','run','settle','jump','finish']);assert.deepEqual(seen.jump,['1','2','3','4','5','4','3','2']);
  const runs=seen.samples.filter(s=>s.phase==='run');assert.ok(runs.length>=18,'measure the whole orbit, not only its first frame');
  assert.ok(runs.every(s=>s.pixels.bodies===1),'one dog silhouette per frame, with no adjacent paw fragment: '+runs.map(s=>s.frame+':'+s.pixels.bodies));
  assert.ok(runs.every(s=>Math.abs(s.pixels.height-reference.height)<=3),'all running poses match idle height '+reference.height+': '+runs.map(s=>s.pixels.height));
  assert.ok(runs.every(s=>s.pixels.left>0&&s.pixels.right<560&&s.pixels.top>0&&s.pixels.bottom<560),'no ears/tail/paws clipped');
  const jumps=seen.samples.filter(s=>s.phase==='jump');assert.ok(jumps.every(s=>Math.abs(s.pixels.head/reference.head-1)<.09),'jump head stays the same size while paws and legs extend');
  assert.ok(jumps.some(s=>s.pixels.height>reference.height*1.25),'keep the existing extended-paws jump instead of shrinking it');
  assert.ok(jumps.every(s=>s.lap===1&&s.x===280&&s.y===500),'jump after exactly one lap at home');
  assert.ok(Math.min(...runs.map(s=>s.x))<212&&Math.max(...runs.map(s=>s.x))>278);assert.ok(Math.min(...runs.map(s=>s.y))<489&&Math.max(...runs.map(s=>s.y))>511);
  assert.ok(seen.samples.every((s,i)=>s.lap>=0&&s.lap<=1&&(!i||s.lap>=seen.samples[i-1].lap)),'one monotonic lap');
 }
 if(!reduced&&config.width===390&&!config.tired){for(const [frame,data] of Object.entries(await page.evaluate(()=>window.frameCaptures)))await writeFile('outputs/spin/isolated-frame-'+frame+'.png',Buffer.from(data.split(',')[1],'base64'));}
 console.log('PASS '+config.width+'px '+(config.tired?'tired':'idle')+' '+(reduced?'reduced':'animated')+': actual running silhouettes match '+reference.height+'px, original jump and idle return preserved');await context.close();
}}finally{await browser.close();await new Promise(r=>server.close(r));}

