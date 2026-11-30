import React from 'react';

export function groupMessages(messages){
  const groups=[];
  for(const message of messages){
    const last=groups.at(-1);
    if(last?.sender===message.sender)last.messages.push(message);
    else groups.push({id:message.id,sender:message.sender,messages:[message]});
  }
  return groups;
}

export function MessageGroups({messages,uid,name,variant='chat',onOpen}){
  return groupMessages(messages).map(group=>{
    const content=<><strong>{name(group.sender)}</strong>{group.messages.map(message=><p key={message.id}>{message.text}</p>)}</>;
    const className=`message-group ${variant==='preview'?'preview-bubble':'message'} ${group.sender===uid?'mine':''}`;
    return onOpen?<button key={group.id} className={className} onClick={onOpen}>{content}</button>:<div key={group.id} className={className}>{content}</div>;
  });
}
