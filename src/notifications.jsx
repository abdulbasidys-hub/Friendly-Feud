import React,{useEffect,useRef,useState} from 'react';
import {Bell,ArrowUpRight,X} from 'lucide-react';
import {playSound} from './sound';
import {gameInfo} from '../functions/catalog';

let knownEndpoint=null;
const inForeground=()=>{const mobile=/Android|iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1;return document.visibilityState==='visible'&&(mobile||document.hasFocus());};
const supported=()=>typeof window!=='undefined'&&window.isSecureContext&&'Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window;
const iosNeedsInstall=()=>typeof navigator!=='undefined'&&/iPad|iPhone|iPod/.test(navigator.userAgent)&&!navigator.standalone&&!window.matchMedia?.('(display-mode: standalone)').matches;
async function api(route,body){const response=await fetch('/api/notifications/'+route,{...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)}),value=await response.json();if(!response.ok)throw Error(value.error||'Unable to update notifications');return value;}
const registration=async()=>{await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});return navigator.serviceWorker.ready;};
function keyBytes(key){const raw=atob(key.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,char=>char.charCodeAt(0));}

export async function restoreNotifications(){
  if(!supported()||Notification.permission!=='granted')return false;
  let timer,reg;try{reg=await Promise.race([registration(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Notification setup timed out. Try again')),12000);})]);}finally{clearTimeout(timer);}
  const sub=await reg.pushManager.getSubscription();if(!sub)return false;
  await api('subscribe',{subscription:sub.toJSON(),foreground:inForeground(),observedAt:Date.now()});knownEndpoint=sub.endpoint;window.dispatchEvent(new Event('feud-subscription-ready'));return true;
}
export function NotificationsSettings({uid,compact=false}){
  const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[tested,setTested]=useState(false);
  useEffect(()=>{let alive=true;const restore=()=>{if(document.visibilityState==='hidden')return;restoreNotifications().then(ok=>{if(alive){setEnabled(ok);setError('');}}).catch(error=>{if(alive){setEnabled(false);setError(error.message);}});};restore();document.addEventListener('visibilitychange',restore);return()=>{alive=false;document.removeEventListener('visibilitychange',restore);};},[uid]);
  async function toggle(){
    setBusy(true);setError('');setTested(false);
    try{
      if(iosNeedsInstall())throw Error('Add Friendly Feud to your Home Screen, open it there, then enable notifications');
      if(!supported())throw Error('This browser does not support notifications on this device');
      if(!enabled&&await Notification.requestPermission()!=='granted')throw Error('Allow notifications in your device or browser settings, then try again');
      const reg=await registration();let sub=await reg.pushManager.getSubscription();
      if(enabled){if(sub){await api('unsubscribe',{endpoint:sub.endpoint});await sub.unsubscribe();}knownEndpoint=null;setEnabled(false);}
      else{const {publicKey}=await api('key');sub ||= await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(publicKey)});await api('subscribe',{subscription:sub.toJSON(),foreground:inForeground(),observedAt:Date.now()});knownEndpoint=sub.endpoint;window.dispatchEvent(new Event('feud-subscription-ready'));setEnabled(true);}
    }catch(error){setError(error.message);}finally{setBusy(false);}
  }
  async function test(){setBusy(true);setError('');try{const reg=await registration(),sub=await reg.pushManager.getSubscription();if(!sub)throw Error('Enable notifications first');const result=await api('test',{endpoint:sub.endpoint});if(result.foreground){window.dispatchEvent(new Event('feud-test-notification'));setTested('in-app');}else setTested('background');}catch(error){setError(error.message);}finally{setBusy(false);}}
  if(compact&&enabled)return null;
  return <section className={compact?'notification-prompt':'notification-settings'}><div><Bell size={19}/>{!compact&&<strong>Notifications</strong>}</div>{!compact&&<p>Messages, turns and game challenges</p>}<button type="button" className="button secondary" disabled={busy} onClick={toggle}>{busy?'Updating':enabled?'Disable on this device':'Enable notifications'}</button>{enabled&&<><small role="status">Enabled on this device</small><button type="button" className="text-button" disabled={busy} onClick={test}>Send test notification</button></>}{tested&&<small role="status">{tested==='in-app'?'Test notification shown in app':'Test notification sent'}</small>}{error&&<p role="alert">{error}</p>}</section>;
}

export function useActivityNotifications({uid,messages,match,name,onOpen,currentGameId=null}){
  const [notice,setNotice]=useState(null),previousMessages=useRef(undefined),previousMatch=useRef(null),currentUid=useRef(uid),since=useRef(Date.now());
  useEffect(()=>{if(currentUid.current!==uid){previousMessages.current=undefined;previousMatch.current=null;setNotice(null);currentUid.current=uid;since.current=Date.now();}},[uid]);
  useEffect(()=>{
    if(!uid)return;const latest=messages[0],previous=previousMessages.current;
    if(previous!==undefined&&latest&&latest.id!==previous&&latest.sender!==uid&&(latest.createdAt?.toMillis?.()||0)>=since.current&&document.visibilityState!=='hidden')setNotice({title:name(latest.sender),body:'Sent you a message',screen:'chat'});
    previousMessages.current=latest?.id||null;
  },[messages,uid]);
  useEffect(()=>{
    const old=previousMatch.current;
    if(uid&&match&&currentGameId!==match.id&&old?.id!==match.id&&match.creator&&match.creator!==uid&&match.status==='active'&&match.moveNumber===0&&document.visibilityState!=='hidden')setNotice({title:name(match.creator),body:`Challenged you to ${gameInfo(match.game)?.name||'a game'}`,screen:'match',matchId:match.id});
    if(uid&&match&&currentGameId!==match.id&&old?.id===match.id&&match.moveNumber>old.moveNumber&&match.lastActor&&match.lastActor!==uid&&document.visibilityState!=='hidden')setNotice({title:name(match.lastActor),body:`Made a move in ${gameInfo(match.game)?.name||'your game'}`,screen:'match',matchId:match.id});
    previousMatch.current=match?{id:match.id,moveNumber:match.moveNumber}:null;
  },[match?.id,match?.moveNumber,uid,currentGameId]);
  useEffect(()=>{if(!uid||!supported()||Notification.permission!=='granted')return;let alive=true;restoreNotifications().catch(()=>{});return()=>{alive=false;};},[uid]);
  useEffect(()=>{
    if(!uid||!supported())return;
    const report=event=>{if(!knownEndpoint)return;const foreground=event?.type==='pagehide'?false:inForeground();fetch('/api/notifications/activity',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:knownEndpoint,foreground,observedAt:Date.now()}),keepalive:true,signal:AbortSignal.timeout(8000)}).catch(()=>{});};
    const test=()=>{setNotice({title:'Friendly Feud',body:'Notifications are ready',screen:'settings'});playSound('receive');};
    const events=['focus','blur','pagehide','pageshow','feud-subscription-ready'];for(const event of events)window.addEventListener(event,report);document.addEventListener('visibilitychange',report);window.addEventListener('feud-test-notification',test);
    const timer=setInterval(()=>{if(inForeground())report();},10000);report();
    return()=>{clearInterval(timer);for(const event of events)window.removeEventListener(event,report);document.removeEventListener('visibilitychange',report);window.removeEventListener('feud-test-notification',test);if(knownEndpoint)fetch('/api/notifications/activity',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:knownEndpoint,foreground:false,observedAt:Date.now()}),keepalive:true}).catch(()=>{});};
  },[uid]);
  useEffect(()=>{if(currentGameId)setNotice(current=>current?.screen==='match'&&current.matchId===currentGameId?null:current);},[currentGameId]);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(null),6000);return()=>clearTimeout(timer);},[notice]);
  return notice&&!(notice.screen==='match'&&notice.matchId===currentGameId)?<div className="activity-notice" role="status"><button className="activity-open" onClick={()=>{onOpen(notice);setNotice(null);}}><Bell size={20}/><span><strong>{notice.title}</strong><span>{notice.body}</span></span><ArrowUpRight size={16}/></button><button className="activity-dismiss" aria-label="Dismiss notification" onClick={()=>setNotice(null)}><X size={17}/></button></div>:null;
}
