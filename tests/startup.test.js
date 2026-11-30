import {test} from 'node:test';
import assert from 'node:assert/strict';
test('a missing hosted API reports a usable error and session restoration can retry successfully',async()=>{
  const saved={fetch:globalThis.fetch,EventSource:globalThis.EventSource};let ready=false;
  globalThis.EventSource=class{addEventListener(){}};
  globalThis.fetch=async()=>ready?{ok:true,status:200,json:async()=>({user:null,players:[{uid:'friend-one',name:'One'},{uid:'friend-two',name:'Two'}]})}:{ok:false,status:404,json:async()=>{throw new SyntaxError('Not JSON');}};
  try{const api=await import('../src/api.js?startup-recovery');await assert.rejects(api.persistenceReady,/app server is unavailable/);let restored='pending';const stop=api.onAuthStateChanged(api.auth,user=>{restored=user;});await new Promise(resolve=>setImmediate(resolve));assert.equal(restored,'pending');ready=true;await api.retrySession();assert.equal(restored,null);assert.equal(api.getPlayers().length,2);stop();}finally{Object.assign(globalThis,saved);}
});
test('login and returning sessions seed the space before notifying the UI without another data request',async()=>{
  const saved={fetch:globalThis.fetch,EventSource:globalThis.EventSource};
  globalThis.EventSource=class{addEventListener(){}};
  const bootstrap={user:{uid:'friend-one'},players:[{uid:'friend-one'},{uid:'friend-two'}],pair:{id:'our-space',members:['friend-one','friend-two'],activeMatch:'active',matchRevision:2},match:{id:'active',game:'four',moveNumber:4,revision:4,turn:'friend-one'}};
  try{for(const returning of [false,true]){const calls=[];globalThis.fetch=async url=>{calls.push(url);return {ok:true,status:200,json:async()=>returning||url==='/api/login'?bootstrap:{user:null,players:bootstrap.players}};};
    const api=await import('../src/api.js?bootstrap-'+returning);await api.persistenceReady;let pair,match;
    if(!returning)await api.signInWithEmailAndPassword(api.auth,'friend-one','test-code');
    const stop=api.onSnapshot(api.doc(api.db,'spaces/our-space'),snapshot=>{pair=snapshot.data();}),stopMatch=api.onSnapshot(api.doc(api.db,'spaces/our-space/matches/active'),snapshot=>{match=snapshot.data();});
    assert.deepEqual(pair.members,['friend-one','friend-two']);assert.equal(match.moveNumber,4);assert.equal(calls.some(url=>url.startsWith('/api/data')),false);assert.equal(calls.length,returning?1:2);stop();stopMatch();
  }}finally{Object.assign(globalThis,saved);}
});

test('a saved profile immediately updates subscribed names and the player picker without waiting for SSE',async()=>{
  const saved={fetch:globalThis.fetch,EventSource:globalThis.EventSource};
  globalThis.EventSource=class{addEventListener(){}};
  const pair={id:'our-space',members:['a','b'],profiles:{a:{name:'Old',color:'#00aaff'},b:{name:'Other',color:'#ff5577'}}};
  globalThis.fetch=async url=>({ok:true,status:200,json:async()=>url==='/api/session'?{user:{uid:'a'},players:[{uid:'a',name:'Old'},{uid:'b',name:'Other'}],pair}:{name:'Nightfall',color:'#00aaff',soundEnabled:true}});
  try{const api=await import('../src/api.js?profile-immediate');await api.persistenceReady;let current;
    const stop=api.onSnapshot(api.doc(api.db,'spaces/our-space'),snapshot=>{current=snapshot.data();});
    await api.call('updateProfile',{name:'Nightfall',color:'#00aaff',soundEnabled:true});
    assert.equal(current.profiles.a.name,'Nightfall');assert.equal(current.profiles.b.name,'Other');assert.equal(api.getPlayers()[0].name,'Nightfall');stop();
  }finally{Object.assign(globalThis,saved);}
});
