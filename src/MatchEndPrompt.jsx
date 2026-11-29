import React,{useEffect} from 'react';
import {gameInfo} from '../functions/catalog.js';

export function useEndMatchReturn(match,onReturn){
  useEffect(()=>{if(match?.status==='abandoned')onReturn();},[match?.id,match?.status]);
}

export function MatchEndPrompt({match,uid,name,busy,onRespond}){
  const requester=match?.status==='active'&&match.endVotes?.length===1?match.endVotes[0]:null;
  if(!requester||requester===uid)return null;
  const token=match.endRequestId||`legacy-${match.revision??match.moveNumber}`;
  function choose(accept){if(!busy)onRespond({matchId:match.id,endRequestId:token,accept});}
  return <div className="modal-backdrop end-request-backdrop"><section className="end-request-dialog" role="alertdialog" aria-modal="true" aria-labelledby="end-request-title" aria-describedby="end-request-description" onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();choose(false);}if(event.key==='Tab'){const buttons=[...event.currentTarget.querySelectorAll('button:not(:disabled)')];if(!buttons.length)return;const index=buttons.indexOf(event.target),next=event.shiftKey?(index+buttons.length-1)%buttons.length:(index+1)%buttons.length;event.preventDefault();buttons[next].focus();}}}><span className="end-request-icon" aria-hidden="true">?</span><h2 id="end-request-title">End this match?</h2><p id="end-request-description">{name(requester)} wants to end {gameInfo(match.game)?.name||'the match'}. End it for both of you, or continue playing.</p><div className="end-request-options"><button className="button secondary" autoFocus disabled={busy} onClick={()=>choose(false)}>Continue playing</button><button className="button primary" disabled={busy} onClick={()=>choose(true)}>End match</button></div><small>No points are awarded for ending a match</small></section></div>;
}
