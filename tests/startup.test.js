import {test} from 'node:test';
import assert from 'node:assert/strict';
test('a missing hosted API reports a usable error and session restoration can retry successfully',async()=>{
  const saved={fetch:globalThis.fetch,EventSource:globalThis.EventSource};let ready=false;
  globalThis.EventSource=class{addEventListener(){}};
  globalThis.fetch=async()=>ready?{ok:true,status:200,json:async()=>({user:null,players:[{uid:'friend-one',name:'One'},{uid:'friend-two',name:'Two'}]})}:{ok:false,status:404,json:async()=>{throw new SyntaxError('Not JSON');}};
  try{const api=await import('../src/api.js?startup-recovery');await assert.rejects(api.persistenceReady,/app server is unavailable/);let restored='pending';const stop=api.onAuthStateChanged(api.auth,user=>{restored=user;});await new Promise(resolve=>setImmediate(resolve));assert.equal(restored,'pending');ready=true;await api.retrySession();assert.equal(restored,null);assert.equal(api.getPlayers().length,2);stop();}finally{Object.assign(globalThis,saved);}
});
