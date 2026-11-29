import {app} from './cloud.mjs';
import {getFirestore} from 'firebase-admin/firestore';
import {players,credentialPath} from '../server/private-config.mjs';
const ref=getFirestore(app).doc('spaces/our-space'),s=await ref.get();
const members=players.map(p=>p.uid),profiles=Object.fromEntries(players.map(p=>[p.uid,{name:p.name}]));
if(s.exists){if(JSON.stringify(s.data().members)!==JSON.stringify(members))throw Error('The existing member IDs cannot be changed.');}
else await ref.create({members,profiles,activeMatch:null,lastMatch:null,usedPresets:[],totals:Object.fromEntries(members.map(uid=>[uid,{wins:0,four:0,tic:0,draws:0}]))});
console.log(`Your two-player space is ready. Private codes are outside the repository: ${credentialPath}`);
