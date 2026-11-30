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
  const info=gameInfo(match.game),active=match.status==='active',votes=match.endVotes||[],endPending=active&&Boolean(votes.length),disabled=busy||inactive||endPending;
  useGameViewport();
  return <section className={`game-room room-${match.game}`}><header className="room-header"><button className="room-back" onClick={onBack} aria-label="Back to games">‹</button><h1>{info.name}</h1>{active&&<button className="room-end-button" disabled={busy||votes.includes(uid)} onClick={onEnd}>{votes.includes(uid)?'Requested':'End game'}</button>}</header>
    <RoomStage conversation={match.game==='twenty'}>{match.game==='twenty'?<TwentyQuestions key={match.id} match={match} uid={uid} members={members} name={name} color={color} disabled={disabled} onMove={onMove}/>:['four','tic'].includes(match.game)?<ClassicBoard match={match} uid={uid} color={color} name={name} busy={disabled} onMove={onMove}/>:match.game==='wordguess'?<WordGame key={match.id} match={match} uid={uid} name={name} busy={disabled} onMove={onMove}/>:<ExtraGame key={match.id} match={match} uid={uid} members={members} player={player} name={name} color={color} busy={disabled} onMove={onMove}/>}</RoomStage>
    {!active&&<footer className="room-actions"><button className="button primary" disabled={busy} onClick={onRematch}>Rematch</button><button onClick={onBack}>Choose a game</button></footer>}
    <div className="room-chat" role="region" aria-label="Main chat">{chat}</div>
  </section>;
}

function RoomStage({conversation,children}){return conversation?<div className="conversation-stage">{children}</div>:<FitStage>{children}</FitStage>;}
