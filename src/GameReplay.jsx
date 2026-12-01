import React,{useEffect,useMemo,useState} from 'react';
import {ChevronLeft,ChevronRight,X} from 'lucide-react';
import {GameRoom} from './GameRoom';
import {SavedGameDetails} from './GameHistory';
import {collection,query,orderBy,limit,startAfter,getDocs,db} from './api';
import {gameInfo} from '../functions/catalog';

export function GameReplay({match,uid,members,name,color,player,onBack}){
  const [frames,setFrames]=useState([]),[step,setStep]=useState(null),[dataOpen,setDataOpen]=useState(false),[error,setError]=useState('');
  useEffect(()=>{let alive=true;setFrames([]);setStep(null);setError('');(async()=>{
    const all=[];let cursor;
    while(alive){
      const page=await getDocs(query(collection(db,`spaces/our-space/matches/${match.id}/timeline`),orderBy('__name__','asc'),...(cursor?[startAfter(cursor)]:[]),limit(100)));
      all.push(...page.docs.map(doc=>({...doc.data(),id:doc.id})));if(page.size<100)break;cursor=page.docs.at(-1).id;
    }
    if(alive)setFrames(all);
  })().catch(error=>{if(alive)setError(error.message);});return()=>{alive=false;};},[match.id]);
  const snapshots=useMemo(()=>{
    const saved=frames.map(item=>item.frame).filter(Boolean);
    if(!saved.length||saved.at(-1).revision!==match.revision||saved.at(-1).status!==match.status)saved.push(match);
    return saved;
  },[frames,match]);
  const index=step===null?snapshots.length-1:Math.min(step,snapshots.length-1),current=snapshots[index]||match;
  const result=match.status==='abandoned'?'Match ended':match.winner?`${name(match.winner)} won`:'Draw';
  return <><GameRoom match={current} uid={uid} members={members} player={player} name={name} color={color} readOnly replayAnswer={match.state?.answer} replayTime={frames[index]?.createdAt?.toMillis?.()??match.finishedAt?.toMillis?.()} onBack={onBack} onMove={async()=>({ok:false})} chat={<div className="replay-controls"><div className="replay-result"><strong>{result}</strong><button onClick={()=>setDataOpen(true)}>Hints &amp; game data</button></div>{snapshots.length>1&&<div className="replay-timeline"><button aria-label="Previous saved move" disabled={index===0} onClick={()=>setStep(index-1)}><ChevronLeft size={18}/></button><input type="range" aria-label="Saved game timeline" min="0" max={snapshots.length-1} value={index} onChange={event=>setStep(Number(event.target.value))}/><span>{index+1} / {snapshots.length}</span><button aria-label="Next saved move" disabled={index===snapshots.length-1} onClick={()=>setStep(index+1)}><ChevronRight size={18}/></button></div>}{error&&<p role="alert">{error}</p>}</div>}/>{dataOpen&&<div className="replay-data-backdrop"><section className="replay-data" role="dialog" aria-modal="true" aria-label="Hints and saved game data"><header><h2>Hints &amp; game data</h2><button aria-label="Close game data" onClick={()=>setDataOpen(false)}><X size={21}/></button></header><div className="replay-data-scroll"><p className="replay-rules">{gameInfo(match.game)?.rules}</p><SavedGameDetails match={match} members={members} name={name}/></div></section></div>}</>;
}
