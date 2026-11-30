import {useEffect} from 'react';

export function useKeyboardViewport(){
  useEffect(()=>{
    let baseline=window.innerHeight,oldWidth=window.innerWidth,shifted=null,shift=0;
    const editable=()=>document.activeElement?.matches?.('input,textarea,select,[contenteditable="true"]');
    const update=()=>{
      const view=window.visualViewport,height=view?.height||window.innerHeight,top=view?.offsetTop||0;
      if(Math.abs(window.innerWidth-oldWidth)>80){baseline=window.innerHeight;oldWidth=window.innerWidth;}
      if(!editable()&&height>=baseline-80)baseline=window.innerHeight;
      const keyboard=baseline-height-top>80;
      document.documentElement.style.setProperty('--app-height',baseline+'px');
      if(keyboard)document.body.dataset.keyboard='open';else delete document.body.dataset.keyboard;
      const composer=editable()?document.activeElement.closest?.('.chat-panel .composer-wrap'):null;
      if(shifted&&shifted!==composer){shifted.style.removeProperty('--composer-lift');shifted=null;shift=0;}
      if(composer){const originalBottom=composer.getBoundingClientRect().bottom+(shifted===composer?shift:0);shift=keyboard?Math.max(0,originalBottom-top-height):0;composer.style.setProperty('--composer-lift',shift+'px');shifted=composer;}
    };
    update();window.addEventListener('resize',update);window.visualViewport?.addEventListener('resize',update);window.visualViewport?.addEventListener('scroll',update);document.addEventListener('focusin',update);document.addEventListener('focusout',update);
    return()=>{window.removeEventListener('resize',update);window.visualViewport?.removeEventListener('resize',update);window.visualViewport?.removeEventListener('scroll',update);document.removeEventListener('focusin',update);document.removeEventListener('focusout',update);shifted?.style.removeProperty('--composer-lift');delete document.body.dataset.keyboard;document.documentElement.style.removeProperty('--app-height');};
  },[]);
}
