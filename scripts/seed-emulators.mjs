import {initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {getDatabase} from 'firebase-admin/database';
process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';process.env.FIREBASE_DATABASE_EMULATOR_HOST='127.0.0.1:9000';
const app=initializeApp({projectId:'demo-friendly-feud',databaseURL:'https://demo-friendly-feud-default-rtdb.firebaseio.com'}), members=['friend-one','friend-two'];
for(const [i,uid] of members.entries())await getAuth(app).createUser({uid,email:`friend${i+1}@example.test`,password:'emulator-only-password',displayName:i?'Player Two':'Player One'}).catch(e=>{if(e.code!=='auth/uid-already-exists')throw e;});
await getFirestore(app).doc('spaces/our-space').set({members,profiles:{'friend-one':{name:'Player One'},'friend-two':{name:'Player Two'}},activeMatch:null,lastMatch:null,usedPresets:[],totals:Object.fromEntries(members.map(uid=>[uid,{wins:0,four:0,tic:0,draws:0}]))});
await getDatabase(app).ref('config/members').set(Object.fromEntries(members.map(uid=>[uid,true])));console.log('Emulator space and two test-only accounts ready.');process.exit(0);
