// Operator-only: run with the app server stopped. Player codes/profiles remain.
import {DatabaseSync} from 'node:sqlite';
import {mkdir,writeFile,readFile,rename} from 'node:fs/promises';
import {randomBytes,randomUUID} from 'node:crypto';
import {homedir} from 'node:os';
import path from 'node:path';
import {getFirestore} from 'firebase-admin/firestore';
import {app} from './cloud.mjs';
import {openRoomDatabase} from '../server/room-database.mjs';
import {zeroScores} from '../functions/scores.js';
if(!process.argv.includes('--confirm-reset'))throw Error('Run with --confirm-reset to clear test data and revoke all sessions');
const directory=process.env.FRIENDLY_FEUD_PRIVATE_DIR||path.join(homedir(),'.friendly-feud'),space='spaces/our-space',cloud=getFirestore(app),projectId=app.options.projectId;
const db=await openRoomDatabase({cloud,directory,projectId});
try{
  await db.flush();
  const sql=new DatabaseSync(db.filename,{readOnly:true}),rows=sql.prepare('SELECT path,body,version FROM documents WHERE path=? OR path LIKE ?').all(space,space+'/%');sql.close();
  const saved=(await db.doc(space).get()).data();if(!saved?.members?.length)throw Error('Private space not found');
  const backups=path.join(directory,'backups');await mkdir(backups,{recursive:true,mode:0o700});const backup=path.join(backups,'before-testing-'+Date.now()+'.json');await writeFile(backup,JSON.stringify({projectId,space,documents:rows}),{mode:0o600});
  const fresh={members:saved.members,profiles:saved.profiles,totals:zeroScores(saved.members),activeMatch:null,lastMatch:null,lastStarter:null,usedPresets:[],scoreReset:null,scoreEpoch:(saved.scoreEpoch||0)+1,matchRevision:(saved.matchRevision||0)+1,dataGeneration:randomUUID()};
  // Include any legacy nested cloud records; the local reset/outbox restores
  // the fresh root immediately afterwards and keeps it durable on disk.
  await cloud.recursiveDelete(cloud.doc(space));
  const batch=db.batch();for(const row of rows)if(row.path!==space)batch.delete(db.doc(row.path));batch.set(db.doc(space),fresh);await batch.commit();await db.flush();
  const accessFile=path.join(directory,'player-access.json'),access=JSON.parse(await readFile(accessFile,'utf8'));access.sessionSecret=randomBytes(48).toString('base64url');const temporary=accessFile+'.next';await writeFile(temporary,JSON.stringify(access,null,2),{mode:0o600});await rename(temporary,accessFile);
  const remaining=(await cloud.doc(space).listCollections());for(const collection of remaining)if(!(await collection.limit(1).get()).empty)throw Error('A collection still contains test data');
  console.log(JSON.stringify({reset:true,revokedAllSessions:true,clearedDocuments:rows.length-1,backup,profilesPreserved:true,playerCodesPreserved:true,pendingBackups:db.pending()}));
}finally{await db.close();}
