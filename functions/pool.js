const W=800,H=400,R=10,POCKET=23;
const pockets=[[0,0],[W/2,0],[W,0],[0,H],[W/2,H],[W,H]];
export function rack(){const balls=[{id:0,x:200,y:200}];const ids=[1,9,2,10,8,3,4,11,5,12,6,13,7,14,15];let i=0;for(let row=0;row<5;row++)for(let j=0;j<=row;j++)balls.push({id:ids[i++],x:510+row*18,y:200+(j-row/2)*21});return balls;}
export function simulateShot(balls,angle,power){
  const moving=balls.map(b=>({...b,vx:0,vy:0})),cue=moving.find(b=>b.id===0),potted=[],frames=[];
  if(!cue)throw Error('The cue ball is missing.');
  cue.vx=Math.cos(angle)*power*18;cue.vy=Math.sin(angle)*power*18;
  let firstContact=null,rail=false;
  for(let step=0;step<1600;step++){
    for(const b of moving){if(b.potted)continue;b.x+=b.vx*.5;b.y+=b.vy*.5;
      if(pockets.some(([x,y])=>Math.hypot(b.x-x,b.y-y)<POCKET)){b.potted=true;potted.push(b.id);b.vx=b.vy=0;continue;}
      if(b.x<R){b.x=R;b.vx=Math.abs(b.vx)*.88;rail=true;}if(b.x>W-R){b.x=W-R;b.vx=-Math.abs(b.vx)*.88;rail=true;}
      if(b.y<R){b.y=R;b.vy=Math.abs(b.vy)*.88;rail=true;}if(b.y>H-R){b.y=H-R;b.vy=-Math.abs(b.vy)*.88;rail=true;}
      b.vx*=.992;b.vy*=.992;
    }
    for(let i=0;i<moving.length;i++)for(let j=i+1;j<moving.length;j++){
      const a=moving[i],b=moving[j];if(a.potted||b.potted)continue;const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);if(d>=R*2||d===0)continue;
      const nx=dx/d,ny=dy/d,overlap=(R*2-d)/2+.001;a.x-=nx*overlap;a.y-=ny*overlap;b.x+=nx*overlap;b.y+=ny*overlap;
      const impulse=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;if(impulse>0){a.vx-=impulse*nx;a.vy-=impulse*ny;b.vx+=impulse*nx;b.vy+=impulse*ny;if(firstContact===null&&(a.id===0||b.id===0))firstContact=a.id===0?b.id:a.id;}
    }
    if(step%16===0)frames.push({balls:moving.filter(b=>!b.potted).map(({id,x,y})=>({id,x:Math.round(x*10)/10,y:Math.round(y*10)/10}))});
    if(moving.every(b=>b.potted||Math.hypot(b.vx,b.vy)<.055))break;
  }
  return {balls:moving.filter(b=>!b.potted).map(({id,x,y})=>({id,x:Math.round(x*10)/10,y:Math.round(y*10)/10})),potted,firstContact,rail,frames};
}
export function poolMove(match,uid,move,members){
  const other=members.find(m=>m!==uid),state=structuredClone(match.state),group=state.groups[uid],remaining=state.balls.filter(b=>group==='solids'?b.id>=1&&b.id<=7:group==='stripes'?b.id>=9:false);
  if(move.type==='place'){
    if(state.ballInHand!==uid)throw Error('You do not have ball in hand.');
    if(!Number.isFinite(move.x)||!Number.isFinite(move.y)||move.x<30||move.x>770||move.y<30||move.y>370||state.balls.some(b=>b.id!==0&&Math.hypot(b.x-move.x,b.y-move.y)<22))throw Error('Place the cue ball on a clear part of the table.');
    state.balls=state.balls.filter(b=>b.id!==0);state.balls.unshift({id:0,x:move.x,y:move.y});state.ballInHand=null;state.lastShot=null;return {state,turn:uid,status:'active',winner:null,winningLine:[]};
  }
  if(move.type!=='shoot'||state.ballInHand)throw Error('Place the cue ball before shooting.');
  if(!Number.isFinite(move.angle)||!Number.isFinite(move.power)||move.power<.1||move.power>1)throw Error('Choose valid shot power.');
  const shot=simulateShot(state.balls,move.angle,move.power),scratch=shot.potted.includes(0),eight=shot.potted.includes(8),wrongContact=shot.firstContact===null||(group&&remaining.length>0&&(group==='solids'?shot.firstContact<1||shot.firstContact>7:shot.firstContact<9))||(group&&remaining.length===0&&shot.firstContact!==8)||(!group&&shot.firstContact===8);
  const foul=scratch||wrongContact||(!shot.rail&&!shot.potted.length);
  state.balls=shot.balls;state.potted.push(...shot.potted.filter(id=>id!==0));state.lastShot={frames:shot.frames,potted:shot.potted,foul};
  if(eight){const legal=Boolean(group)&&remaining.length===0&&!foul;return {state,status:'won',winner:legal?uid:other,winningLine:[],turn:other};}
  if(!group&&!foul){const first=shot.potted.find(id=>id!==0&&id!==8);if(first){state.groups[uid]=first<8?'solids':'stripes';state.groups[other]=first<8?'stripes':'solids';}}
  const ownPot=shot.potted.some(id=>state.groups[uid]==='solids'?id>=1&&id<=7:state.groups[uid]==='stripes'&&id>=9);
  if(foul){state.ballInHand=other;if(scratch)state.balls.unshift({id:0,x:160,y:200});}
  return {state,status:'active',winner:null,winningLine:[],turn:!foul&&ownPot?uid:other};
}
