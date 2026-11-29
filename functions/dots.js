// Size counts boxes: N by N boxes use (N+1) by (N+1) dots.
// Derive missing size to preserve existing 3 by 3 saved boards.
export function dotsSize(state){return state.size??Math.sqrt(state.boxes.length);}
export function createDotEdges(size=3){
  const step=270/size,horizontal=size*(size+1);
  return [...Array.from({length:horizontal},(_,id)=>({id,x1:30+id%size*step,y1:30+Math.floor(id/size)*step,x2:30+(id%size+1)*step,y2:30+Math.floor(id/size)*step})),...Array.from({length:horizontal},(_,n)=>({id:n+horizontal,x1:30+n%(size+1)*step,y1:30+Math.floor(n/(size+1))*step,x2:30+n%(size+1)*step,y2:30+(Math.floor(n/(size+1))+1)*step}))];
}
export const dotEdges=createDotEdges(3);
export function nearestDotEdge(x,y,size=3){let best=null,distance=Infinity;for(const edge of createDotEdges(size)){const dx=edge.x2-edge.x1,dy=edge.y2-edge.y1,t=Math.max(0,Math.min(1,((x-edge.x1)*dx+(y-edge.y1)*dy)/(dx*dx+dy*dy))),d=Math.hypot(x-edge.x1-t*dx,y-edge.y1-t*dy);if(d<distance){best=edge.id;distance=d;}}return best;}
export function claimDotLine(source,uid,edge){
  const state=structuredClone(source),size=dotsSize(state),horizontal=size*(size+1);
  if(!Number.isInteger(edge)||edge<0||edge>=2*horizontal||state.edges[edge])throw Error('Choose an empty line.');
  state.edges[edge]=uid;let gained=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const box=y*size+x;
    if(!state.boxes[box]&&[y*size+x,(y+1)*size+x,horizontal+y*(size+1)+x,horizontal+y*(size+1)+x+1].every(i=>state.edges[i])){state.boxes[box]=uid;state.points[uid]++;gained++;}
  }
  return {state,gained};
}
