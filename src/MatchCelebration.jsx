import React,{useState} from 'react';
import {Trophy,Sparkles} from 'lucide-react';
import {Avatar} from './ProfileSettings';

export function MatchCelebration({match,name,color,onGames,onRematch,busy}){
  const [dismissed,setDismissed]=useState(null);
  if(!['won','draw'].includes(match.status)||dismissed===match.id)return null;
  const won=match.status==='won',winner=won?match.winner:null;
  return <div className="match-celebration" role="dialog" aria-modal="true" aria-labelledby="celebration-title" style={{'--winner-color':winner?color(winner):'#80b59c'}}>
    <div className="victory-rays" aria-hidden="true"/>
    <div className="victory-confetti" aria-hidden="true">{Array.from({length:24},(_,i)=><i key={i} style={{'--i':i,'--x':`${(i*43)%100}%`,'--delay':`${-(i%7)*.35}s`}}/>)}</div>
    <section className="victory-content"><div className="victory-crown">{won?<Trophy size={54}/>:<Sparkles size={54}/>}</div>{winner&&<Avatar uid={winner} name={name(winner)} color={color(winner)}/>}
      <h1 id="celebration-title">{won?<><span>{name(winner)}</span> wins!</>:'A draw!'}</h1>
      <div className="victory-actions"><button className="button primary" disabled={busy} autoFocus onClick={onRematch}>Play again</button><button className="button secondary" onClick={onGames}>Games</button><button className="victory-dismiss" onClick={()=>setDismissed(match.id)}>View board</button></div>
    </section>
  </div>;
}
