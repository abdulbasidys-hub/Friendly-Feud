import {test} from 'node:test';
import assert from 'node:assert/strict';

test('send and receive sounds play after audio resumes, and touch interactions unlock audio',async()=>{
  const previous=globalThis.window,listeners=new Map(),notes=[];let resumes=0;
  class AudioContext{
    state='suspended';currentTime=0;destination={};
    async resume(){resumes++;await Promise.resolve();this.state='running';}
    createOscillator(){return {frequency:{setValueAtTime:value=>notes.push(value)},connect(){},start(){},stop(){}};}
    createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}
  }
  globalThis.window={AudioContext,addEventListener:(name,fn)=>listeners.set(name,fn),removeEventListener:name=>listeners.delete(name)};
  try{const {playSound,setSoundEnabled,installAudio,markLocalMove,consumeLocalMove}=await import('../src/sound.js?audio-regression');const stop=installAudio();assert(listeners.has('touchend'));playSound('send');await new Promise(resolve=>setImmediate(resolve));assert.deepEqual(notes,[500,850]);playSound('receive');assert.deepEqual(notes.slice(2),[780,620]);assert(resumes>0);playSound('drop');assert.deepEqual(notes.slice(4),[560,340,220]);markLocalMove('four',1);assert.equal(consumeLocalMove('four',1),true);assert.equal(consumeLocalMove('four',1),false);assert.equal(consumeLocalMove('other-device',1),false);setSoundEnabled(false);playSound('send');assert.equal(notes.length,7);stop();assert.equal(listeners.size,0);}finally{globalThis.window=previous;}
});
