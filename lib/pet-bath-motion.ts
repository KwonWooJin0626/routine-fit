// A planted-paw wet-dog shake: neck/torso/tail poses, then a smaller after-shake.
const poses=[
 ...[0,1,2].map(frame=>({frame,ms:200,phase:"prepare"})),
 ...Array.from({length:3},()=>[3,4,5,6,7,8,9,10]).flat().map(frame=>({frame,ms:90,phase:"shake"})),
 ...[11,12,11,12,13,14,15].map((frame,i)=>({frame,ms:i<4?120:180,phase:"settle"})),
 {frame:15,ms:240,phase:"finish"}
];
let end=0;
const timeline=poses.map(p=>({...p,end:end+=p.ms}));
export const BATH_DURATION=end;
export function bathMotion(elapsed:number,reduced=false){
 const pose=timeline.find(p=>elapsed<p.end)??timeline[timeline.length-1];
 return {frame:reduced?0:pose.frame,phase:reduced?"finish":pose.phase,
  opacity:reduced?0:Math.max(0,Math.min(1,elapsed/240,(BATH_DURATION-elapsed)/240)),
  droplets:reduced?[]:bathDroplets(elapsed),done:elapsed>=(reduced?900:BATH_DURATION)};
}
export function bathDroplets(elapsed:number){
 const drops=[];
 for(let burst=0;burst<14;burst++)for(let i=0;i<5;i++){
  const age=elapsed-(640+burst*160+i*9),life=690+i*20;
  if(age<=0||age>=life)continue;
  const t=age/1000,side=(burst+i)%2?1:-1,speed=100+(burst*17+i*23)%65;
  const originX=side===1?330+i*6:220-i*6,originY=245+(i*29+burst*13)%85;
  const vy=-115+(i*19)%60;
  drops.push({x:originX+side*speed*t,y:originY+vy*t+130*t*t,
   angle:Math.atan2(vy+260*t,side*speed),radius:2+(i%3)*.6,
   opacity:Math.min(1,age/80)*(1-age/life)*.72});
 }
 return drops;
}
