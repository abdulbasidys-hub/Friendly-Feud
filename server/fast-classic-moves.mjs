import {recordMatchFrame} from '../functions/match-history.js';
import {queueNotification} from '../functions/notification-events.js';
import {applyMove} from '../functions/game.js';
const validId=value=>typeof value==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(value);
const packet=(match,id)=>Object.fromEntries(Object.entries({...match,id}).filter(([key])=>['id','game','starter','turn','board','state','moveNumber','lastActor','revision','status','winner','winningLine','endVotes'].includes(key)));

// The cache supplies an exact Firestore document version. The atomic commit
// succeeds only if that version still exists; conflicts use the transaction path.
export function createFastClassicMoves({db,root,space,readSnapshot,confirmSnapshot,stamp}){
  const receipts=new Map();
  return async function tryMove(data,uid){
    if(!validId(data.matchId)||!validId(data.requestId))return null;
    const receiptKey=`${uid}:${data.requestId}`,path=`${space}/matches/${data.matchId}`,saved=receipts.get(receiptKey);
    if(saved?.match.id===data.matchId){const current=readSnapshot(path)?.data();return {...saved,match:current?packet(current,data.matchId):saved.match};}
    const matchSnapshot=readSnapshot(path),pairSnapshot=readSnapshot(space),match=matchSnapshot?.data(),pair=pairSnapshot?.data();
    if(!matchSnapshot?.updateTime||!pairSnapshot?.updateTime||!match||!pair||(!['four','tic'].includes(match.game)||match.endVotes?.length)||pair.activeMatch!==data.matchId||match.moveNumber!==data.moveNumber)return null;
    const result=applyMove(match,uid,data.position),update={...result,moveNumber:match.moveNumber+1,lastActor:uid,revision:(match.revision??match.moveNumber)+1,turn:pair.members.find(member=>member!==uid)};
    const ref=db.doc(path),batch=db.batch();let pairChanges;
    if(result.status!=='active'){
      update.finishedAt=stamp();const totals=structuredClone(pair.totals);
      if(result.winner){totals[result.winner].wins++;totals[result.winner][match.game]=(totals[result.winner][match.game]||0)+1;}else for(const member of pair.members)totals[member].draws++;
      pairChanges={activeMatch:null,lastMatch:data.matchId,lastStarter:match.starter,matchRevision:(pair.matchRevision||0)+1,totals};
    }
    batch.update(ref,update,{lastUpdateTime:matchSnapshot.updateTime});
    batch.create(root.collection('requests').doc(data.requestId),{ok:true,notificationId:'move-'+data.matchId+'-'+update.moveNumber});
    if(pairChanges){batch.update(root,pairChanges,{lastUpdateTime:pairSnapshot.updateTime});batch.create(root.collection('results').doc(data.matchId),{scoreEpoch:pair.scoreEpoch||0,game:match.game,status:result.status,winner:result.winner,finishedAt:stamp()});}
    const notificationId=queueNotification(batch,root,pair,uid,{type:'move',id:data.matchId+'-'+update.moveNumber,matchId:data.matchId,game:match.game,turn:update.turn,status:update.status},stamp);
    recordMatchFrame(batch,root,data.matchId,{...match,...update},stamp);
    let writes;try{writes=await batch.commit();}catch(error){if([6,9,10,'already-exists','failed-precondition','aborted'].includes(error.code))return null;throw error;}
    const confirmed={...match,...update,...(update.finishedAt?{finishedAt:writes[0].writeTime}:{})},response={ok:true,notificationId,match:packet(confirmed,data.matchId),...(pairChanges?{pairChanges}:{})};
    confirmSnapshot(path,confirmed,writes[0].writeTime);if(pairChanges)confirmSnapshot(space,{...pair,...pairChanges},writes[0].writeTime);
    receipts.set(receiptKey,response);if(receipts.size>128)receipts.delete(receipts.keys().next().value);
    return response;
  };
}
