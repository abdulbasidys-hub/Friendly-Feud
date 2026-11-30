import React from 'react';
import {Maximize2} from 'lucide-react';
import {colorInk} from './profile';

export function latestMessage(messages){
  return [...messages].sort((a,b)=>(b.createdAt?.toMillis?.()||b.createdAtMs||0)-(a.createdAt?.toMillis?.()||a.createdAtMs||0)||b.id.localeCompare(a.id))[0]||null;
}
export function InGameChatPreview({messages,uid,onOpen}){
  const message=latestMessage(messages);if(!message)return null;
  const color=/^#[0-9a-fA-F]{6}$/.test(message.color||'')?message.color:null;
  return <button type="button" className={`preview-messages latest-message ${message.sender===uid?'mine':''}`} aria-label="Open chat" onClick={onOpen} style={color?{backgroundColor:color,color:colorInk(color)}:undefined}><p>{message.text}</p><Maximize2 size={15} aria-hidden="true"/></button>;
}
