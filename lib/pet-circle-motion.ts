export const CIRCLE_DURATION=3500;
export const RUN_START=450;
export const RUN_DURATION=2300;
export function circleMotion(elapsed:number,reduced=false){
 const progress=Math.max(0,Math.min(1,(elapsed-RUN_START)/RUN_DURATION));
 const lap=progress*progress*(3-2*progress),angle=2*Math.PI*lap;
 const running=elapsed>=RUN_START&&elapsed<RUN_START+RUN_DURATION;
 const frame=reduced?23:elapsed<250?0:elapsed<RUN_START?1:running?2+Math.min(19,Math.floor(lap*20)):elapsed<3000?22:23;
 return {frame,lap:reduced?0:lap,x:reduced?420:280+140*Math.cos(angle),y:reduced?405:405+75*Math.sin(angle),
  bounce:running&&!reduced?5*Math.max(0,Math.sin(lap*20*Math.PI)):0,
  phase:reduced?"finish":elapsed<RUN_START?"start":running?"run":"finish",done:elapsed>=(reduced?900:CIRCLE_DURATION)};
}
