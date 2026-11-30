import React,{useEffect,useRef,useState} from 'react';
import {Bell,ArrowUpRight,X} from 'lucide-react';
import {gameInfo} from '../functions/catalog';

const supported=()=>typeof window!=='undefined'&&window.isSecureContext&&'Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window;
const iosNeedsInstall=()=>typeof navigator!=='undefined'&&/iPad|iPhone|iPod/.test(navigator.userAgent)&&!navigator.standalone&&!window.matchMedia?.('(display-mode: standalone)').matches;
async function api(route,body){const response=await fetch('/api/notifications/'+route,{...(body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(15000)}),value=await response.json();if(!response.ok)throw Error(value.error||'Unable to update notifications');return value;}
const registration=async()=>{await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});return navigator.serviceWorker.ready;};
function keyBytes(key){const raw=atob(key.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(raw,char=>char.charCodeAt(0));}

export function NotificationsSettings({uid}){
  const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  useEffect(()=>{let alive=true;if(supported())navigator.serviceWorker.getRegistration().then(async reg=>{const sub=await reg?.pushManager.getSubscription();if(alive)setEnabled(Boolean(sub)&&Notification.permission==='granted');}).catch(()=>{});return()=>{alive=false;};},[uid]);
  async function toggle(){
    setBusy(true);setError('');
    try{
      if(iosNeedsInstall())throw Error('Add Friendly Feud to your Home Screen, open it there, then enable notifications');
      if(!supported())throw Error('This browser does not support notifications on this device');
      if(!enabled&&await Notification.requestPermission()!=='granted')throw Error('Allow notifications in your device or browser settings, then try again');
      const reg=await registration();let sub=await reg.pushManager.getSubscription();
      if(enabled){if(sub){await api('unsubscribe',{endpoint:sub.endpoint});await sub.unsubscribe();}setEnabled(false);}
      else{const {publicKey}=await api('key');sub ||= await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:keyBytes(publicKey)});await api('subscribe',{subscription:sub.toJSON()});setEnabled(true);}
    }catch(error){setError(error.message);}finally{setBusy(false);}
  }
  return <section className="notification-settings"><div><Bell size={19}/><strong>Notifications</strong></div><p>Messages and game moves</p><button type="button" className="button secondary" disabled={busy} onClick={toggle}>{busy?'Updating…':enabled?'Disable on this device':'Enable notifications'}</button>{enabled&&<small role="status">Enabled on this device</small>}{error&&<p role="alert">{error}</p>}</section>;
}

export function useActivityNotifications({uid,messages,match,name,onOpen}){
  const [notice,setNotice]=useState(null),previousMessages=useRef(undefined),previousMatch=useRef(null),currentUid=useRef(uid),since=useRef(Date.now());
  useEffect(()=>{if(currentUid.current!==uid){previousMessages.current=undefined;previousMatch.current=null;setNotice(null);currentUid.current=uid;since.current=Date.now();}},[uid]);
  useEffect(()=>{
    if(!uid)return;const latest=messages[0],previous=previousMessages.current;
    if(previous!==undefined&&latest&&latest.id!==previous&&latest.sender!==uid&&(latest.createdAt?.toMillis?.()||0)>=since.current&&document.visibilityState!=='hidden')setNotice({title:name(latest.sender),body:'Sent you a message',screen:'chat'});
    previousMessages.current=latest?.id||null;
  },[messages,uid]);
  useEffect(()=>{
    const old=previousMatch.current;
    if(uid&&match&&old?.id===match.id&&match.moveNumber>old.moveNumber&&match.lastActor&&match.lastActor!==uid&&document.visibilityState!=='hidden')setNotice({title:name(match.lastActor),body:`Made a move in ${gameInfo(match.game)?.name||'your game'}`,screen:'match',matchId:match.id});
    previousMatch.current=match?{id:match.id,moveNumber:match.moveNumber}:null;
  },[match?.id,match?.moveNumber,uid]);
  useEffect(()=>{if(!uid||!supported()||Notification.permission!=='granted')return;let alive=true;navigator.serviceWorker.getRegistration().then(async reg=>{const sub=await reg?.pushManager.getSubscription();if(alive&&sub)await api('subscribe',{subscription:sub.toJSON()});}).catch(()=>{});return()=>{alive=false;};},[uid]);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(null),6000);return()=>clearTimeout(timer);},[notice]);
  return notice?<div className="activity-notice" role="status"><button className="activity-open" onClick={()=>{onOpen(notice);setNotice(null);}}><Bell size={20}/><span><strong>{notice.title}</strong><span>{notice.body}</span></span><ArrowUpRight size={16}/></button><button className="activity-dismiss" aria-label="Dismiss notification" onClick={()=>setNotice(null)}><X size={17}/></button></div>:null;
}
