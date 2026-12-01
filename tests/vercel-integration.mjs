import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {readFile,readdir} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {initializeApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
const projectId='demo-friendly-feud-vercel',space='spaces/our-space',members=['friend-one','friend-two'],cloud=getFirestore(initializeApp({projectId}));
await fetch(`http://127.0.0.1:8080/emulator/v1/projects/${projectId}/databases/(default)/documents`,{method:'DELETE'});
await cloud.doc(space).set({members,profiles:Object.fromEntries(members.map(uid=>[uid,{name:uid}])),activeMatch:null,lastMatch:null,totals:Object.fromEntries(members.map(uid=>[uid,{wins:0,draws:0}]))});
const account=JSON.parse(await readFile((await readdir('.')).find(name=>name.includes('firebase-adminsdk')&&name.endsWith('.json')),'utf8')),access={sessionSecret:randomBytes(48).toString('base64url'),players:members.map(uid=>({uid,name:uid,code:randomBytes(10).toString('hex')}))};
const child=spawn(process.execPath,['tests/vercel-fixture.mjs'],{env:{...process.env,GCLOUD_PROJECT:projectId,FRIENDLY_FEUD_SERVERLESS:'true',FIREBASE_SERVICE_ACCOUNT_JSON:JSON.stringify(account),FRIENDLY_FEUD_ACCESS_JSON:JSON.stringify(access)},stdio:['ignore','pipe','pipe']});let output='',checks=0;child.stdout.on('data',value=>output+=value);child.stderr.on('data',value=>output+=value);
const cookies=[];async function api(route,data,who=0){const url='http://127.0.0.1:3103/api/index?__route='+route,response=await fetch(url,{method:data===undefined?'GET':'POST',headers:{...(cookies[who]?{Cookie:cookies[who]}:{}),'Content-Type':'application/json'},body:data===undefined?undefined:JSON.stringify(data)}),body=await response.json();if(!response.ok)throw Error(body.error);return {body,cookie:response.headers.get('set-cookie')?.split(';')[0]};}
const check=async(name,fn)=>{await fn();checks++;console.log('PASS '+name);};
try{
  for(let i=0;i<100;i++){try{await api('session');break;}catch(error){if(child.exitCode!==null)throw Error(output);if(i===99)throw Error(output||error.message);await new Promise(resolve=>setTimeout(resolve,100));}}
  await check('Vercel rewrite serves session JSON and both fixed players can log in',async()=>{const anonymous=(await api('session')).body;assert.equal(anonymous.players.length,2);assert.equal(anonymous.pair,undefined);for(const [index,player]of access.players.entries())cookies[index]=(await api('login',{uid:player.uid,code:player.code},index)).cookie;for(const who of [0,1]){const session=(await api('session',undefined,who)).body;assert.equal(session.user.uid,members[who]);assert.deepEqual(session.pair.members,members);}});
  await check('serverless requests use Firestore and preserve query parameters through the API rewrite',async()=>{const health=(await api('health')).body;assert.equal(health.storage,'firestore');const pair=(await api('data&type=doc&path='+space)).body;assert.deepEqual(pair.members,members);});
  let match;
  await check('both accounts play a complete game through the Vercel handler',async()=>{match=(await api('call/startMatch',{game:'tic',requestId:'start'})).body.match;for(const [i,position]of [0,3,1,4,2].entries())match=(await api('call/makeMove',{matchId:match.id,moveNumber:i,position,requestId:'move'+i},i%2)).body.match;assert.equal(match.winner,members[0]);assert.equal((await cloud.doc(space).get()).data().totals[members[0]].wins,1);});
  await check('chat and End/Continue requests work on the hosted adapter',async()=>{await api('call/sendMessage',{text:'Vercel isolated test',requestId:'message'});match=(await api('call/startMatch',{game:'dots',dotsSize:6,requestId:'dots'})).body.match;let proposal=(await api('call/endMatch',{matchId:match.id,requestId:'end1'})).body.match;let response=(await api('call/respondEndMatch',{matchId:match.id,endRequestId:proposal.endRequestId,accept:false,requestId:'continue'},1)).body;assert.deepEqual(response.match.endVotes,[]);proposal=(await api('call/endMatch',{matchId:match.id,requestId:'end2'})).body.match;response=(await api('call/respondEndMatch',{matchId:match.id,endRequestId:proposal.endRequestId,accept:true,requestId:'end-agree'},1)).body;assert.equal(response.match.status,'abandoned');});
  await check('message colours are captured at send time and stay unchanged after profile updates or retries',async()=>{
    await api('call/updateProfile',{name:'Colour tester',color:'#38a4ff',soundEnabled:true});
    await api('call/sendMessage',{text:'Blue message',color:'#ffffff',requestId:'colour-old'});
    await api('call/updateProfile',{name:'Colour tester',color:'#ff5578',soundEnabled:true});
    await api('call/sendMessage',{text:'Blue message',requestId:'colour-old'});
    await api('call/sendMessage',{text:'Pink message',requestId:'colour-new'});
    await api('call/sendMessage',{text:'Other player message',requestId:'colour-other'},1);
    assert.equal((await cloud.doc(space+'/messages/colour-old').get()).data().color,'#38a4ff');
    assert.equal((await cloud.doc(space+'/messages/colour-new').get()).data().color,'#ff5578');
    assert.equal((await cloud.doc(space+'/messages/colour-other').get()).data().color,'#b36bff');
  });
  await check('live events stream through the serverless entrypoint',async()=>{const controller=new AbortController(),response=await fetch('http://127.0.0.1:3103/api/index?__route=events',{headers:{Cookie:cookies[0]},signal:controller.signal});assert.equal(response.headers.get('content-type'),'text/event-stream');const reader=response.body.getReader(),first=await reader.read();assert.ok(new TextDecoder().decode(first.value).includes('event:'));await new Promise(resolve=>setTimeout(resolve,100));await api('call/requestScoreReset',{requestId:'stream-still-live'},1);let received=new TextDecoder().decode(first.value);const timeout=setTimeout(()=>controller.abort(),5000);try{while(!received.includes('stream-still-live')){const chunk=await reader.read();if(chunk.done)break;received+=new TextDecoder().decode(chunk.value);}assert.ok(received.includes('stream-still-live'),'Stream stopped when the request body completed');await api('call/respondScoreReset',{resetId:'stream-still-live',accept:false,requestId:'keep-stream-scores'});}finally{clearTimeout(timeout);controller.abort();}});
  await check('notification setup is authenticated, keeps private keys server-only and scopes device removal to its owner',async()=>{
    const anon=await fetch('http://127.0.0.1:3103/api/index?__route=notifications/key');assert.equal(anon.status,401);
    const key=(await api('notifications/key')).body;assert.equal(typeof key.publicKey,'string');assert.equal(key.publicKey.length,87);assert.equal(key.privateKey,undefined);
    const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/isolated-fixture',keys:{p256dh:Buffer.alloc(65,4).toString('base64url'),auth:Buffer.alloc(16,1).toString('base64url')}};
    await api('notifications/subscribe',{subscription});await api('notifications/activity',{endpoint:subscription.endpoint,foreground:true});assert.equal((await api('notifications/test',{endpoint:subscription.endpoint})).body.foreground,true);const forbidden=(await api('notifications/activity',{endpoint:subscription.endpoint,foreground:false},1)).body;assert.equal(forbidden.registered,false);await api('call/sendMessage',{text:'Foreground recipient test',requestId:'visible-recipient'},1);let delivery;for(let i=0;i<30;i++){delivery=(await cloud.doc(space+'/notificationEvents/message-visible-recipient').get()).data();if(delivery.status!=='pending')break;await new Promise(resolve=>setTimeout(resolve,20));}assert.equal(delivery.status,'in-app');await api('notifications/activity',{endpoint:subscription.endpoint,foreground:false});let docs=await cloud.doc(space).collection('pushSubscriptions').get();assert.equal(docs.size,1);assert.equal(docs.docs[0].data().uid,members[0]);
    await api('notifications/unsubscribe',{endpoint:subscription.endpoint},1);assert.equal((await cloud.doc(space).collection('pushSubscriptions').get()).size,1);
    await api('notifications/unsubscribe',{endpoint:subscription.endpoint});assert.equal((await cloud.doc(space).collection('pushSubscriptions').get()).size,0);
    const before=(await cloud.doc(space).collection('notificationEvents').get()).size;await api('call/sendMessage',{text:'Vercel isolated test',requestId:'message'});assert.equal((await cloud.doc(space).collection('notificationEvents').get()).size,before);
  });
  await check('in-game previews retain the last two messages from each player independently',async()=>{
    await api('call/sendMessage',{text:'Other older',requestId:'preview-other-1'},1);await api('call/sendMessage',{text:'Other latest',requestId:'preview-other-2'},1);
    for(let i=0;i<4;i++)await api('call/sendMessage',{text:'Own '+i,requestId:'preview-own-'+i});
    const pair=(await cloud.doc(space).get()).data();assert.deepEqual(pair.chatPreview[members[0]].map(message=>message.text),['Own 2','Own 3']);assert.deepEqual(pair.chatPreview[members[1]].map(message=>message.text),['Other older','Other latest']);
  });
  await check('new matches queue a challenge and Word Hunt stores accepted and rejected attempts for history',async()=>{
    let game=(await api('call/startMatch',{game:'hunt',requestId:'history-hunt'})).body.match;
    const challenge=(await cloud.doc(space+'/notificationEvents/challenge-'+game.id).get()).data();assert.equal(challenge.recipient,members[1]);assert(challenge.body.includes('Challenged'));
    await cloud.doc(space+'/matches/'+game.id).update({'state.letters':[...'CATSRAINTOPELAND']});
    game=(await api('data&type=doc&path='+space+'/matches/'+game.id)).body;
    game=(await api('call/makeMove',{matchId:game.id,moveNumber:game.moveNumber,position:{type:'start'},requestId:'history-start'})).body.match;
    game=(await api('call/makeMove',{matchId:game.id,moveNumber:game.moveNumber,position:{word:'cat'},requestId:'history-correct'})).body.match;
    await assert.rejects(api('call/makeMove',{matchId:game.id,moveNumber:game.moveNumber,position:{word:'zzzz'},requestId:'history-incorrect'}));
    const attempts=(await api('data&type=list&path='+space+'/matches/'+game.id+'/attempts')).body;assert(attempts.some(row=>row.word==='cat'&&row.correct));assert(attempts.some(row=>row.word==='zzzz'&&!row.correct));
    const proposal=(await api('call/endMatch',{matchId:game.id,requestId:'history-end'})).body.match;await api('call/respondEndMatch',{matchId:game.id,endRequestId:proposal.endRequestId,accept:true,requestId:'history-end-agree'},1);
  });
  await check('saved game pages have complete public move states and reveal finished-word hints without leaking active secrets',async()=>{
    const games=await cloud.doc(space).collection('matches').where('game','==','tic').get(),tic=games.docs[0];
    const frames=(await api('data&type=list&path='+space+'/matches/'+tic.id+'/timeline&constraints='+encodeURIComponent(JSON.stringify([{kind:'orderBy',field:'__name__',direction:'asc'}])))).body;
    assert.equal(frames.length,6);assert.equal(frames[0].frame.board.filter(Boolean).length,0);assert.equal(frames.at(-1).frame.winner,members[0]);assert.equal(frames.at(-1).frame.moveNumber,5);
    await api('call/makeMove',{matchId:tic.id,moveNumber:4,position:2,requestId:'move4'});
    assert.equal((await cloud.doc(space).collection('matches').doc(tic.id).collection('timeline').get()).size,6);
    let word=(await api('call/startMatch',{game:'wordguess',requestId:'replay-word'})).body.match;
    word=(await api('call/makeMove',{matchId:word.id,moveNumber:0,position:{type:'choose',word:'planet'},requestId:'replay-word-set'})).body.match;
    const hidden=(await cloud.doc(space).collection('matches').doc(word.id).collection('timeline').get()).docs.map(doc=>doc.data());assert(!JSON.stringify(hidden).toLowerCase().includes('planet'));
    const proposal=(await api('call/endMatch',{matchId:word.id,requestId:'replay-word-end'})).body.match;
    word=(await api('call/respondEndMatch',{matchId:word.id,endRequestId:proposal.endRequestId,accept:true,requestId:'replay-word-agree'},1)).body.match;assert.equal(word.state.answer,'PLANET');
    const completed=(await api('data&type=list&path='+space+'/matches/'+word.id+'/timeline&constraints='+encodeURIComponent(JSON.stringify([{kind:'orderBy',field:'__name__',direction:'asc'}])))).body;assert.equal(completed.at(-1).frame.state.answer,'PLANET');assert.equal(completed.at(-1).frame.status,'abandoned');
  });
  await check('valid codes identify their account and allow many independent devices even after incorrect attempts',async()=>{
    for(let i=0;i<14;i++)await assert.rejects(api('login',{uid:members[1],code:'incorrect-test-code'}));
    const devices=[];
    for(let i=0;i<6;i++){
      const player=access.players[i%2],code=' '+player.code.toLowerCase().split('').join(' ')+'\n';
      const login=await api('login',{uid:members[1-i%2],code});assert.equal(login.body.user.uid,player.uid);devices.push({cookie:login.cookie,uid:player.uid});
    }
    assert.equal(new Set(devices.map(device=>device.cookie)).size,6);
    for(const device of devices){const response=await fetch('http://127.0.0.1:3103/api/index?__route=session',{headers:{Cookie:device.cookie}});assert.equal((await response.json()).user.uid,device.uid);}
  });
  await check('a global session reset rejects old cookies, closes live streams and permits fresh multi-device logins with unchanged codes',async()=>{
    const previous=[...cookies],controller=new AbortController(),stream=await fetch('http://127.0.0.1:3103/api/index?__route=events',{headers:{Cookie:previous[0]},signal:controller.signal}),reader=stream.body.getReader();await reader.read();
    const pair=(await cloud.doc(space).get()).data();await cloud.doc(space).update({sessionEpoch:(pair.sessionEpoch||0)+1});
    let output='';const timeout=setTimeout(()=>controller.abort(),5000);
    try{while(!output.includes('session-revoked')){const chunk=await reader.read();if(chunk.done)break;output+=new TextDecoder().decode(chunk.value);}assert(output.includes('session-revoked'));}finally{clearTimeout(timeout);controller.abort();}
    for(const cookie of previous){const response=await fetch('http://127.0.0.1:3103/api/index?__route=session',{headers:{Cookie:cookie}});assert.equal((await response.json()).user,null);}
    for(const [index,player]of access.players.entries()){const login=await api('login',{uid:player.uid,code:player.code});cookies[index]=login.cookie;assert.equal(login.body.user.uid,player.uid);}
  });
  console.log(`${checks} Vercel integration checks passed`);
}finally{child.kill();await cloud.terminate();}
