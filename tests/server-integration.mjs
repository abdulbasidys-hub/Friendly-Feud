import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import path from 'node:path';
import {initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {getDoc,doc,getDocs,collection,setDoc} from 'firebase/firestore';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
const projectId='demo-friendly-feud',space='spaces/our-space',db=getFirestore(initializeApp({projectId}));
await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${projectId}/databases/(default)/documents`,{method:'DELETE'});
await db.doc(space).set({members:['friend-one','friend-two'],profiles:{'friend-one':{name:'Saved One'},'friend-two':{name:'Saved Two'}},activeMatch:null,lastMatch:null,usedPresets:[],totals:Object.fromEntries(['friend-one','friend-two'].map(uid=>[uid,{wins:0,four:0,tic:0,draws:0}]))});
const privateDir=path.join(homedir(),'.friendly-feud','test-runtime');
const child=spawn(process.execPath,['server/index.mjs'],{env:{...process.env,GCLOUD_PROJECT:projectId,FRIENDLY_FEUD_DIRECT_FIRESTORE:'true',PORT:'3101',FRIENDLY_FEUD_PRIVATE_DIR:privateDir},stdio:['ignore','pipe','pipe']});
let serverOutput='';child.stdout.on('data',d=>serverOutput+=d);child.stderr.on('data',d=>serverOutput+=d);
const base='http://127.0.0.1:3101';let checks=0;
const check=async(name,fn)=>{await fn();console.log(`PASS ${name}`);checks++;};
async function api(url,data,cookie){const r=await fetch(base+url,{method:data===undefined?'GET':'POST',headers:{...(data?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{})},body:data===undefined?undefined:JSON.stringify(data)});let body=await r.json();if(!r.ok)throw Object.assign(Error(body.error),{status:r.status});return {body,cookie:r.headers.get('set-cookie')?.split(';')[0]};}
let env;
try{
for(let i=0;i<100;i++){try{await api('/api/session');break;}catch{if(child.exitCode!==null)throw Error(serverOutput);await new Promise(r=>setTimeout(r,200));if(i===99)throw Error('Server did not become ready: '+serverOutput);}}
const access=JSON.parse(await readFile(path.join(privateDir,'player-access.json'),'utf8')),cookies=[];
await check('private two-player login and persistent cookie identity',async()=>{for(const player of access.players){const r=await api('/api/login',{uid:player.uid,code:player.code});cookies.push(r.cookie);assert.equal((await api('/api/session',undefined,r.cookie)).body.user.uid,player.uid);assert.match(r.cookie,/ff_session=/);}await assert.rejects(api('/api/login',{uid:'friend-one',code:'wrong'}),e=>e.status===401);});
const call=(name,data,n=0)=>api(`/api/call/${name}`,data,cookies[n]).then(r=>r.body);
await check('actions use the configured Firestore connection without project environment variables',async()=>{
  const previous=Object.fromEntries(['GCLOUD_PROJECT','GOOGLE_CLOUD_PROJECT'].map(key=>[key,process.env[key]]));
  try{
    delete process.env.GCLOUD_PROJECT;delete process.env.GOOGLE_CLOUD_PROJECT;
    const {createActions}=await import('../functions/actions.js');
    const actions=createActions(db,()=>{throw Error('This operation does not need a timestamp.');});
    await actions.updateDisplayName({auth:{uid:'friend-one'},data:{name:'Saved One'}});
    assert.equal((await db.doc(space).get()).data().profiles['friend-one'].name,'Saved One');
  }finally{for(const [key,value]of Object.entries(previous))if(value===undefined)delete process.env[key];else process.env[key]=value;}
});
await check('startup preserves saved display names and both players can edit only their own',async()=>{
  const before=(await api('/api/session')).body.players;
  assert.deepEqual(before.map(p=>p.name),['Saved One','Saved Two']);
  await call('updateDisplayName',{name:'  Ada 🌻  ',uid:'friend-two'});
  let pair=(await db.doc(space).get()).data();
  assert.equal(pair.profiles['friend-one'].name,'Ada 🌻');assert.equal(pair.profiles['friend-two'].name,'Saved Two');
  await Promise.all([call('updateDisplayName',{name:'Ada'}),call('updateDisplayName',{name:'Tobi'},1)]);
  pair=(await db.doc(space).get()).data();assert.equal(pair.profiles['friend-one'].name,'Ada');assert.equal(pair.profiles['friend-two'].name,'Tobi');
  assert.deepEqual((await api('/api/session')).body.players.map(p=>p.name),['Ada','Tobi']);
  for(const name of ['', '   ', 'x'.repeat(41),null,42,'Bad\nName'])await assert.rejects(call('updateDisplayName',{name}));
  assert.equal((await db.doc(space).get()).data().profiles['friend-one'].name,'Ada');
  const setup=spawn(process.execPath,['scripts/setup-simple.mjs'],{env:{...process.env,GCLOUD_PROJECT:projectId,FRIENDLY_FEUD_PRIVATE_DIR:privateDir},stdio:'ignore'});
  await new Promise((resolve,reject)=>{setup.on('error',reject);setup.on('exit',code=>code===0?resolve():reject(Error(`Setup exited ${code}`)));});
  assert.deepEqual((await api('/api/session')).body.players.map(p=>p.name),['Ada','Tobi']);
});
await check('unsigned, forged-cookie and unknown-player access denied',async()=>{await assert.rejects(api('/api/data?path='+space),e=>e.status===401);await assert.rejects(api('/api/data?path='+space,undefined,'ff_session=forged.signature'),e=>e.status===401);await assert.rejects(api('/api/login',{uid:'intruder',code:access.players[0].code}),e=>e.status===401);});
await check('profile colours and sounds belong to the caller and persist with names',async()=>{
  await call('updateProfile',{name:'Ada',color:'#38A4FF',soundEnabled:false,uid:'friend-two'});
  let p=(await db.doc(space).get()).data();assert.equal(p.profiles['friend-one'].color,'#38a4ff');assert.equal(p.profiles['friend-one'].soundEnabled,false);assert.equal(p.profiles['friend-two'].color,undefined);
  await assert.rejects(call('updateProfile',{name:'Tobi',color:'#38a4ff',soundEnabled:true},1),/already uses/);
  await call('updateProfile',{name:'Tobi',color:'#FF5578',soundEnabled:true},1);
  for(const color of ['red','#fff','url(x)',null])await assert.rejects(call('updateProfile',{name:'Ada',color,soundEnabled:true}));
  await assert.rejects(call('updateProfile',{name:'Ada',color:'#123456',soundEnabled:'true'}));
  const race=await Promise.allSettled([call('updateProfile',{name:'Ada',color:'#2468ab',soundEnabled:false}),call('updateProfile',{name:'Tobi',color:'#2468ab',soundEnabled:true},1)]);assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  p=(await db.doc(space).get()).data();assert.notEqual(p.profiles['friend-one'].color,p.profiles['friend-two'].color);const session=(await api('/api/session')).body;assert.equal(session.players[0].color,p.profiles['friend-one'].color);
});
await check('sealed and request collections never accessible through server API',async()=>{for(const p of [`${space}/sealed`,`${space}/requests`,`${space}/sealed/q_friend-one`])await assert.rejects(api('/api/data?path='+p,undefined,cookies[0]),e=>e.status===403);});
await check('cross-origin writes rejected',async()=>{const r=await fetch(base+'/api/call/sendMessage',{method:'POST',headers:{Origin:'https://evil.example','Content-Type':'application/json',Cookie:cookies[0]},body:JSON.stringify({text:'bad',requestId:'bad'})});assert.equal(r.status,403);});
let match;
await check('concurrent starts return a single active match',async()=>{const r=await Promise.all([call('startMatch',{game:'tic',requestId:'start-a'}),call('startMatch',{game:'tic',requestId:'start-b'},1)]);assert.equal(r[0].id,r[1].id);match=r[0].id;});
let m=(await db.doc(`${space}/matches/${match}`).get()).data(),first=m.starter==='friend-one'?0:1,second=1-first;
await check('invalid moves and competing same-turn device moves',async()=>{await assert.rejects(call('makeMove',{matchId:match,requestId:'wrong',moveNumber:0,position:0},second));const r=await Promise.allSettled([call('makeMove',{matchId:match,requestId:'m0',moveNumber:0,position:0},first),call('makeMove',{matchId:match,requestId:'race0',moveNumber:0,position:0},first)]);assert.equal(r.filter(x=>x.status==='fulfilled').length,1);});
for(const [i,position]of [3,1,4,2].entries())await call('makeMove',{matchId:match,requestId:`m${i+1}`,moveNumber:i+1,position},i%2?first:second);
await check('winning move and retries produce one lifetime result',async()=>{await call('makeMove',{matchId:match,requestId:'m4',moveNumber:4,position:2},first);const p=(await db.doc(space).get()).data();assert.equal(p.totals[access.players[first].uid].wins,1);assert.equal(p.activeMatch,null);assert.equal((await db.collection(`${space}/results`).get()).size,1);});
await check('rematches alternate and abandonment needs both players',async()=>{const r=await call('startMatch',{game:'four',requestId:'rematch',rematchOf:match});const next=(await db.doc(`${space}/matches/${r.id}`).get()).data();assert.equal(next.starter,access.players[second].uid);await call('endMatch',{matchId:r.id});assert.equal((await db.doc(`${space}/matches/${r.id}`).get()).data().status,'active');await call('endMatch',{matchId:r.id},1);assert.equal((await db.doc(`${space}/matches/${r.id}`).get()).data().status,'abandoned');});
await check('chat retries keep exactly one message; latest two are genuine messages',async()=>{for(let i=0;i<3;i++){for(let j=0;j<2;j++)await call('sendMessage',{text:`Message ${i}`,requestId:`chat${i}`},i%2);}assert.equal((await db.collection(`${space}/messages`).get()).size,3);const q=encodeURIComponent(JSON.stringify([{kind:'orderBy',field:'createdAt',direction:'desc'},{kind:'orderBy',field:'__name__',direction:'desc'},{kind:'limit',count:2}]));const r=(await api(`/api/data?path=${space}/messages&constraints=${q}`,undefined,cookies[0])).body;assert.equal(r.length,2);assert.equal(r[0].text,'Message 2');assert.equal(r[1].text,'Message 1');});
await call('askQuestion',{prompt:'A private question',sourceId:'Q001',requestId:'q1'});
await call('submitAnswer',{questionId:'q1',answer:'First sealed answer'});
await check('first answer shares status only; second reveals both atomically',async()=>{let q=(await db.doc(`${space}/questions/q1`).get()).data();assert.deepEqual(q.submitted,['friend-one']);assert.equal(JSON.stringify(q).includes('First sealed'),false);assert.equal((await db.doc(`${space}/reveals/q1`).get()).exists,false);await call('submitAnswer',{questionId:'q1',answer:'Second sealed answer'},1);await call('submitAnswer',{questionId:'q1',answer:'overwrite'},1);const r=(await db.doc(`${space}/reveals/q1`).get()).data();assert.equal(r.answers['friend-one'],'First sealed answer');assert.equal(r.answers['friend-two'],'Second sealed answer');assert.equal((await db.collection(`${space}/sealed`).get()).size,0);});
await check('replies require reveal and retry once',async()=>{await call('replyQuestion',{questionId:'q1',text:'Lovely',requestId:'r1'});await call('replyQuestion',{questionId:'q1',text:'Lovely',requestId:'r1'});assert.equal((await db.collection(`${space}/questions/q1/replies`).get()).size,1);});
await check('skip competes atomically with second answer and discards sealed copies',async()=>{await call('askQuestion',{prompt:'A skip race',requestId:'q2'});await call('submitAnswer',{questionId:'q2',answer:'Secret'});await Promise.allSettled([call('skipQuestion',{questionId:'q2'}),call('submitAnswer',{questionId:'q2',answer:'Second'},1)]);const q=(await db.doc(`${space}/questions/q2`).get()).data();assert.ok(['revealed','skipped'].includes(q.status));assert.equal((await db.doc(`${space}/reveals/q2`).get()).exists,q.status==='revealed');assert.equal((await db.collection(`${space}/sealed`).get()).size,0);});
env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8080,rules:await readFile('firestore.rules','utf8')}});
await check('Firestore client cannot read sealed data or write scores',async()=>{for(const uid of ['friend-one','friend-two','stranger']){const client=env.authenticatedContext(uid).firestore();await assertFails(getDocs(collection(client,`${space}/sealed`)));await assertFails(getDoc(doc(client,`${space}/sealed/q1_friend-one`)));await assertFails(setDoc(doc(client,space),{totals:{}}));}await assertFails(getDoc(doc(env.unauthenticatedContext().firestore(),space)));});
await check('live stream restores state and tracks independent device connections',async()=>{const controller=new AbortController();const r=await fetch(base+'/api/events',{headers:{Cookie:cookies[0]},signal:controller.signal});assert.equal(r.headers.get('content-type'),'text/event-stream');const reader=r.body.getReader();let stream='';for(let i=0;i<12;i++){const {value}=await reader.read();stream+=new TextDecoder().decode(value);if(stream.includes('event: presence'))break;}assert.ok(stream.includes('event: snapshot'));assert.ok(stream.includes('"friend-one":true'));assert.equal(stream.includes('First sealed answer')&& !stream.includes('/reveals'),false);controller.abort();});
await check('one player stays online until their last independent connection closes',async()=>{
  async function open(n){const abort=new AbortController(),response=await fetch(base+'/api/events',{headers:{Cookie:cookies[n]},signal:abort.signal});return {abort,reader:response.body.getReader(),buffer:''};}
  async function until(client,predicate){for(let i=0;i<30;i++){let boundary=client.buffer.indexOf('\n\n');while(boundary>=0){const event=client.buffer.slice(0,boundary);client.buffer=client.buffer.slice(boundary+2);if(event.startsWith('event: presence')){const value=JSON.parse(event.split('\ndata: ')[1]);if(predicate(value))return value;}boundary=client.buffer.indexOf('\n\n');}let timer;const chunk=await Promise.race([client.reader.read(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Presence event timed out')),4000);})]).finally(()=>clearTimeout(timer));client.buffer+=new TextDecoder().decode(chunk.value);}throw Error('Expected presence did not arrive.');}
  const phone=await open(0),laptop=await open(0),observer=await open(1);
  try{await until(observer,p=>p['friend-one']&&p['friend-two']);phone.abort.abort();await until(observer,p=>p['friend-one']===true);laptop.abort.abort();await until(observer,p=>p['friend-one']===false&&p['friend-two']===true);}finally{phone.abort.abort();laptop.abort.abort();observer.abort.abort();}
});
for(const game of ['wordguess','twenty','rps','scramble','dots','darts','pool','archery','hunt'])await check(`${game}: two-account match, private state, terminal result and exactly-once lifetime score`,async()=>{
  const before=(await db.doc(space).get()).data(),created=await call('startMatch',{game,...(game==='dots'?{dotsSize:5}:{}),requestId:crypto.randomUUID()}),ref=db.doc(`${space}/matches/${created.id}`);
  let match=(await ref.get()).data(),last=null;
  const starter=access.players.findIndex(p=>p.uid===(game==='wordguess'?match.state.chooser:match.starter)),other=1-starter;
  async function send(position,n){match=(await ref.get()).data();n??=access.players.findIndex(p=>p.uid===match.turn);const data={matchId:ref.id,moveNumber:match.moveNumber,position,requestId:crypto.randomUUID()};await call('makeMove',data,n);last={data,n};match=(await ref.get()).data();}
  if(['wordguess','twenty','rps','scramble'].includes(game))for(const cookie of cookies)await assert.rejects(api(`/api/data?path=${space}/gameSecrets/${ref.id}`,undefined,cookie),e=>e.status===403);
  if(game==='wordguess'){await send({type:'choose',word:'NUCLEAR'},starter);let shared=(await api(`/api/data?path=${space}/matches/${ref.id}&type=doc`,undefined,cookies[other])).body;assert.equal(JSON.stringify(shared).includes('NUCLEAR'),false);await send({type:'guess',word:'PANTHER'},other);assert.deepEqual(match.state.guesses[0].feedback,['absent','present','present','absent','absent','present','correct']);await send({type:'guess',word:'NUCLEAR'},other);assert.equal(match.winner,access.players[other].uid);}
  if(game==='twenty'){await send({type:'secret',text:'piano'},starter);for(let i=0;i<20;i++)await send({type:'guess',text:'guitar'},other);}
  if(game==='rps'){for(let round=0;round<3;round++){await send({choice:'rock'},starter);if(round===0){const shared=(await api(`/api/data?path=${space}/matches/${ref.id}&type=doc`,undefined,cookies[other])).body;assert.equal(shared.state.lastRound,null);assert.equal(JSON.stringify(shared).includes('rock'),false);}await send({choice:'scissors'},other);}}
  if(game==='scramble'){for(let round=0;round<5;round++){const hidden=(await db.doc(`${space}/gameSecrets/${ref.id}`).get()).data();await send({guess:hidden.words[round]},starter);await send({guess:''},other);}}
  if(game==='dots')for(let edge=0;edge<match.state.edges.length;edge++)await send({edge});
  if(game==='darts'){const state=match.state;state.remaining[match.starter]=40;state.visitStart=40;await ref.update({state});await send({x:0,y:-.96},starter);}
  if(game==='pool'){const state=match.state;state.groups={[access.players[starter].uid]:'solids',[access.players[other].uid]:'stripes'};state.balls=[{id:0,x:400,y:95},{id:8,x:400,y:45},{id:1,x:600,y:200}];await ref.update({state});await send({type:'shoot',angle:-Math.PI/2,power:.35},starter);assert.equal(match.winner,access.players[other].uid);}
  if(game==='archery')for(let i=0;i<18&&match.status==='active';i++){const actor=access.players.findIndex(p=>p.uid===match.turn);await send(actor===starter?{x:-match.state.wind.x,y:-match.state.wind.y}:{x:1.4,y:0},actor);}
  if(game==='hunt'){await ref.update({'state.letters':[...'CATSRAINTOPELAND']});await send({type:'start'},starter);await send({type:'start'},other);await send({word:'cats'},starter);await ref.update({['state.started.'+access.players[starter].uid]:Date.now()-81000,['state.started.'+access.players[other].uid]:Date.now()-81000});await send({type:'finish'},starter);}
  assert.equal(match.status,'won');assert.ok(match.winner);
  const result=(await db.doc(`${space}/results/${ref.id}`).get()).data();assert.equal(result.winner,match.winner);
  await call('makeMove',last.data,last.n);
  const after=(await db.doc(space).get()).data();assert.equal(after.totals[match.winner].wins,before.totals[match.winner].wins+1);assert.equal(after.totals[match.winner][game],(before.totals[match.winner][game]||0)+1);assert.equal(after.activeMatch,null);assert.equal((await db.doc(`${space}/gameSecrets/${ref.id}`).get()).exists,false);
  for(const cookie of cookies){const shared=(await api(`/api/data?path=${space}/matches/${ref.id}&type=doc`,undefined,cookie)).body;assert.equal(shared.status,'won');assert.equal(shared.winner,match.winner);}
});
for(const [direction,columns,stride]of [
  ['horizontal',[0,6,1,6,2,5,3],1],['vertical',[0,1,0,1,0,2,0],7],
  ['rising diagonal',[0,1,1,2,4,2,2,3,4,3,5,3,3],6],['falling diagonal',[6,5,5,4,2,4,4,3,2,3,1,3,3],8]
])await check(`Four in a Row legal ${direction}: both accounts, immediate canonical response, one score`,async()=>{
  const created=await call('startMatch',{game:'four',requestId:crypto.randomUUID()});assert.equal(created.match.game,'four');assert.ok(created.pairChanges.matchRevision>0);
  const first=access.players.findIndex(player=>player.uid===created.match.starter);let version=0,last;
  for(let i=0;i<columns.length;i++){const actor=i%2?1-first:first,data={matchId:created.id,moveNumber:version,position:columns[i],requestId:crypto.randomUUID()},reply=await call('makeMove',data,actor);assert.equal(reply.match.moveNumber,version+1);assert.ok(reply.match.revision>=reply.match.moveNumber);if(i<columns.length-1)assert.equal(reply.match.status,'active');version++;last={data,actor,reply};}
  assert.equal(last.reply.match.status,'won');assert.equal(last.reply.match.winner,access.players[first].uid);assert.equal(last.reply.match.winningLine.length,4);assert.equal(Math.abs(last.reply.match.winningLine[1]-last.reply.match.winningLine[0]),stride);
  const before=(await db.doc(space).get()).data().totals[access.players[first].uid].wins;await call('makeMove',last.data,last.actor);assert.equal((await db.doc(space).get()).data().totals[access.players[first].uid].wins,before);
  for(const cookie of cookies){const view=(await api(`/api/data?path=${space}/matches/${created.id}&type=doc`,undefined,cookie)).body;assert.equal(view.status,'won');assert.deepEqual(view.winningLine,last.reply.match.winningLine);}
});
console.log(`${checks} server integration checks passed.`);
}finally{await env?.cleanup();child.kill();}
