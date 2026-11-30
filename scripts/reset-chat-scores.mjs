// Operator-only selective reset. Keeps profiles, player codes, sessions and games.
import {mkdir,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {getFirestore} from 'firebase-admin/firestore';
import {app} from './cloud.mjs';
import {zeroScores} from '../functions/scores.js';

if(!process.argv.includes('--confirm-reset'))throw Error('Use --confirm-reset to clear chat history and leaderboard');
const db=getFirestore(app),root=db.doc('spaces/our-space');
try{
  const [saved,messages,results]=await Promise.all([root.get(),root.collection('messages').get(),root.collection('results').get()]);
  if(!saved.exists||saved.data().members?.length!==2)throw Error('Expected the two-player space');
  const directory=path.join(homedir(),'.friendly-feud','backups');await mkdir(directory,{recursive:true,mode:0o700});
  const backup=path.join(directory,`before-chat-score-reset-${Date.now()}.json`);
  await writeFile(backup,JSON.stringify({projectId:app.options.projectId,root:saved.data(),documents:[...messages.docs,...results.docs].map(doc=>({path:doc.ref.path,data:doc.data()}))}),{mode:0o600});
  const docs=[...messages.docs,...results.docs];
  for(let offset=0;offset<docs.length;offset+=400){const batch=db.batch();for(const doc of docs.slice(offset,offset+400))batch.delete(doc.ref);await batch.commit();}
  await db.runTransaction(async tx=>{const current=(await tx.get(root)).data();tx.update(root,{totals:zeroScores(current.members),scoreEpoch:(current.scoreEpoch||0)+1,scoreReset:null,chatPreview:{},chatEpoch:randomUUID()});});
  const final=(await root.get()).data();if(Object.values(final.totals).some(scores=>Object.values(scores).some(value=>value!==0)))throw Error('Scores were not zero after reset');
  console.log(JSON.stringify({reset:true,clearedMessages:messages.size,clearedResults:results.size,backup,profilesPreserved:true,sessionsPreserved:true}));
}finally{await db.terminate();}
