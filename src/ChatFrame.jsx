import {useSwipeBack} from './useSwipeBack';
import React,{useLayoutEffect,useRef} from 'react';
import {X} from 'lucide-react';

export function ChatFrame({children,composer,onClose,latestId,firstId}){
  const gestureRef=useRef(null);useSwipeBack(gestureRef,onClose);
  const scroller=useRef(null),bottom=useRef(true),previous=useRef(null);
  useLayoutEffect(()=>{
    const node=scroller.current;if(!node)return;
    if(bottom.current||!previous.current)node.scrollTop=node.scrollHeight;
    else if(previous.current.firstId!==firstId&&previous.current.latestId===latestId)node.scrollTop+=node.scrollHeight-previous.current.height;
    previous.current={height:node.scrollHeight,firstId,latestId};
  },[firstId,latestId,children]);
  return <section ref={gestureRef} className="chat-panel"><header className="chat-fixed-header"><h1>Chat</h1>{onClose&&<button type="button" className="chat-close" aria-label="Return to game" onClick={onClose}><X size={22}/></button>}</header><div ref={scroller} className="chat-scrollback" onScroll={event=>{const node=event.currentTarget;bottom.current=node.scrollHeight-node.scrollTop-node.clientHeight<50;}}>{children}</div>{composer}</section>;
}
