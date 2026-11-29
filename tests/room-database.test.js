import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {openRoomDatabase} from '../server/room-database.mjs';
import {createActions} from '../functions/actions.js';
import {games} from '../functions/catalog.js';
const members=['a','b'],space='spaces/our-space';
function fakeCloud(){const rows=new Map([[space,{members,profiles:{a:{name:'A'},b:{name:'B'}},activeMatch:null,totals:{a:{wins:0,draws:0},b:{wins:0,draws:0}}}]]);let blocked=true;const doc=p=>({path:p,get:async()=>({exists:rows.has(p),ref:doc(p),data:()=>rows.get(p)}),collection:()=>({get:async()=>({docs:[]})})});return {rows,doc,collectionGroup:()=>({get:async()=>({docs:[]})}),unblock(){blocked=false;},batch(){const ops=[];return {set(ref,data){ops.push(()=>rows.set(ref.path,data));},delete(ref){ops.push(()=>rows.delete(ref.path));},async commit(){if(blocked)throw Error('Cloud offline');ops.forEach(op=>op());}};}};}
test('durable local transactions and live events do not wait for Firestore, then replay the outbox after restart',async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),'friendly-room-')),cloud=fakeCloud();let db;
  try{
    db=await openRoomDatabase({cloud,directory,projectId:'test'});const actions=createActions(db,()=>db.serverTimestamp(),{members});const invoke=(name,uid,data)=>actions[name]({auth:{uid},data});
    let event;const stop=db.doc(space).onSnapshot(value=>{event=value.data();});
    const started=performance.now(),game=await invoke('startMatch','a',{game:'four',requestId:'start'});assert.ok(performance.now()-started<200,'Local durable save unexpectedly waited for the network');
    const requests=await Promise.allSettled([invoke('makeMove','a',{matchId:game.id,moveNumber:0,position:0,requestId:'move1'}),invoke('makeMove','a',{matchId:game.id,moveNumber:0,position:1,requestId:'move2'})]);assert.equal(requests.filter(r=>r.status==='fulfilled').length,1);assert.equal(event.activeMatch,game.id);assert.ok(db.pending()>=2);assert.equal(cloud.rows.get(space).activeMatch,null);stop();
    await db.close();cloud.unblock();db=await openRoomDatabase({cloud,directory,projectId:'test'});assert.equal((await db.doc(`${space}/matches/${game.id}`).get()).data().board[35],'a');await db.flush();assert.equal(db.pending(),0);assert.equal(cloud.rows.get(`${space}/matches/${game.id}`).moveNumber,1);
  }finally{await db?.close();await rm(directory,{recursive:true,force:true});}
});
test('creator can delegate word setting; only the setter can privately read the answer before the game ends',async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),'friendly-secret-')),cloud=fakeCloud();cloud.unblock();let db;
  try{db=await openRoomDatabase({cloud,directory,projectId:'secret'});await db.doc(space).update({lastStarter:'a'});const actions=createActions(db,()=>db.serverTimestamp(),{members}),call=(name,uid,data)=>actions[name]({auth:{uid},data});let game=await call('startMatch','a',{game:'wordguess',requestId:'start'});assert.equal(game.match.starter,'b');assert.equal(game.match.turn,'a');assert.equal(game.match.state.chooser,'a');let move=await call('makeMove','a',{matchId:game.id,moveNumber:0,requestId:'delegate',position:{type:'delegate'}});assert.equal(move.match.state.chooser,'b');await assert.rejects(call('makeMove','b',{matchId:game.id,moveNumber:1,requestId:'delegate-again',position:{type:'delegate'}}));move=await call('makeMove','b',{matchId:game.id,moveNumber:1,requestId:'choose',position:{type:'choose',word:'APPLE'}});assert.equal(JSON.stringify(move.match).includes('APPLE'),false);assert.deepEqual(await call('readPrivateGame','b',{matchId:game.id}),{word:'APPLE'});await assert.rejects(call('readPrivateGame','a',{matchId:game.id}),error=>error.code==='permission-denied');move=await call('makeMove','a',{matchId:game.id,moveNumber:2,requestId:'guess',position:{type:'guess',word:'APPLE'}});assert.equal(move.match.winner,'a');assert.deepEqual(await call('readPrivateGame','a',{matchId:game.id}),{word:'APPLE'});await db.flush();}finally{await db?.close();await rm(directory,{recursive:true,force:true});}
});

test('all eleven games let the other player continue or end, reject stale answers, and preserve scores',async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),'friendly-end-')),cloud=fakeCloud();cloud.unblock();let db;
  try{
    db=await openRoomDatabase({cloud,directory,projectId:'end'});const actions=createActions(db,()=>db.serverTimestamp(),{members}),call=(name,uid,data)=>actions[name]({auth:{uid},data});
    for(const {id:game}of games){
      const started=await call('startMatch','a',{game,requestId:'start-'+game}),matchId=started.id;
      const requested=await call('endMatch','a',{matchId,requestId:'end-first-'+game});assert.deepEqual(requested.match.endVotes,['a']);assert.equal(requested.match.status,'active');
      const token=requested.match.endRequestId;
      await assert.rejects(call('respondEndMatch','a',{matchId,endRequestId:token,accept:true}),/other player/);
      await assert.rejects(call('respondEndMatch','b',{matchId,endRequestId:'old',accept:true}),/no longer pending/);
      await assert.rejects(call('respondEndMatch','b',{matchId,endRequestId:token,accept:'yes'}),/Choose/);
      await assert.rejects(call('makeMove','a',{matchId,moveNumber:0,requestId:'blocked-'+game,position:0}),/end-match request/);
      const continued=await call('respondEndMatch','b',{matchId,endRequestId:token,accept:false,requestId:'continue-'+game});assert.deepEqual(continued.match.endVotes,[]);assert.equal(continued.match.status,'active');assert.equal((await db.doc(space).get()).data().activeMatch,matchId);
      // Retrying an old proposal must not open a fresh popup after Continue.
      await call('endMatch','a',{matchId,requestId:'end-first-'+game});assert.deepEqual((await db.doc(`${space}/matches/${matchId}`).get()).data().endVotes,[]);
      const second=await call('endMatch','b',{matchId,requestId:'end-second-'+game});
      await assert.rejects(call('respondEndMatch','a',{matchId,endRequestId:token,accept:true}),/no longer pending/);
      const data={matchId,endRequestId:second.match.endRequestId,accept:true,requestId:'accept-'+game};const ended=await call('respondEndMatch','a',data);assert.equal(ended.match.status,'abandoned');assert.equal(ended.pairChanges.activeMatch,null);
      await call('respondEndMatch','a',data);assert.equal((await db.doc(`${space}/results/${matchId}`).get()).data().status,'abandoned');assert.equal((await db.doc(`${space}/gameSecrets/${matchId}`).get()).exists,false);
    }
    const pair=(await db.doc(space).get()).data();assert.deepEqual(pair.totals,{a:{wins:0,draws:0},b:{wins:0,draws:0}});assert.equal((await db.collection(space+'/results').get()).size,11);await db.flush();
  }finally{await db?.close();await rm(directory,{recursive:true,force:true});}
});

test('scoreboard reset needs the other player, preserves rejected scores and starts a new score epoch once',async()=>{
  const directory=await mkdtemp(path.join(tmpdir(),'friendly-scores-')),cloud=fakeCloud();cloud.unblock();let db;
  try{db=await openRoomDatabase({cloud,directory,projectId:'scores'});const actions=createActions(db,()=>db.serverTimestamp(),{members}),call=(name,uid,data)=>actions[name]({auth:{uid},data});await db.doc(space).update({totals:{a:{wins:8,draws:2,tic:8},b:{wins:4,draws:2,tic:4}}});
    await call('requestScoreReset','a',{requestId:'reset1'});await assert.rejects(call('respondScoreReset','a',{resetId:'reset1',accept:true,requestId:'self'}),/friend/);await call('respondScoreReset','b',{resetId:'reset1',accept:false,requestId:'decline'});assert.equal((await db.doc(space).get()).data().totals.a.wins,8);
    const match=await call('startMatch','a',{game:'tic',requestId:'tic-start'});await call('requestScoreReset','b',{requestId:'reset2'});await assert.rejects(call('respondScoreReset','a',{resetId:'reset1',accept:true,requestId:'old'}),/no longer/);const data={resetId:'reset2',accept:true,requestId:'accept'};await call('respondScoreReset','a',data);await call('respondScoreReset','a',data);let pair=(await db.doc(space).get()).data();assert.equal(pair.scoreEpoch,1);assert.equal(pair.scoreReset,null);for(const member of members)for(const count of Object.values(pair.totals[member]))assert.equal(count,0);
    for(const [i,position]of [0,3,1,4,2].entries())await call('makeMove',i%2?'b':'a',{matchId:match.id,moveNumber:i,position,requestId:'move'+i});pair=(await db.doc(space).get()).data();assert.equal(pair.totals.a.wins,1);assert.equal(pair.totals.a.tic,1);assert.equal((await db.doc(space+'/results/'+match.id).get()).data().scoreEpoch,1);await call('respondScoreReset','a',data);assert.equal((await db.doc(space).get()).data().totals.a.wins,1);await db.flush();
  }finally{await db?.close();await rm(directory,{recursive:true,force:true});}
});
