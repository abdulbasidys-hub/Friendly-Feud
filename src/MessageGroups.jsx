import React from 'react';
import {colorInk} from './profile';

const savedColor=message=>/^#[0-9a-fA-F]{6}$/.test(message.color||'')?message.color.toLowerCase():null;

export function groupMessages(messages){
  const groups=[];
  for(const message of messages){
    const last=groups.at(-1);
    const color=savedColor(message);
    if(last?.sender===message.sender&&last.color===color)last.messages.push(message);
    else groups.push({id:message.id,sender:message.sender,color,messages:[message]});
  }
  return groups;
}

export function MessageGroups({messages,uid,name,variant='chat',onOpen}){
  return groupMessages(messages).map(group=>{
    const content=<><strong>{name(group.sender)}</strong>{group.messages.map(message=><p key={message.id}>{message.text}</p>)}</>;
    const className=`message-group ${variant==='preview'?'preview-bubble':'message'} ${group.sender===uid?'mine':''}`;
    const style=group.color?{backgroundColor:group.color,color:colorInk(group.color),'--message-ink':colorInk(group.color)}:undefined;
    const props={className,style,'data-message-color':group.color||undefined};
    return onOpen?<button key={group.id} {...props} onClick={onOpen}>{content}</button>:<div key={group.id} {...props}>{content}</div>;
  });
}
