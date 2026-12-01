import React,{useState,useRef} from 'react';
import {X,Circle} from 'lucide-react';
import {applyMove} from '../functions/game.js';
import {playSound,markLocalMove,consumeLocalMove} from './sound';
export function ClassicBoard({match,uid,color,name,busy,onMove}){
  const [pending,setPending]=useState(null),locked=useRef(false),boardRef=useRef(null),four=match.game==='four';
  const preview=Boolean(pending)&&pending.id===match.id&&pending?.base===match.moveNumber&&match.status==='active',board=preview?pending.board:match.board,enabled=!busy&&!pending&&match.status==='active'&&match.turn===uid;
  async function play(position){if(locked.current||!enabled)return;let next;try{next=applyMove(match,uid,position);}catch{return;}locked.current=true;setPending({id:match.id,base:match.moveNumber,board:next.board});markLocalMove(match.id,match.moveNumber+1);playSound(four?'drop':'move');try{const result=await onMove(position);if(!result?.ok)consumeLocalMove(match.id,match.moveNumber+1);}finally{locked.current=false;setPending(null);}}
  function highlight(event){const column=event.target.closest?.('[data-column]')?.dataset.column;if(four&&column!==undefined&&boardRef.current)boardRef.current.dataset.hoverColumn=column;}
  return <><div ref={boardRef} className={`board ${match.game} colorful-board ${preview?'saving-move':''}`} style={{'--active-disc':color(match.turn)}} aria-busy={Boolean(pending)} onPointerMove={highlight} onFocusCapture={highlight} onPointerLeave={()=>{if(boardRef.current)delete boardRef.current.dataset.hoverColumn;}}><div className="board-cells">{board.map((owner,index)=>{
    const column=index%7,disabled=!enabled||(four?Boolean(board[column]):Boolean(owner));
    return <button key={index} data-column={four?column:undefined} type="button" tabIndex={four&&index>=7?-1:0} disabled={disabled} style={{'--piece-color':owner?color(owner):undefined}} className={`${owner?'occupied':''} ${match.winningLine.includes(index)?'winning':''}`} aria-label={four?`Drop a disc in column ${column+1}; slot ${Math.floor(index/7)+1} ${owner?'occupied by '+name(owner):'empty'}`:`Row ${Math.floor(index/3)+1}, column ${index%3+1}: ${owner?name(owner):'empty'}`} onClick={()=>play(four?column:index)}>{owner&&(four?<span className="playing-disc"/>:<span className="tic-mark">{owner===match.starter?<X strokeWidth={3}/>:<Circle strokeWidth={3}/>}</span>)}</button>;
  })}</div></div><p className="board-instruction" role="status">{pending?'Saving your move…':four?'Tap any slot in a column to drop your disc.':'Tap an empty square to play.'}</p></>;
}
