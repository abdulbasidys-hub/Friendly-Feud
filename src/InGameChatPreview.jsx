import React from 'react';
import {MessageGroups} from './MessageGroups';

export function latestFromEach(messages,members,count=2){
  return members.flatMap(uid=>messages.filter(message=>message.sender===uid).sort((a,b)=>(b.createdAt?.toMillis?.()||b.createdAtMs||0)-(a.createdAt?.toMillis?.()||a.createdAtMs||0)||b.id.localeCompare(a.id)).slice(0,count)).sort((a,b)=>(a.createdAt?.toMillis?.()||a.createdAtMs||0)-(b.createdAt?.toMillis?.()||b.createdAtMs||0)||a.id.localeCompare(b.id));
}
export function InGameChatPreview({messages,uid,members}){
  return <div className="preview-messages" aria-label="Last two messages from each player">{[...members.filter(member=>member!==uid),uid].map(member=><div key={member} className={`preview-lane ${member===uid?'mine':''}`}><MessageGroups messages={latestFromEach(messages,[member])} uid={uid} variant="preview"/></div>)}</div>;
}
