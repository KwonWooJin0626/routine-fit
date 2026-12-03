import { PET_HAPPY_MOTION } from "./pet-happy-motion";

export const CIRCLE_DURATION=3500;
export const JUMP_DURATION=PET_HAPPY_MOTION.ms*PET_HAPPY_MOTION.frames.length;
export const REACTION_DURATION=CIRCLE_DURATION+JUMP_DURATION+200;
export const RUN_START=450;
export const RUN_DURATION=2300;
export function circleMotion(elapsed:number,reduced=false){
 const progress=Math.max(0,Math.min(1,(elapsed-RUN_START)/RUN_DURATION));
 const lap=progress*progress*(3-2*progress),angle=2*Math.PI*lap;
 const running=elapsed>=RUN_START&&elapsed<RUN_START+RUN_DURATION;
 const frame=reduced?23:elapsed<250?0:elapsed<RUN_START?1:running?2+Math.min(19,Math.floor(lap*20)):elapsed<3000?22:23;
 const jumping=!reduced&&elapsed>=CIRCLE_DURATION,jumpElapsed=elapsed-CIRCLE_DURATION;
 const jumpFrame=jumping?PET_HAPPY_MOTION.frames[Math.min(PET_HAPPY_MOTION.frames.length-1,Math.floor(jumpElapsed/PET_HAPPY_MOTION.ms))]:null;
 const jumpOpacity=jumping?Math.max(0,Math.min(1,jumpElapsed/160,(REACTION_DURATION-elapsed)/200)):0;
 return {frame,lap:reduced?0:lap,x:reduced?280:245+35*Math.cos(angle),y:reduced?500:500+12*Math.sin(angle),
  jumpFrame,jumpOpacity,
  bounce:running&&!reduced?5*Math.max(0,Math.sin(lap*20*Math.PI)):0,
  phase:reduced?"finish":elapsed<RUN_START?"start":running?"run":!jumping?"settle":jumpElapsed<JUMP_DURATION?"jump":"finish",done:elapsed>=(reduced?900:REACTION_DURATION)};
}
