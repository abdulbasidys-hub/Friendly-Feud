import {test} from 'node:test';
import assert from 'node:assert/strict';
import React,{useRef} from 'react';
import {create,act} from 'react-test-renderer';
import {useSwipeBack} from '../src/useSwipeBack.js';

test('edge swipes go back while vertical scrolling, board gestures and input selection stay independent',async()=>{
  const events=new Map();let backs=0,renderer;
  const node={addEventListener:(name,fn)=>events.set(name,fn),removeEventListener:name=>events.delete(name),getBoundingClientRect:()=>({left:0,width:390}),setPointerCapture(){},releasePointerCapture(){}};
  function Screen(){const ref=useRef(null);useSwipeBack(ref,()=>backs++);return React.createElement('section',{ref});}
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const event=(x,y,input=false)=>({clientX:x,clientY:y,pointerId:1,isPrimary:true,button:0,cancelable:true,preventDefault(){},stopPropagation(){},target:{closest:()=>input?{}:null}});
  try{await act(()=>renderer=create(React.createElement(Screen),{createNodeMock:()=>node}));
    events.get('pointerdown')(event(5,100));events.get('pointermove')(event(110,108));await act(()=>events.get('pointerup')(event(110,108)));assert.equal(backs,1);
    events.get('pointerdown')(event(150,100));events.get('pointermove')(event(280,100));await act(()=>events.get('pointerup')(event(280,100)));assert.equal(backs,1,'Horizontal game gestures away from the edge never navigate');
    events.get('pointerdown')(event(5,100));events.get('pointermove')(event(8,210));await act(()=>events.get('pointerup')(event(8,210)));assert.equal(backs,1);
    events.get('pointerdown')(event(5,100,true));events.get('pointermove')(event(120,100,true));await act(()=>events.get('pointerup')(event(120,100,true)));assert.equal(backs,1);
    events.get('pointerdown')(event(5,100));events.get('pointermove')(event(30,101));await act(()=>events.get('pointerup')(event(30,101)));assert.equal(backs,1,'Short taps/drags should not navigate');
  }finally{if(renderer)await act(()=>renderer.unmount());}
});
