import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPushService,validSubscription} from '../server/push-notifications.mjs';
import {queueNotification} from '../functions/notification-events.js';

function fixture(){
  const values=new Map();let queue=Promise.resolve();
  const doc=path=>({path,id:path.split('/').at(-1),collection:name=>collection(path+'/'+name),async get(){return {exists:values.has(path),data:()=>values.get(path)};},async set(value){values.set(path,value);},async update(value){values.set(path,{...values.get(path),...value});},async delete(){values.delete(path);}});
  const collection=path=>({doc:id=>doc(path+'/'+id),where:(key,operator,value)=>({get:async()=>{const docs=[...values].filter(([p,data])=>p.startsWith(path+'/')&&data[key]===value).map(([p,data])=>({data:()=>data,ref:doc(p)}));return {empty:docs.length===0,docs};}})});
  const db={doc,runTransaction(fn){const task=queue.then(()=>fn({get:ref=>ref.get(),create:(ref,value)=>{assert(!values.has(ref.path));values.set(ref.path,value);},set:(ref,value)=>ref.set(value),update:(ref,value)=>ref.update(value),delete:ref=>ref.delete()}));queue=task.catch(()=>{});return task;}};
  return {db,values};
}
const subscription=(id='device')=>({endpoint:'https://fcm.googleapis.com/fcm/send/'+id,keys:{p256dh:Buffer.alloc(65,4).toString('base64url'),auth:Buffer.alloc(16,1).toString('base64url')}});

test('push subscriptions reject private/foreign endpoints and malformed encryption keys',()=>{
  assert(validSubscription(subscription()));
  for(const endpoint of ['http://fcm.googleapis.com/x','https://127.0.0.1/x','https://fcm.googleapis.com.evil.test/x','https://user@fcm.googleapis.com/x','https://fcm.googleapis.com:8080/x'])assert(!validSubscription({...subscription(),endpoint}));
  assert(!validSubscription({...subscription(),keys:{auth:'bad',p256dh:'bad'}}));
});

test('durable notification events target only the other player, deduplicate retries and remove expired devices',async()=>{
  const {db,values}=fixture(),root=db.doc('spaces/our-space'),calls=[];
  const service=createPushService({db,send:async(sub,payload)=>{calls.push({endpoint:sub.endpoint,payload:JSON.parse(payload)});if(sub.endpoint.endsWith('expired'))throw {statusCode:410};}});
  await service.subscribe('a',subscription('actor'));await service.subscribe('b',subscription('recipient'));await service.subscribe('b',subscription('expired'));
  const pair={members:['a','b'],profiles:{a:{name:'Current name'}}},writer={create:(ref,value)=>values.set(ref.path,value)};
  const id=queueNotification(writer,root,pair,'a',{type:'move',id:'match-1',matchId:'match',game:'tic',turn:'b',status:'active'},()=>({toMillis:()=>Date.now()}));
  await Promise.all([service.deliver(id),service.deliver(id)]);await service.deliver(id);
  assert.equal(calls.length,2);assert(calls.every(call=>call.payload.recipient==='b'&&!call.endpoint.endsWith('actor')));assert.equal(calls[0].payload.title,'Current name');assert(calls[0].payload.body.includes('Your turn'));assert.equal(calls[0].payload.url,'/?screen=match&match=match');
  assert.equal(values.get(root.path+'/notificationEvents/'+id).status,'sent');assert.equal([...values.keys()].filter(key=>key.includes('/pushSubscriptions/')).length,2);
  const key=await service.publicKey();assert.equal(key,await service.publicKey());assert(values.get('serverSettings/friendly-feud-push').privateKey);assert(!JSON.stringify(calls).includes('privateKey'));
});

test('push subscription ownership cannot be removed by the other player and temporary failures remain retryable',async()=>{
  const {db,values}=fixture();let failed=true,count=0;const service=createPushService({db,send:async()=>{count++;if(failed)throw {statusCode:503};}});
  const sub=subscription();await service.subscribe('b',sub);await service.unsubscribe('a',sub.endpoint);assert.equal([...values.keys()].filter(key=>key.includes('/pushSubscriptions/')).length,1);
  const ref=db.doc('spaces/our-space/notificationEvents/message-test');await ref.set({recipient:'b',title:'Friend',body:'Message',url:'/?screen=chat',status:'pending'});
  await service.deliver('message-test');assert.equal((await ref.get()).data().status,'pending');failed=false;await service.deliver('message-test');assert.equal(count,3);assert.equal((await ref.get()).data().status,'sent');
  await service.unsubscribe('b',sub.endpoint);assert.equal([...values.keys()].filter(key=>key.includes('/pushSubscriptions/')).length,0);
});

test('test notifications are limited to their device owner and absent registrations are reported accurately',async()=>{
  const {db}=fixture(),sent=[];const service=createPushService({db,send:async(sub,payload)=>sent.push(JSON.parse(payload))});const sub=subscription();await service.subscribe('b',sub);
  await assert.rejects(service.testDevice('a',sub.endpoint));assert.equal(sent.length,0);await service.testDevice('b',sub.endpoint);assert.equal(sent[0].recipient,'b');assert.equal(sent[0].tag,'notification-test');
  const ref=db.doc('spaces/our-space/notificationEvents/message-unregistered');await ref.set({recipient:'a',title:'Friend',body:'Message',url:'/?screen=chat',status:'pending'});await service.deliver('message-unregistered');assert.equal((await ref.get()).data().status,'no-devices');
});

test('Web Push requests use valid VAPID authorization and encrypt message contents',async()=>{
  const {generateVAPIDKeys,generateRequestDetails}=await import('web-push'),{createECDH,randomBytes}=await import('node:crypto');const ecdh=createECDH('prime256v1');ecdh.generateKeys();
  const sub={endpoint:'https://fcm.googleapis.com/fcm/send/encryption-fixture',keys:{p256dh:ecdh.getPublicKey().toString('base64url'),auth:randomBytes(16).toString('base64url')}},payload=JSON.stringify({title:'Friend',body:'Your turn'});
  const request=generateRequestDetails(sub,payload,{vapidDetails:{subject:'https://friendlyfeud.vercel.app',...generateVAPIDKeys()},TTL:300,urgency:'high'});
  assert(Buffer.isBuffer(request.body));assert(!request.body.includes(Buffer.from(payload)));assert.equal(request.headers['Content-Encoding'],'aes128gcm');assert(request.headers.Authorization.startsWith('vapid '));
});

test('visible devices use in-app notifications and background devices receive system pushes',async()=>{
  const {db,values}=fixture(),sent=[];const service=createPushService({db,send:async(sub,payload)=>sent.push(JSON.parse(payload))}),sub=subscription('visibility');
  await service.subscribe('b',sub,true);
  const createEvent=async id=>{await db.doc('spaces/our-space/notificationEvents/'+id).set({recipient:'b',title:'Friend',body:'Your turn',url:'/?screen=match',status:'pending'});};
  await createEvent('move-visible');await service.deliver('move-visible');assert.equal(sent.length,0);assert.equal(values.get('spaces/our-space/notificationEvents/move-visible').status,'in-app');assert.deepEqual(await service.testDevice('b',sub.endpoint),{foreground:true});assert.equal(sent.length,0);
  assert.equal(await service.activity('a',sub.endpoint,false),false);await service.deliver('move-visible');assert.equal(sent.length,0);
  await service.activity('b',sub.endpoint,false);await createEvent('move-background');await service.deliver('move-background');assert.equal(sent.length,1);
  await service.activity('b',sub.endpoint,true);const device=[...values].find(([key])=>key.includes('/pushSubscriptions/'));device[1].foregroundUntil=Date.now()-1;await createEvent('move-stale');await service.deliver('move-stale');assert.equal(sent.length,2,'Expired presence must not suppress background alerts indefinitely');
});

test('late heartbeat and registration requests cannot overwrite a newer foreground/background transition',async()=>{
  const {db,values}=fixture(),service=createPushService({db,send:async()=>{}}),sub=subscription('ordered'),now=Date.now();
  await service.subscribe('b',sub,true,now);assert.equal(await service.activity('b',sub.endpoint,false,now+2),true);assert.equal(await service.activity('b',sub.endpoint,true,now+1),false);await service.subscribe('b',sub,true,now+1);
  const device=[...values].find(([key])=>key.includes('/pushSubscriptions/'))[1];assert.equal(device.foreground,false);assert.equal(device.activityAt,now+2);
});
