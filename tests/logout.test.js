import {test} from 'node:test';
import assert from 'node:assert/strict';
test('revoked sessions close live streams, return clients to login and clear private drafts',async()=>{
  const saved={fetch:globalThis.fetch,EventSource:globalThis.EventSource,localStorage:globalThis.localStorage,sessionStorage:globalThis.sessionStorage};let stream;
  const values=new Map([['chat-draft-a','Old chat draft'],['game-old-a','Old game draft'],['word-game-old-a','Old word draft'],['unrelated','keep']]);
  globalThis.localStorage={get length(){return values.size;},key:index=>[...values.keys()][index],getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};globalThis.sessionStorage={removeItem(){}};
  globalThis.EventSource=class{constructor(){stream=this;this.events={};this.closed=false;}addEventListener(name,fn){this.events[name]=fn;}close(){this.closed=true;}};
  let session={user:{uid:'a'},players:[],dataGeneration:'new-testing-run'};globalThis.fetch=async()=>({ok:true,status:200,json:async()=>session});
  try{const api=await import('../src/api.js?logout-check');await api.persistenceReady;assert.equal(values.has('chat-draft-a'),false);assert.equal(values.has('game-old-a'),false);assert.equal(values.has('word-game-old-a'),false);assert.equal(values.get('unrelated'),'keep');const auth=[];api.onAuthStateChanged(api.auth,user=>auth.push(user));await new Promise(resolve=>setImmediate(resolve));values.set('chat-draft-a','Private draft');session={user:null,players:[]};stream.onerror();await new Promise(resolve=>setImmediate(resolve));assert.equal(stream.closed,true);assert.equal(api.auth.currentUser,null);assert.equal(auth.at(-1),null);assert.equal(values.has('chat-draft-a'),false);assert.equal(values.get('unrelated'),'keep');}finally{Object.assign(globalThis,saved);}
});

test('a live global logout clears the session immediately and later logins accept the new epoch',async()=>{
  const saved={fetch:globalThis.fetch,EventSource:globalThis.EventSource,localStorage:globalThis.localStorage,sessionStorage:globalThis.sessionStorage};let stream;globalThis.localStorage={length:0};globalThis.sessionStorage={removeItem(){}};
  globalThis.EventSource=class{constructor(){stream=this;this.events={};}addEventListener(name,fn){this.events[name]=fn;}close(){this.closed=true;}};
  let epoch=1;globalThis.fetch=async()=>({ok:true,status:200,json:async()=>({user:{uid:'a'},players:[],pair:{id:'our-space',members:['a','b'],sessionEpoch:epoch}})});
  try{const api=await import('../src/api.js?live-global-logout');await api.persistenceReady;stream.events['session-revoked']({});assert.equal(api.auth.currentUser,null);assert(stream.closed);
    epoch=2;await api.signInWithEmailAndPassword(api.auth,'a','test-code');assert.equal(api.auth.currentUser.uid,'a');
    stream.events.document({data:JSON.stringify({path:'spaces/our-space',doc:{id:'our-space',members:['a','b'],sessionEpoch:3}})});assert.equal(api.auth.currentUser,null);assert(stream.closed);
  }finally{Object.assign(globalThis,saved);}
});
