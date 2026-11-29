import React,{useEffect,useLayoutEffect,useRef,useState} from 'react';
import {gameInfo} from '../functions/catalog.js';
import {ClassicBoard} from './ClassicBoard';
import {WordGame} from './WordGame';
import {ExtraGame} from './ExtraGames';
import {TwentyQuestions} from './TwentyQuestions';
import {useGameViewport} from './useGameViewport';

export function FitStage({children}){
  const frame=useRef(null),content=useRef(null),[size,setSize]=useState({scale:1,width:720,contentWidth:720,height:500});
  useLayoutEffect(()=>{
    const measure=()=>{const host=frame.current,node=content.current;if(!host||!node)return;const width=Math.max(1,Math.min(720,host.clientWidth-16));node.style.width=width+'px';const height=node.scrollHeight,contentWidth=Math.max(width,node.scrollWidth||width),scale=Math.max(0,Math.min(1,(host.clientWidth-16)/contentWidth,(host.clientHeight-16)/Math.max(1,height)));setSize(old=>old.width===width&&old.contentWidth===contentWidth&&old.height===height&&Math.abs(old.scale-scale)<.001?old:{width,contentWidth,height,scale});};
    let alive=true;const refresh=()=>{if(alive)measure();};measure();const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(refresh);observer?.observe(frame.current);observer?.observe(content.current);window.addEventListener('resize',refresh);globalThis.document?.fonts?.ready?.then(refresh);return()=>{alive=false;observer?.disconnect();window.removeEventListener('resize',refresh);};
  },[]);
  return <div className="fit-stage" ref={frame}><div className="fit-shell" style={{width:size.contentWidth*size.scale,height:size.height*size.scale}}><div ref={content} className="fit-content" style={{width:size.width,transform:`scale(${size.scale})`}}>{children}</div></div></div>;
}
export function GameRoom({match,uid,members,player,name,color,busy,onMove,onBack,onEnd,onRematch,chat,inactive}){
  const [help,setHelp]=useState(false),info=gameInfo(match.game),active=match.status==='active',endPending=active&&Boolean(match.endVotes?.length);
  useGameViewport();
  const status=endPending?match.endVotes.includes(uid)?'Waiting for your friend to answer the end request.':'Choose whether to end or continue.':active?['rps','scramble'].includes(match.game)?match.state.submitted.includes(uid)?'Choice locked. Waiting for your friend.':'Choose your move.':match.turn===uid?'Your turn':`${name(match.turn)} is playing`:match.status==='won'?`${name(match.winner)} wins!`:match.status==='draw'?'Draw!':'Match ended';
  return <section className={`game-room room-${match.game}`}><header className="room-header"><button className="room-back" onClick={onBack} aria-label="Back to games">‹</button><div><h1>{info.name}</h1><p role="status">{busy?'Saving move…':status}</p></div><div className="room-players">{members.map(member=><span key={member} style={{color:color(member)}}>{player(member)}</span>)}</div><button className="room-help" aria-label="Game rules" onClick={()=>setHelp(true)}>?</button></header><RoomStage conversation={match.game==='twenty'}>{match.game==='twenty'?<TwentyQuestions key={match.id} match={match} uid={uid} members={members} name={name} color={color} disabled={busy||inactive||help||endPending} onMove={onMove}/>:['four','tic'].includes(match.game)?<ClassicBoard match={match} uid={uid} color={color} name={name} busy={busy||inactive||help||endPending} onMove={onMove}/>:match.game==='wordguess'?<WordGame key={match.id} match={match} uid={uid} name={name} busy={busy||inactive||help||endPending} onMove={onMove}/>:<ExtraGame key={match.id} match={match} uid={uid} members={members} player={player} name={name} color={color} busy={busy||inactive||help||endPending} onMove={onMove}/>}</RoomStage><footer className="room-actions">{active?<><span>Move {match.moveNumber+1}</span><button className="room-end-button" disabled={busy||match.endVotes.includes(uid)} onClick={onEnd}>{match.endVotes.includes(uid)?'Waiting for agreement':match.endVotes.length?'Review end request':'End game'}</button></>:<><button className="button primary" disabled={busy} onClick={onRematch}>Rematch</button><button onClick={onBack}>Choose a game</button></>}</footer><div className="room-chat" role="region" aria-label="Main chat">{match.game==='twenty'&&<div className="room-chat-label">Main chat</div>}{chat}</div>{help&&<div className="modal-backdrop" onClick={()=>setHelp(false)}><section className="room-rules" role="dialog" aria-modal="true" aria-label="How to play" onClick={e=>e.stopPropagation()}><button className="close-button" onClick={()=>setHelp(false)} aria-label="Close rules">×</button><h2>{info.name}</h2><p>{info.rules}</p></section></div>}</section>;
}

function RoomStage({conversation,children}){return conversation?<div className="conversation-stage">{children}</div>:<FitStage>{children}</FitStage>;}
