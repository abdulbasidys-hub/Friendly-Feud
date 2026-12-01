import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFastClassicMoves} from '../server/fast-classic-moves.mjs';
import {newBoard} from '../functions/game.js';
function fixture({fail=false,winning=false}={}){
  const space='spaces/our-space',id='match',version={seconds:1,nanoseconds:0},snapshots=new Map(),batches=[];let commits=0,confirmations=0;
  const board=newBoard('four');if(winning)for(const i of [35,36,37])board[i]='a';
  const match={game:'four',turn:'a',starter:'a',board,moveNumber:winning?6:0,revision:winning?6:0,status:'active',winner:null,winningLine:[],endVotes:[]};
  const pair={members:['a','b'],activeMatch:id,matchRevision:1,totals:{a:{wins:0,four:0,draws:0},b:{wins:0,four:0,draws:0}}};
  snapshots.set(space,{data:()=>pair,updateTime:version});snapshots.set(`${space}/matches/${id}`,{data:()=>match,updateTime:version});
  const root={path:space,collection:name=>({doc:id=>({path:`${space}/${name}/${id}`})})};
  const db={doc:path=>({path}),batch(){const ops=[];batches.push(ops);const batch={update(ref,data,condition){ops.push({kind:'update',ref,data,condition});return batch;},create(ref,data){ops.push({kind:'create',ref,data});return batch;},async commit(){commits++;if(fail)throw Object.assign(Error('Changed version'),{code:9});return ops.map(()=>({writeTime:{seconds:2,nanoseconds:0}}));}};return batch;}};
  const move=createFastClassicMoves({db,root,space,readSnapshot:path=>snapshots.get(path),confirmSnapshot(path,data,updateTime){confirmations++;snapshots.set(path,{data:()=>data,updateTime});},stamp:()=>'server-time'});
  return {move,match,pair,batches,version,get commits(){return commits;},get confirmations(){return confirmations;}};
}
test('fast moves require the exact Firestore version and fall back without changing state on conflict',async()=>{const f=fixture({fail:true});const reply=await f.move({matchId:'match',requestId:'request',moveNumber:0,position:0},'a');assert.equal(reply,null);assert.equal(f.confirmations,0);assert.equal(f.batches[0][0].condition.lastUpdateTime,f.version);assert.equal(f.match.board.filter(Boolean).length,0);});
test('fast terminal moves atomically save the result, score and request once',async()=>{const f=fixture({winning:true}),data={matchId:'match',requestId:'win',moveNumber:6,position:3};const reply=await f.move(data,'a');assert.equal(reply.match.status,'won');assert.equal(reply.match.winner,'a');assert.equal(reply.pairChanges.totals.a.wins,1);assert.equal(f.batches[0].length,6);const result=f.batches[0].find(op=>op.ref.path.endsWith('/results/match'));assert.equal(result.kind,'create');const rootUpdate=f.batches[0].find(op=>op.kind==='update'&&op.ref.path==='spaces/our-space');assert.equal(rootUpdate.condition.lastUpdateTime,f.version);await f.move(data,'a');assert.equal(f.commits,1);assert.equal(f.confirmations,2);});
test('the direct Firestore fast path defers pending end requests to the transactional guard',async()=>{const f=fixture();f.match.endVotes=['b'];assert.equal(await f.move({matchId:'match',requestId:'blocked',moveNumber:0,position:0},'a'),null);assert.equal(f.commits,0);assert.equal(f.match.board.filter(Boolean).length,0);});
