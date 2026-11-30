// Operator-only: revoke all device sessions without changing codes or game data.
import {getFirestore} from 'firebase-admin/firestore';
import {mkdir,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import path from 'node:path';
import {app} from './cloud.mjs';
if(!process.argv.includes('--confirm-reset'))throw Error('Use --confirm-reset to sign out every device');
const db=getFirestore(app),root=db.doc('spaces/our-space');
try{
  const saved=(await root.get()).data();if(saved?.members?.length!==2)throw Error('Expected the two-player space');
  const directory=path.join(homedir(),'.friendly-feud','backups');await mkdir(directory,{recursive:true,mode:0o700});
  await writeFile(path.join(directory,`before-login-reset-${Date.now()}.json`),JSON.stringify({projectId:app.options.projectId,sessionEpoch:saved.sessionEpoch||0}),{mode:0o600});
  const epoch=await db.runTransaction(async tx=>{const current=(await tx.get(root)).data(),next=(Number(current.sessionEpoch)||0)+1;tx.update(root,{sessionEpoch:next});return next;});
  for(const name of ['connections','pushSubscriptions']){const docs=await root.collection(name).get();for(let offset=0;offset<docs.size;offset+=400){const batch=db.batch();for(const doc of docs.docs.slice(offset,offset+400))batch.delete(doc.ref);await batch.commit();}}
  console.log(JSON.stringify({allSessionsRevoked:true,sessionEpoch:epoch,playerCodesPreserved:true,gameDataPreserved:true}));
}finally{await db.terminate();}
