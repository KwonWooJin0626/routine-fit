// Low crouch with wide forepaws, vigorous fur/ear shake, then a smaller after-shake.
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
 for(let burst=0;burst<12;burst++)for(let i=0;i<24;i++){
  const age=elapsed-(640+burst*180+(i%3)*5),life=620+((i+burst)%4)*45;
  if(age<=0||age>=life)continue;
  const t=age/life,angle=i/24*Math.PI*2+burst*.11+Math.sin(i*7+burst)*.035;
  // A ground-plane spray surrounds the crouching puppy, with no solid ring.
  drops.push({x:280+Math.cos(angle)*(85+145*t),y:330+Math.sin(angle)*(60+115*t)+24*t*t,
   angle:Math.atan2(Math.sin(angle)*115+48*t,Math.cos(angle)*145),
   radius:1.3+((i*11+burst*3)%4)*.55,behind:Math.sin(angle)<0,
   opacity:Math.min(1,age/50)*Math.pow(1-t,.7)*.9});
 }
 return drops;
}
