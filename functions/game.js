export function newBoard(game){return Array(game==='four'?42:9).fill(null);}
export function applyMove(match,uid,position){
  if(match.status!=='active')throw new Error('This match has finished.');
  if(match.turn!==uid)throw new Error('It is not your turn.');
  const four=match.game==='four',cols=four?7:3,rows=four?6:3,board=[...match.board];
  if(!Number.isInteger(position)||position<0||position>=(four?7:9))throw new Error('Invalid position.');
  let index=position;
  if(four){index=-1;for(let row=rows-1;row>=0;row--)if(!board[row*cols+position]){index=row*cols+position;break;}}
  if(index<0||board[index])throw new Error('That position is full.');
  board[index]=uid;
  const row=Math.floor(index/cols),column=index%cols,need=four?4:3;
  for(const [dy,dx]of [[0,1],[1,0],[1,1],[1,-1]]){
    const before=[],after=[];
    for(const direction of [-1,1])for(let step=1;;step++){
      const y=row+dy*step*direction,x=column+dx*step*direction;
      if(y<0||y>=rows||x<0||x>=cols||board[y*cols+x]!==uid)break;
      (direction<0?before:after).push(y*cols+x);
    }
    const line=[...before.reverse(),index,...after];
    if(line.length>=need)return {board,status:'won',winner:uid,winningLine:line};
  }
  return {board,status:board.every(Boolean)?'draw':'active',winner:null,winningLine:[]};
}
