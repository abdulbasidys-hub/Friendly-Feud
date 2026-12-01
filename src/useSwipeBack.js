import {useEffect,useRef} from 'react';

export function useSwipeBack(ref,onBack){
  const callback=useRef(onBack);callback.current=onBack;
  useEffect(()=>{
    const node=ref.current;if(!node?.addEventListener||!onBack)return;
    let gesture=null;
    const down=event=>{
      if(event.isPrimary===false){gesture=null;return;}
      if(event.button!==undefined&&event.button!==0)return;
      const bounds=node.getBoundingClientRect();
      if(event.clientX-bounds.left>28||event.clientX<bounds.left||event.target?.closest?.('input,textarea,select,[contenteditable="true"]'))return;
      gesture={x:event.clientX,y:event.clientY,id:event.pointerId,width:bounds.width,claimed:false};
    };
    const move=event=>{
      if(!gesture||event.pointerId!==gesture.id)return;
      const dx=event.clientX-gesture.x,dy=Math.abs(event.clientY-gesture.y);
      if(!gesture.claimed&&(dy>24&&dy>Math.abs(dx)||dx< -15)){gesture=null;return;}
      if(dx>14&&dx>dy*1.5){gesture.claimed=true;try{node.setPointerCapture(event.pointerId);}catch{}if(event.cancelable)event.preventDefault();event.stopPropagation();}
    };
    const up=event=>{
      if(!gesture||event.pointerId!==gesture.id)return;
      const saved=gesture;gesture=null;
      try{node.releasePointerCapture(event.pointerId);}catch{}
      const dx=event.clientX-saved.x,dy=Math.abs(event.clientY-saved.y);
      if(dx<Math.min(96,Math.max(64,saved.width*.2))||dx<dy*1.5||dy>65)return;
      if(event.cancelable)event.preventDefault();event.stopPropagation();
      // Suppress the synthetic click after the finger is released on the new page.
      const owner=node.ownerDocument||globalThis.document;
      if(owner?.addEventListener){const block=click=>{click.preventDefault();click.stopPropagation();owner.removeEventListener('click',block,true);};owner.addEventListener('click',block,true);setTimeout(()=>owner.removeEventListener('click',block,true),350);}
      callback.current?.();
    };
    const cancel=()=>{gesture=null;};
    node.addEventListener('pointerdown',down,true);node.addEventListener('pointermove',move,{capture:true,passive:false});node.addEventListener('pointerup',up,true);node.addEventListener('pointercancel',cancel,true);
    return()=>{node.removeEventListener('pointerdown',down,true);node.removeEventListener('pointermove',move,true);node.removeEventListener('pointerup',up,true);node.removeEventListener('pointercancel',cancel,true);};
  },[ref,Boolean(onBack)]);
}
