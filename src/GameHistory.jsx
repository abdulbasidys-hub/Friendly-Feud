import React,{useEffect,useState} from 'react';
import {ChevronLeft,ChevronRight,History} from 'lucide-react';
import {collection,query,orderBy,limit,startAfter,getDocs,db} from './api';
import {games,gameInfo} from '../functions/catalog';

const SPACE='spaces/our-space';
export function GameHistory({members,name,onBack,onOpen}){
  const [rows,setRows]=useState([]),[cursor,setCursor]=useState(null),[more,setMore]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[filter,setFilter]=useState('all');
  async function load(fresh=false){setBusy(true);setError('');try{
    const snapshot=await getDocs(query(collection(db,SPACE+'/matches'),orderBy('finishedAt','desc'),orderBy('__name__','desc'),...(fresh||!cursor?[]:[startAfter(cursor.finishedAt,cursor.id)]),limit(20)));
    const values=snapshot.docs.map(doc=>({...doc.data(),id:doc.id}));setRows(current=>fresh?values:[...new Map([...current,...values].map(row=>[row.id,row])).values()]);setCursor(values.at(-1));setMore(values.length===20);
  }catch(error){setError(error.message);}finally{setBusy(false);}}
  useEffect(()=>{load(true);},[]);
  const visible=rows.filter(row=>row.status!=='active'&&(filter==='all'||row.game===filter));
  return <section className="game-history"><button className="text-button" onClick={onBack}><ChevronLeft size={17}/>Games</button><header><h1><History size={23}/>Game history</h1><select aria-label="Filter game history" value={filter} onChange={event=>setFilter(event.target.value)}><option value="all">All games</option>{games.map(game=><option key={game.id} value={game.id}>{game.name}</option>)}</select></header>{error&&<p role="alert">{error}</p>}{!visible.length&&!busy&&<p className="muted">No saved games</p>}{visible.map(match=><button key={match.id} className="saved-game-link" onClick={()=>onOpen(match)}><span>{gameInfo(match.game)?.name||match.game}</span><ChevronRight size={19}/></button>)}{(more||error)&&<button className="button secondary" disabled={busy} onClick={()=>load(Boolean(error))}>{busy?'Loading…':error?'Try again':'Earlier games'}</button>}</section>;
}

export function SavedGameDetails({match,members,name}){
  const state=match.state||{},[attempts,setAttempts]=useState(null),[error,setError]=useState('');
  useEffect(()=>{if(match.game!=='hunt')return;let alive=true;getDocs(query(collection(db,`${SPACE}/matches/${match.id}/attempts`),orderBy('createdAt','asc'))).then(snapshot=>{if(alive)setAttempts(snapshot.docs.map(doc=>doc.data()));}).catch(error=>{if(alive)setError(error.message);});return()=>{alive=false;};},[match.id,match.game]);
  if(match.game==='wordguess')return <div className="saved-details">{state.answer&&<h3>Word: {state.answer.toUpperCase()}</h3>}<p>{name(members.find(uid=>uid!==state.chooser))}: {match.winner&&match.winner!==state.chooser?'Guessed correctly':match.status==='abandoned'?'Unfinished':'Did not guess the word'}</p><ul>{(state.guesses||[]).map((guess,index)=><li key={index}><strong>{guess.word.toUpperCase()}</strong><div className="saved-letter-feedback">{[...guess.word].map((letter,position)=><span key={position} className={guess.feedback?.[position]||'absent'} aria-label={`${letter}: ${guess.feedback?.[position]==='correct'?'right place':guess.feedback?.[position]==='present'?'wrong place':'not in word'}`}>{letter.toUpperCase()}</span>)}</div><span className={Boolean(guess.feedback?.length&&guess.feedback.every(value=>value==='correct'))?'attempt-correct':'attempt-incorrect'}>{Boolean(guess.feedback?.length&&guess.feedback.every(value=>value==='correct'))?'Correct':'Incorrect'}</span></li>)}</ul></div>;
  if(match.game==='scramble')return <div className="saved-details">{(state.history||(state.lastRound?[state.lastRound]:[])).map(round=><section className="saved-round" key={round.round}><h3>Round {round.round}: {round.word.toUpperCase()}</h3>{members.map(uid=><p key={uid}><strong>{name(uid)}</strong>: {Object.hasOwn(round.answers||{},uid)?round.answers[uid]||'Passed':'No answer'} <span className={round.answers?.[uid]===round.word?'attempt-correct':'attempt-incorrect'}>{!Object.hasOwn(round.answers||{},uid)?'No answer':round.answers?.[uid]===round.word?'Correct':'Incorrect'}</span></p>)}</section>)}</div>;
  if(match.game==='hunt'){
    const entries=attempts?.length?attempts:(state.found||[]).map(item=>({...item,correct:true}));
    return <div className="saved-details">{error&&<p role="alert">{error}</p>}{members.map(uid=><section className="saved-round" key={uid}><h3>{name(uid)} · {state.points?.[uid]||0} points</h3><ul>{entries.filter(item=>item.uid===uid).map((item,index)=><li key={index}><strong>{item.word.toUpperCase()}</strong><span className={item.correct?'attempt-correct':'attempt-incorrect'}>{item.correct?`Correct · +${item.score||0}`:'Incorrect'}</span></li>)}</ul>{!entries.some(item=>item.uid===uid)&&<p>No words submitted</p>}</section>)}</div>;
  }
  if(match.game==='rps')return <div className="saved-details">{state.finalChoices&&<section className="saved-round"><h3>Final choices</h3>{members.map(uid=><p key={uid}>{name(uid)}: {state.finalChoices[uid]||'No choice'}</p>)}</section>}{(state.history||(state.lastRound?[state.lastRound]:[])).map(round=><section className="saved-round" key={round.round}><h3>Round {round.round}</h3>{members.map(uid=><p key={uid}>{name(uid)}: {round.choices?.[uid]||'No choice'}</p>)}<strong>{round.winner?`${name(round.winner)} won`:'Draw'}</strong></section>)}</div>;
  if(match.game==='twenty')return <div className="saved-details">{state.answer&&<h3>Answer: {state.answer}</h3>}{(state.history||[]).map((item,index)=><section key={index} className="saved-round"><p>{item.question}</p><strong>{item.answer}</strong></section>)}</div>;
  return <div className="saved-details">{members.map(uid=><p key={uid}>{name(uid)}: {state.points?.[uid]??state.roundWins?.[uid]??state.remaining?.[uid]??(match.winner===uid?'Won':match.status==='draw'?'Draw':'—')}</p>)}</div>;
}
