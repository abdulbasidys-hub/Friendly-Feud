import {useEffect} from 'react';

const editable=element=>Boolean(element?.matches?.('input,textarea,[contenteditable="true"]'));
export function useGameViewport(){
  useEffect(()=>{
    const root=document.documentElement,body=document.body,previous=body.dataset.gameRoom;
    let base=null,editing=editable(document.activeElement),keyboardSession=editing;
    body.dataset.gameRoom='open';window.scrollTo?.(0,0);
    const update=()=>{
      const view=window.visualViewport,current={height:view?.height||window.innerHeight,width:view?.width||window.innerWidth,top:view?.offsetTop||0,left:view?.offsetLeft||0};
      const typing=editing||editable(document.activeElement);if(typing)keyboardSession=true;const occluded=keyboardSession&&base&&current.height<base.height-80;
      // Keep the full game dimensions through focus, keyboard animation and blur.
      // Only the composer follows the visible bottom edge of the keyboard.
      if(!base||(!typing&&!occluded)||(!typing&&Math.abs(current.width-base.width)>80))base=current;
      if(!typing&&!occluded)keyboardSession=false;
      const lift=Math.max(0,base.top+base.height-current.top-current.height);
      for(const [key,value]of Object.entries(base))root.style.setProperty('--room-'+key,value+'px');
      root.style.setProperty('--keyboard-lift',lift+'px');
      if(lift>80)body.dataset.gameKeyboard='open';else delete body.dataset.gameKeyboard;
    };
    const focusIn=event=>{if(editable(event.target))editing=true;update();};
    const focusOut=()=>{editing=false;update();};
    update();window.addEventListener('resize',update);window.addEventListener('orientationchange',update);window.visualViewport?.addEventListener('resize',update);window.visualViewport?.addEventListener('scroll',update);document.addEventListener?.('focusin',focusIn);document.addEventListener?.('focusout',focusOut);
    return()=>{window.removeEventListener('resize',update);window.removeEventListener('orientationchange',update);window.visualViewport?.removeEventListener('resize',update);window.visualViewport?.removeEventListener('scroll',update);document.removeEventListener?.('focusin',focusIn);document.removeEventListener?.('focusout',focusOut);for(const key of ['height','width','top','left'])root.style.removeProperty('--room-'+key);root.style.removeProperty('--keyboard-lift');delete body.dataset.gameKeyboard;if(previous===undefined)delete body.dataset.gameRoom;else body.dataset.gameRoom=previous;};
  },[]);
}
