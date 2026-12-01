import * as webpush from 'web-push';
import {createHash,randomUUID} from 'node:crypto';

export function subscriptionId(endpoint){return createHash('sha256').update(endpoint).digest('hex');}
const isForeground=device=>device.foreground===true&&Number(device.foregroundUntil)>Date.now();
const activityStamp=value=>typeof value==='number'&&Number.isFinite(value)&&Math.abs(value-Date.now())<300000?value:Date.now();
export function validSubscription(value){
  try{
    const url=new URL(value.endpoint),hosts=['fcm.googleapis.com','push.services.mozilla.com','push.apple.com','notify.windows.com'];
    return url.protocol==='https:'&&!url.username&&!url.password&&!url.port&&value.endpoint.length<2048&&hosts.some(host=>url.hostname===host||url.hostname.endsWith('.'+host))&&
      /^[A-Za-z0-9_-]+$/.test(value.keys?.p256dh||'')&&Buffer.from(value.keys.p256dh,'base64url').length===65&&
      /^[A-Za-z0-9_-]+$/.test(value.keys?.auth||'')&&Buffer.from(value.keys.auth,'base64url').length===16;
  }catch{return false;}
}

export function createPushService({db,cloud=db,space='spaces/our-space',send=webpush.sendNotification}){
  const root=db.doc(space),subscriptions=cloud.doc(space).collection('pushSubscriptions'),config=cloud.doc('serverSettings/friendly-feud-push');
  let keysPromise;
  function keys(){return keysPromise ||= cloud.runTransaction(async tx=>{const saved=await tx.get(config);if(saved.exists)return saved.data();const generated=webpush.generateVAPIDKeys();tx.create(config,generated);return generated;}).catch(error=>{keysPromise=null;throw error;});}
  async function subscribe(uid,subscription,foreground=false,observedAt){
    if(!validSubscription(subscription))throw Error('This notification subscription is invalid');
    const clean={endpoint:subscription.endpoint,keys:{auth:subscription.keys.auth,p256dh:subscription.keys.p256dh}};
    const now=Date.now(),stamp=activityStamp(observedAt),ref=subscriptions.doc(subscriptionId(clean.endpoint));
    await cloud.runTransaction(async tx=>{const old=(await tx.get(ref)).data(),newer=old?.uid===uid&&old.activityAt>stamp;tx.set(ref,{uid,subscription:clean,updatedAt:now,foreground:newer?old.foreground:foreground===true,foregroundUntil:newer?old.foregroundUntil:foreground===true?now+25000:0,activityAt:newer?old.activityAt:stamp});});
  }
  async function activity(uid,endpoint,foreground,observedAt){
    if(typeof endpoint!=='string'||endpoint.length>2048||typeof foreground!=='boolean')throw Error('Invalid notification activity');
    const ref=subscriptions.doc(subscriptionId(endpoint));
    const stamp=activityStamp(observedAt);return cloud.runTransaction(async tx=>{const saved=(await tx.get(ref)).data();if(saved?.uid!==uid||saved.activityAt>stamp)return false;tx.update(ref,{foreground,foregroundUntil:foreground?Date.now()+25000:0,activityAt:stamp});return true;});
  }
  async function unsubscribe(uid,endpoint){
    if(typeof endpoint!=='string'||endpoint.length>2048)throw Error('Invalid notification device');
    const ref=subscriptions.doc(subscriptionId(endpoint));await cloud.runTransaction(async tx=>{const doc=await tx.get(ref);if(doc.data()?.uid===uid)tx.delete(ref);});
  }
  async function deliver(id){
    if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,230}$/.test(id))return;
    const ref=root.collection('notificationEvents').doc(id),saved=(await ref.get()).data();
    if(!saved||['sent','discarded','in-app'].includes(saved.status))return;
    const created=saved.createdAt?.toMillis?.()||0;
    if(created&&Date.now()-created>10*60*1000){await ref.update({status:'discarded'});return;}
    const devices=await subscriptions.where('uid','==',saved.recipient).get();
    if(devices.empty){await ref.update({status:'no-devices'});return;}
    const backgroundDevices=devices.docs.filter(device=>!isForeground(device.data()));
    if(!backgroundDevices.length){await ref.update({status:'in-app'});return;}
    const credentials=await keys(),token=randomUUID(),now=Date.now();
    const claimed=await db.runTransaction(async tx=>{const current=(await tx.get(ref)).data();if(!current||current.status==='sent'||current.status==='discarded'||current.leaseUntil>now)return false;tx.update(ref,{status:'sending',leaseUntil:now+20000,lease:token});return true;});
    if(!claimed)return;
    const payload=JSON.stringify({title:saved.title,body:saved.body,url:saved.url,tag:saved.tag,recipient:saved.recipient});
    const results=await Promise.all(backgroundDevices.map(async device=>{
      for(let attempt=0;attempt<2;attempt++){
        try{await send(device.data().subscription,payload,{vapidDetails:{subject:'https://friendlyfeud.vercel.app',...credentials},TTL:300,urgency:'high',timeout:8000});return true;}
        catch(error){
          if([404,410].includes(error.statusCode)){await device.ref.delete();return true;}
          if(attempt===0&&(!error.statusCode||error.statusCode===429||error.statusCode>=500)){await new Promise(resolve=>setTimeout(resolve,250));continue;}
          await device.ref.update({lastError:Number(error.statusCode)||String(error.code||'delivery-failed'),lastFailure:Date.now()});return false;
        }
      }
    }));
    await db.runTransaction(async tx=>{const latest=(await tx.get(ref)).data();if(latest?.lease===token)tx.update(ref,{status:results.every(Boolean)?'sent':'pending',lastError:results.every(Boolean)?null:'delivery-failed',leaseUntil:0});});
  }
  async function testDevice(uid,endpoint){
    if(typeof endpoint!=='string'||endpoint.length>2048)throw Error('Enable notifications on this device first');
    const ref=subscriptions.doc(subscriptionId(endpoint)),saved=(await ref.get()).data();
    if(saved?.uid!==uid)throw Error('Enable notifications on this device first');
    if(isForeground(saved))return {foreground:true};
    try{await send(saved.subscription,JSON.stringify({title:'Friendly Feud',body:'Notifications are ready',url:'/',tag:'notification-test',recipient:uid}),{vapidDetails:{subject:'https://friendlyfeud.vercel.app',...await keys()},TTL:60,urgency:'high',timeout:8000});}
    catch(error){if([404,410].includes(error.statusCode))await ref.delete();throw Error('The device rejected the notification. Disable and enable notifications, then try again');}
  }
  return {publicKey:async()=>(await keys()).publicKey,subscribe,unsubscribe,activity,deliver,testDevice};
}
