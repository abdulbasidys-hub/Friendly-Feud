import React from 'react';
import {X,Circle} from 'lucide-react';
import {gameInfo} from '../functions/catalog.js';
import {GameThumbnail} from './GameThumbnail';
export function MiniBoard({game='four'}) {return <div aria-hidden="true" className={`mini-board ${game}`}>{Array.from({length:game==='four'?28:9},(_,i)=><span key={i} className={game==='four'?(['a','b','','a','','b',''][i%7+(Math.floor(i/7)%2)] || ''):''}>{game==='tic' && (i===0||i===4||i===8?<X/>:i===1||i===3?<Circle/>:null)}</span>)}</div>;}
export function GameCard({game,busy,onStart}){const info=gameInfo(game);return <article className={`game-card ${game}`}><button type="button" disabled={busy} className="game-card-launch" aria-label={`Play ${info.name}`} onClick={onStart}/><div className="game-visual">{['four','tic'].includes(game)?<MiniBoard game={game}/>:<GameThumbnail game={game}/>}</div><div className="game-info"><div><h3>{info.name}</h3></div></div></article>;}
