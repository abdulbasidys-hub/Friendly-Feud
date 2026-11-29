import { app, api, project } from './cloud.mjs';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import { randomBytes } from 'node:crypto';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {homedir} from 'node:os';
import path from 'node:path';
const db=getFirestore(app), auth=getAuth(app);
const operator = await readFile('operator-config.json','utf8').then(JSON.parse).catch(() => ({players:[{uid:'friend-one',name:'Player One',email:`friend.one@${project}.app`},{uid:'friend-two',name:'Player Two',email:`friend.two@${project}.app`}]}));
if (operator.players?.length !== 2 || new Set(operator.players.map(p=>p.uid)).size !== 2) throw new Error('Configure exactly two distinct player UIDs.');
let webApps = await api(`https://firebase.googleapis.com/v1beta1/projects/${project}/webApps`);
let web = webApps.apps?.find(a=>a.displayName === 'Friendly Feud') || webApps.apps?.[0];
if (!web) {
  let operation=await api(`https://firebase.googleapis.com/v1beta1/projects/${project}/webApps`,'POST',{displayName:'Friendly Feud'});
  while (!operation.done) {await new Promise(r=>setTimeout(r,1000));operation=await api(`https://firebase.googleapis.com/v1beta1/${operation.name}`);}
  if (operation.error) throw new Error(operation.error.message); web=operation.response;
}
const config=await api(`https://firebase.googleapis.com/v1beta1/projects/${project}/webApps/${web.appId}/config`);
let databases=await api(`https://firestore.googleapis.com/v1/projects/${project}/databases`);
if (!databases.databases?.length) await api(`https://firestore.googleapis.com/v1/projects/${project}/databases?databaseId=(default)`,'POST',{locationId:'nam5',type:'FIRESTORE_NATIVE'});
await api(`https://identitytoolkit.googleapis.com/admin/v2/projects/${project}/config?updateMask=signIn.email.enabled,signIn.email.passwordRequired`,'PATCH',{signIn:{email:{enabled:true,passwordRequired:true}}});
const credentials=[];
for (const player of operator.players) {
  let user=await auth.getUser(player.uid).catch(e=> {if (e.code !== 'auth/user-not-found') throw e;return null;});
  if (!user) {const password=randomBytes(21).toString('base64url'); user=await auth.createUser({uid:player.uid,email:player.email,password,displayName:player.name}); credentials.push({name:player.name,email:player.email,password});}
  else if (user.displayName !== player.name) await auth.updateUser(player.uid,{displayName:player.name});
}
const ref=db.doc('spaces/our-space'), existing=await ref.get();
const members=operator.players.map(p=>p.uid), profiles=Object.fromEntries(operator.players.map(p=>[p.uid,{name:p.name}]));
if (existing.exists && JSON.stringify(existing.data().members)!==JSON.stringify(members)) throw new Error('Existing membership differs. Refusing to replace this space.');
if (!existing.exists) await ref.create({members,profiles,activeMatch:null,lastMatch:null,usedPresets:[],totals:Object.fromEntries(members.map(uid=>[uid,{wins:0,four:0,tic:0,draws:0}]))});
else await ref.update({profiles});
let rtdbURL='';
try {
  const list=await api(`https://firebasedatabase.googleapis.com/v1beta/projects/${project}/locations/-/instances`);
  let instance=list.instances?.[0];
  if (!instance) instance=await api(`https://firebasedatabase.googleapis.com/v1beta/projects/${project}/locations/us-central1/instances?databaseId=${project}-default-rtdb`,'POST',{type:'DEFAULT_DATABASE'});
  rtdbURL=instance.databaseUrl;
  if (!rtdbURL) throw new Error('Database creation has not returned its URL.');
  await api(`${rtdbURL}/config/members.json`,'PUT',Object.fromEntries(members.map(uid=>[uid,true])));
} catch(e) {console.error('RTDB setup:',e.message);}
const env={VITE_FIREBASE_API_KEY:config.apiKey,VITE_FIREBASE_AUTH_DOMAIN:config.authDomain,VITE_FIREBASE_PROJECT_ID:project,VITE_FIREBASE_APP_ID:config.appId,VITE_FIREBASE_DATABASE_URL:rtdbURL || `https://${project}-default-rtdb.firebaseio.com`};
await writeFile('.env.local',Object.entries(env).map(([k,v])=>`${k}=${v}`).join('\n')+'\n');
const privateDir=path.join(homedir(),'.friendly-feud');await mkdir(privateDir,{recursive:true});
if(credentials.length) {const location=path.join(privateDir,'credentials.json');await writeFile(location,JSON.stringify(credentials,null,2),{mode:0o600});console.log(`New credentials saved outside the repository: ${location}`);}
console.log('Configured project, web app, two accounts, Firestore space and local environment.');
