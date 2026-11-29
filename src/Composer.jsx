import React,{useRef,useState} from 'react';
import {MessagesSquare,Send} from 'lucide-react';
import {useLocal} from './useLocal';

export function Composer({uid,action,busy,openChat,dismissKeyboard=false}){
  const [draft,setDraft]=useLocal(`chat-draft-${uid}`),[sending,setSending]=useState(false),input=useRef(null),locked=useRef(false);
  async function send(event){
    event.preventDefault();if(!draft.trim()||busy||locked.current)return;
    locked.current=true;setSending(true);
    try{await action('sendMessage',{text:draft},()=>{setDraft('');if(dismissKeyboard)input.current?.blur();});}
    finally{locked.current=false;setSending(false);}
  }
  return <div className="composer-wrap">{sending&&<div className="pending-send" role="status">Sending your message…</div>}<form className="composer" onSubmit={send}>{openChat&&<button type="button" className="composer-chat" aria-label="Open full chat" onClick={openChat}><MessagesSquare size={20}/></button>}<input ref={input} aria-label="Message your friend" maxLength={4000} placeholder="A little message for your friend…" value={draft} onChange={event=>setDraft(event.target.value)}/><button className="send-button" aria-label="Send message" onPointerDown={event=>{if(dismissKeyboard)event.preventDefault();}} disabled={!draft.trim()||busy||sending}>{sending?<span className="tiny-loader"/>:<Send size={18}/>}</button></form></div>;
}
