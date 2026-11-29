import React from 'react';
export function ScoreResetRequest({pair,uid,name,busy,onRespond}){
  const request=pair?.scoreReset;
  if(!request||request.requestedBy===uid)return null;
  return <div className="modal-backdrop end-request-backdrop"><section className="end-request-dialog" role="alertdialog" aria-modal="true" aria-labelledby="score-reset-title"><h2 id="score-reset-title">Reset the scoreboard?</h2><p>{name(request.requestedBy)} wants to reset all wins, draws and game scores to zero and start a new score history</p><div className="end-request-options"><button className="button secondary" autoFocus disabled={busy} onClick={()=>onRespond({resetId:request.id,accept:false})}>Keep scores</button><button className="button primary" disabled={busy} onClick={()=>onRespond({resetId:request.id,accept:true})}>Reset scores</button></div></section></div>;
}
