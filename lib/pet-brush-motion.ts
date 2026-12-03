// Stretch, nuzzle both cheeks, relax, and sit back up. Play once per request.
const frames=[0,0,1,2,3,4,5,6,7,8,9,10,11,10,9,8,7,6,5,4,7,10,11,12,13,14,15,15] as const;
const FRAME_MS=180;
export const BRUSH_DURATION=frames.length*FRAME_MS;
export function brushMotion(elapsed:number,reduced=false){
 const index=Math.max(0,Math.min(frames.length-1,Math.floor(elapsed/FRAME_MS)));
 const nuzzling=!reduced&&index>=5&&index<=22;
 return {
  frame:reduced?0:frames[index],
  phase:reduced?"finish":index<5?"stretch":nuzzling?"nuzzle":index<27?"sit":"finish",
  opacity:reduced?0:Math.max(0,Math.min(1,elapsed/240,(BRUSH_DURATION-elapsed)/240)),
  brushOpacity:nuzzling?Math.min(1,(elapsed-5*FRAME_MS)/180,(23*FRAME_MS-elapsed)/180):0,
  stroke:nuzzling?Math.sin((elapsed-5*FRAME_MS)/430*Math.PI):0,
  done:elapsed>=(reduced?900:BRUSH_DURATION)
 };
}
