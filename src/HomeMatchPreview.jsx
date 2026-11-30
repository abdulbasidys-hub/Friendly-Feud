import React from 'react';
import {Gamepad2,ArrowUpRight,X,Circle} from 'lucide-react';
import {gameInfo} from '../functions/catalog';

export function HomeMatchPreview({match,uid,name,color,onJoin,onGames}){
  if(!match||match.status!=='active')return <button className="home-pick-game" onClick={onGames}><Gamepad2 size={22}/><strong>Choose a game</strong><ArrowUpRight size={18}/></button>;
  const info=gameInfo(match.game),classic=['four','tic'].includes(match.game);
  const parallel=['rps','scramble','hunt'].includes(match.game),status=parallel?'Jump back in':match.turn===uid?'Your move':`${name(match.turn)} is playing`;
  return <section className="home-playing"><h2><span/>Now playing</h2><button className="home-current-game" aria-label={`Join ${info.name}`} onClick={onJoin}>
    {classic?<div className={`home-live-board ${match.game}`} aria-hidden="true">{match.board.map((owner,index)=><span key={index} style={owner?{backgroundColor:match.game==='four'?color(owner):undefined,color:color(owner)}:undefined}>{owner&&match.game==='tic'&&(owner===match.starter?<X/>:<Circle/>)}</span>)}</div>:<span className="home-game-icon"><Gamepad2 size={30}/></span>}
    <span className="home-match-info"><strong>{info.name}</strong><span>{status}</span></span><ArrowUpRight size={22}/>
  </button></section>;
}
