import {createPushService} from './push-notifications.mjs';
import {waitUntil} from '@vercel/functions';
import express from 'express';
import {app as firebaseApp} from '../scripts/cloud.mjs';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {players,sessionSecret,playerForCode,credentialPath} from './private-config.mjs';
import {createActions} from '../functions/actions.js';
import path from 'node:path';
import {createLiveState} from './live-state.mjs';
import {createFastClassicMoves} from './fast-classic-moves.mjs';
import {openRoomDatabase} from './room-database.mjs';
const serverless=process.env.VERCEL==='1'||process.env.FRIENDLY_FEUD_SERVERLESS==='true';
const cloud=getFirestore(firebaseApp),space='spaces/our-space',db=serverless||process.env.FRIENDLY_FEUD_DIRECT_FIRESTORE==='true'?cloud:await openRoomDatabase({cloud,directory:path.dirname(credentialPath),projectId:firebaseApp.options.projectId,space}),root=db.doc(space),app=express(),port=Number(process.env.PORT||3001);
const stamp=()=>db.serverTimestamp?db.serverTimestamp():FieldValue.serverTimestamp();
let live;
const tryFastMove=createFastClassicMoves({db,root,space,readSnapshot:path=>live?.readSnapshot(path),confirmSnapshot:(...args)=>live.confirmSnapshot(...args),stamp});
const actions=createActions(db,stamp,{members:players.map(player=>player.uid),...(db.serverTimestamp?{}:{tryFastMove})});
const actionNames=Object.keys(actions),startedAt=new Date().toISOString();
for(const name of ['endMatch','respondEndMatch'])if(typeof actions[name]!=='function')throw Error('Missing required game action: '+name);
app.disable('x-powered-by');app.set('trust proxy',1);app.use(express.json({limit:'24kb'}));
app.use((req,res,next)=>{res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','same-origin');res.setHeader('Cache-Control','no-store');if(!['GET','HEAD'].includes(req.method)&&req.get('origin')&&new URL(req.get('origin')).host!==req.get('host'))return res.status(403).json({error:'This request must come from your app.'});next();});
const pair=await root.get();let initialSpace=pair.data();
if(!pair.exists){initialSpace={members:players.map(p=>p.uid),profiles:Object.fromEntries(players.map(p=>[p.uid,{name:p.name}])),activeMatch:null,lastMatch:null,usedPresets:[],totals:Object.fromEntries(players.map(p=>[p.uid,{wins:0,four:0,tic:0,draws:0}]))};await root.create(initialSpace);}
else {if(JSON.stringify(pair.data().members)!==JSON.stringify(players.map(p=>p.uid)))throw Error('Existing space membership differs.');}
const currentSessionEpoch=()=>Number((live?.readSnapshot(space)?.data()||initialSpace)?.sessionEpoch)||0;
const sign=value=>createHmac('sha256',sessionSecret).update(value).digest('base64url');
function session(req){try{const cookie=req.headers.cookie?.split(';').map(x=>x.trim()).find(x=>x.startsWith('ff_session='))?.slice(11);if(!cookie)return null;const [value,signature]=cookie.split('.'),expected=sign(value);if(!signature||signature.length!==expected.length||!timingSafeEqual(Buffer.from(signature),Buffer.from(expected)))return null;const {uid,epoch=0}=JSON.parse(Buffer.from(value,'base64url').toString());return epoch===currentSessionEpoch()&&players.some(p=>p.uid===uid)?uid:null;}catch{return null;}}
function sessionData(uid){
  const saved=live?.readSnapshot(space)?.data()||initialSpace,profiles=saved?.profiles;
  const cachedMatch=saved?.activeMatch?live?.readSnapshot(space+'/matches/'+saved.activeMatch):null;
  return {user:uid?{uid}:null,dataGeneration:saved?.dataGeneration||null,players:players.map(({uid,name})=>({uid,name:profiles?.[uid]?.name||name,color:profiles?.[uid]?.color||(uid==='friend-two'?'#b36bff':'#ffbd35')})),...(uid?{pair:serialize({...saved,id:root.id}),...(cachedMatch?.exists?{match:serialize({...cachedMatch.data(),id:cachedMatch.id})}:{})}:{})};
}
app.get('/api/session',(req,res)=>res.json(sessionData(session(req))));
const attempts=new Map();
app.post('/api/login',(req,res)=>{
  const player=playerForCode(req.body.code);
  if(!player){
    const key=`${req.ip}:${String(req.body.uid||'').slice(0,100)}`,now=Date.now();let record=attempts.get(key);
    if(!record||now-record.start>15*60*1000){record={start:now,count:0};attempts.set(key,record);}
    if(attempts.size>1000)for(const [id,value]of attempts)if(now-value.start>15*60*1000)attempts.delete(id);
    if(++record.count>12)return res.status(429).json({error:'Too many incorrect attempts. Check your player code and try again.'});
    return res.status(401).json({error:'That code did not match. Check your player code.'});
  }
  for(const key of [`${req.ip}:${player.uid}`,`${req.ip}:${String(req.body.uid||'').slice(0,100)}`])attempts.delete(key);
  const epoch=currentSessionEpoch(),value=Buffer.from(JSON.stringify({uid:player.uid,epoch,device:randomUUID()})).toString('base64url');
  res.setHeader('Set-Cookie',`ff_session=${value}.${sign(value)}; HttpOnly; SameSite=Strict; Path=/; Max-Age=34560000${req.secure?'; Secure':''}`);
  res.json(sessionData(player.uid));
});
app.use('/api',(req,res,next)=>{req.uid=session(req);if(!req.uid)return res.status(401).json({error:'Choose your name and enter your private code.'});next();});
const push=createPushService({db,cloud,space});
app.get('/api/notifications/key',async(req,res)=>{try{res.json({publicKey:await push.publicKey()});}catch{res.status(503).json({error:'Notifications are temporarily unavailable'});}});
app.post('/api/notifications/subscribe',async(req,res)=>{try{await push.subscribe(req.uid,req.body.subscription,req.body.foreground===true,req.body.observedAt);res.json({ok:true});}catch{res.status(400).json({error:'Unable to enable notifications on this device'});}});
app.post('/api/notifications/unsubscribe',async(req,res)=>{try{await push.unsubscribe(req.uid,req.body.endpoint);res.json({ok:true});}catch{res.status(400).json({error:'Unable to disable notifications'});}});
app.post('/api/notifications/activity',(req,res)=>{
  const update=(async()=>{try{const registered=await push.activity(req.uid,req.body.endpoint,req.body.foreground,req.body.observedAt);if(!res.destroyed&&!res.writableEnded)res.json({ok:true,registered});}catch{if(!res.destroyed&&!res.writableEnded)res.status(400).json({error:'Unable to update notification activity'});}})();
  req.backgroundTasks?.push(update);if(process.env.VERCEL==='1')waitUntil(update);return update;
});
app.post('/api/notifications/test',async(req,res)=>{try{const result=await push.testDevice(req.uid,req.body.endpoint);res.json({ok:true,...result});}catch(error){res.status(400).json({error:error.message||'Unable to deliver the test notification'});}});
app.get('/api/health',(req,res)=>res.json({startedAt,actions:actionNames,storage:db.serverTimestamp?'durable-local':'firestore',pendingBackupWrites:db.pending?.()||0,backupError:db.syncError?.()||null}));
const serialize=value=>{if(value?.toMillis)return {__timestamp:value.toMillis()};if(Array.isArray(value))return value.map(serialize);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,serialize(v)]));return value;};
const allowedPath=p=>typeof p==='string'&&(p===space||new RegExp(`^${space}/(matches|messages|questions|reveals|results)(/[a-zA-Z0-9_-]+)?$`).test(p)||new RegExp(`^${space}/questions/[a-zA-Z0-9_-]+/replies(/[a-zA-Z0-9_-]+)?$`).test(p)||new RegExp(`^${space}/matches/[a-zA-Z0-9_-]+/(attempts|timeline)(/[a-zA-Z0-9_-]+)?$`).test(p));
app.post('/api/call/:name',async(req,res)=>{let complete;const completion=new Promise(resolve=>{complete=resolve;});req.backgroundTasks?.push(completion);if(process.env.VERCEL==='1')waitUntil(completion);try{const handler=Object.hasOwn(actions,req.params.name)?actions[req.params.name]:null;if(typeof handler!=='function')return res.status(404).json({error:`This server does not support the action ${req.params.name}. Update the Friendly Feud backend.`,code:'server/action-unavailable'});const result=await handler({auth:{uid:req.uid},data:req.body});if(result.notificationId){const delivery=push.deliver(result.notificationId).catch(error=>console.error('Notification delivery:',error.code||'unavailable'));req.backgroundTasks?.push(delivery);if(process.env.VERCEL==='1')waitUntil(delivery);else if(serverless&&!req.backgroundTasks)await delivery;}if(!res.destroyed&&!res.writableEnded)res.json(result);}catch(e){if(!res.destroyed&&!res.writableEnded)res.status(e.code==='permission-denied'?403:400).json({error:e.message});}finally{complete();}});
app.get('/api/data',async(req,res)=>{try{const p=req.query.path;if(!allowedPath(p))return res.status(403).json({error:'Unable to load this screen. Please try again.'});if(req.query.type==='doc'){const s=await db.doc(p).get();return res.json(s.exists?serialize({...s.data(),id:s.id}):null);}let q=db.collection(p);for(const c of JSON.parse(req.query.constraints||'[]')){if(c.kind==='orderBy'){if(!['createdAt','finishedAt','__name__'].includes(c.field))throw Error('Invalid sort.');q=q.orderBy(c.field,c.direction);}if(c.kind==='startAfter')q=q.startAfter(...c.values.map(v=>v?.__timestamp?new Date(v.__timestamp):v));if(c.kind==='limit')q=q.limit(Math.min(100,Math.max(1,c.count)));}const s=await q.get();res.json(s.docs.map(d=>serialize({...d.data(),id:d.id})));}catch(e){res.status(400).json({error:e.message});}});
const clients=new Map();let remoteConnections=[];
const presence=()=>Object.fromEntries(players.map(p=>[p.uid,serverless?remoteConnections.some(connection=>connection.uid===p.uid&&Date.now()-(connection.seenAt?.toMillis?.()||0)<50000):[...clients.values()].some(c=>c.uid===p.uid)]));
const emit=(res,event,value)=>{if(!res.writableEnded&&!res.destroyed)res.write(`event: ${event}\ndata: ${JSON.stringify(value)}\n\n`);};
function broadcastPresence(){for(const c of clients.values())emit(c.res,'presence',presence());}
app.get('/api/events',(req,res)=>{
  res.setHeader('Content-Type','text/event-stream');res.setHeader('Connection','keep-alive');res.setHeader('X-Accel-Buffering','no');res.flushHeaders();
  const id=randomUUID(),connection=root.collection('connections').doc(id);clients.set(id,{res,uid:req.uid,epoch:currentSessionEpoch()});for(const [p,docs]of cache)emit(res,'snapshot',{path:p,docs});broadcastPresence();
  const touch=()=>{if(serverless)connection.set({uid:req.uid,seenAt:FieldValue.serverTimestamp()}).catch(()=>{});};touch();
  const heartbeat=setInterval(()=>{res.write(': heartbeat\n\n');touch();},15000);
  const reconnect=serverless?setTimeout(()=>res.end(),45000):null;
  res.on('close',()=>{clearInterval(heartbeat);clearTimeout(reconnect);clients.delete(id);if(serverless)connection.delete().catch(()=>{});broadcastPresence();});
});
if(serverless)root.collection('connections').onSnapshot(snapshot=>{remoteConnections=snapshot.docs.map(doc=>doc.data());for(const doc of snapshot.docs)if(Date.now()-(doc.data().seenAt?.toMillis?.()||Date.now())>120000)doc.ref.delete().catch(()=>{});broadcastPresence();},()=>{});
live=createLiveState({db,root,space,serialize,broadcast:(event,value)=>{for(const c of clients.values()){
  if(event==='document'&&value.path===space&&c.epoch!==(Number(value.doc?.sessionEpoch)||0)){emit(c.res,'session-revoked',{});c.res.end();continue;}
  emit(c.res,event,value);
}}});
const cache=live.cache;
app.use(express.static(path.resolve('dist'),{index:false,setHeaders:(r,file)=>r.setHeader('Cache-Control',/sw\.js$|manifest\.webmanifest$/.test(file)?'no-cache':'public, max-age=3600')}));
app.get('/{*path}',(req,res)=>res.sendFile(path.resolve('dist/index.html')));
const server=serverless?null:app.listen(port,'0.0.0.0',()=>console.log(`Friendly Feud: http://localhost:${port}\nPrivate player codes: ${credentialPath}`));
// Finish expired Word Hunt rounds even if a browser closes at the buzzer.
let expiring=false;
const expiry=setInterval(async()=>{if(expiring)return;expiring=true;try{const pair=serverless?cache.get(space)?.[0]:(await root.get()).data();if(!pair?.activeMatch)return;const match=serverless?cache.get(space+'/matches/'+pair.activeMatch)?.[0]:(await root.collection('matches').doc(pair.activeMatch).get()).data();if(match?.game!=='hunt'||match.status!=='active'||match.endVotes?.length||match.state.mode!=='timed')return;const uid=pair.members.find(member=>match.state.started[member]&&Date.now()>=match.state.started[member]+80000&&!match.state.finished.includes(member));if(uid)await actions.makeMove({auth:{uid},data:{matchId:pair.activeMatch,moveNumber:match.moveNumber,requestId:'expiry-'+randomUUID(),position:{type:'finish'}}});}catch(error){console.error('Round expiry:',error.code||'unavailable');}finally{expiring=false;}},500);expiry.unref();
process.on('SIGTERM',async()=>{clearInterval(expiry);live.close();server?.close();if(db.close)await db.close();process.exit(0);});

export default app;
