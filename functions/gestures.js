const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
export function dartImpact(gesture){
  const {start,end,duration}=gesture||{};
  if(!start||!end||![start.x,start.y,end.x,end.y,duration].every(Number.isFinite)||duration<40||duration>4000||end.y>=start.y-.08||[start.x,start.y,end.x,end.y].some(n=>n<0||n>1))throw Error('Flick upward from the dart to throw.');
  // The board centre is (.5,.36); distance and speed determine elevation.
  const lift=start.y-end.y,velocity=lift/(duration/1000);
  return {x:clamp((end.x-.5)*3.2+(end.x-start.x)*.35,-1.5,1.5),y:clamp((.48-lift)*3.3+(1.4-velocity)*.12,-1.5,1.5)};
}
export function arrowImpact(gesture){
  const {start,end}=gesture||{};
  if(!start||!end||![start.x,start.y,end.x,end.y].every(Number.isFinite))throw Error('Pull the bowstring back and release.');
  const pull=end.y-start.y;if(pull<.08||pull>.8)throw Error('Pull downward to draw the bow.');
  return {x:clamp((start.x-end.x)*4,-1.4,1.4),y:clamp((.32-pull)*3,-1.4,1.4)};
}
