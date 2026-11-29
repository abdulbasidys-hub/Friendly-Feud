// Uses an isolated QA space and removes only the fixture it creates.
import {app} from './cloud.mjs';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {randomUUID} from 'node:crypto';
import {createActions} from '../functions/actions.js';
import {createFastClassicMoves} from '../server/fast-classic-moves.mjs';
import {writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import path from 'node:path';
const db=getFirestore(app),qaId=`qa-performance-${randomUUID()}`,root=db.doc(`spaces/${qaId}`),members=['qa-one','qa-two'];
if(!qaId.startsWith('qa-performance-'))throw Error('Invalid QA space.');
const snapshots=new Map(),logical='spaces/our-space';let transactions=0;
const isolated={doc(p){if(p!==logical&&!p.startsWith(logical+'/'))throw Error('Unexpected root.');return db.doc(p.replace(logical,`spaces/${qaId}`));},runTransaction:handler=>{transactions++;return db.runTransaction(handler);},batch:()=>db.batch()};
const tryFastMove=createFastClassicMoves({db:isolated,root,space:logical,readSnapshot:p=>snapshots.get(p),confirmSnapshot:(p,data,updateTime)=>snapshots.set(p,{data:()=>data,updateTime}),stamp:()=>FieldValue.serverTimestamp()});
const actions=createActions(isolated,()=>FieldValue.serverTimestamp(),{members,tryFastMove});
try{
  await root.create({members,profiles:{'qa-one':{name:'QA One'},'qa-two':{name:'QA Two'}},activeMatch:null,lastMatch:null,totals:Object.fromEntries(members.map(uid=>[uid,{wins:0,four:0,tic:0,draws:0}]))});
  const start=await actions.startMatch({auth:{uid:members[0]},data:{game:'four',requestId:randomUUID()}}),timings=[];let final;
  const initial=await db.getAll(root,root.collection('matches').doc(start.id));snapshots.set(logical,initial[0]);snapshots.set(`${logical}/matches/${start.id}`,initial[1]);
  for(const [index,position]of [0,6,1,6,2,5,3].entries()){
    const began=performance.now();final=await actions.makeMove({auth:{uid:members[index%2]},data:{matchId:start.id,moveNumber:index,position,requestId:randomUUID()}});timings.push(Math.round(performance.now()-began));
  }
  if(final.match.status!=='won'||final.match.winner!==members[0])throw Error('QA game did not finish correctly.');
  const report={transactionFallbacks:transactions-1,acceptedMoveMs:timings,averageAcceptedMoveMs:Math.round(timings.reduce((a,b)=>a+b,0)/timings.length),maximumAcceptedMoveMs:Math.max(...timings),scope:'Isolated real-Firestore QA game; user matches and scores were not touched.'};
  await writeFile(path.join(homedir(),'.friendly-feud/performance-after.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await db.recursiveDelete(root);console.log('Isolated QA fixture removed.');}
