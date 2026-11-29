import {test} from 'node:test';
import assert from 'node:assert/strict';

test('a live collection update replaces an initially fetched match document',async()=>{
  const originalFetch=globalThis.fetch,OriginalEventSource=globalThis.EventSource;
  let stream;
  class FakeStream{constructor(){this.events={};stream=this;}addEventListener(name,fn){this.events[name]=fn;}emit(path,docs){this.events.snapshot({data:JSON.stringify({path,docs})});}}
  globalThis.EventSource=FakeStream;
  globalThis.fetch=async url=>({ok:true,json:async()=>String(url).includes('/api/session')?{user:{uid:'friend-one'},players:[{uid:'friend-one',name:'Player One'},{uid:'friend-two',name:'Player Two'}]}:{id:'match-1',moveNumber:0,turn:'friend-one'}});
  try{
    const api=await import('../src/api.js?test-live-doc');await api.persistenceReady;
    const changes=[];const unsubscribe=api.onSnapshot(api.doc(api.db,'spaces/our-space/matches/match-1'),s=>{if(s.exists())changes.push(s.data());});
    await new Promise(resolve=>setTimeout(resolve,10));
    assert.equal(changes.at(-1).moveNumber,0);
    stream.emit('spaces/our-space/matches',[{id:'match-1',moveNumber:1,turn:'friend-two'}]);
    assert.equal(changes.at(-1).moveNumber,1);assert.equal(changes.at(-1).turn,'friend-two');
    stream.emit('spaces/our-space/matches',[{id:'match-1',moveNumber:5,status:'won',winner:'friend-one'}]);
    assert.equal(changes.at(-1).status,'won');unsubscribe();
  }finally{globalThis.fetch=originalFetch;globalThis.EventSource=OriginalEventSource;}
});

test('the browser adapter orders timestamp ties by message ID and limits previews to two',async()=>{
  const originalFetch=globalThis.fetch,OriginalEventSource=globalThis.EventSource;let stream;
  globalThis.EventSource=class{constructor(){stream=this;this.events={};}addEventListener(n,fn){this.events[n]=fn;}};
  globalThis.fetch=async url=>({ok:true,json:async()=>String(url).includes('/api/session')?{user:{uid:'friend-one'},players:[]}:[]});
  try{const api=await import('../src/api.js?test-preview');await api.persistenceReady;let result;
    const stop=api.onSnapshot(api.query(api.collection(api.db,'spaces/our-space/messages'),api.orderBy('createdAt','desc'),api.orderBy(api.documentId(),'desc'),api.limit(2)),s=>result=s.docs.map(d=>d.id));
    stream.events.snapshot({data:JSON.stringify({path:'spaces/our-space/messages',docs:[{id:'a',createdAt:{__timestamp:100}},{id:'c',createdAt:{__timestamp:100}},{id:'b',createdAt:{__timestamp:100}}]})});
    assert.deepEqual(result,['c','b']);stop();
  }finally{globalThis.fetch=originalFetch;globalThis.EventSource=OriginalEventSource;}
});

test('move acknowledgements update immediately and stale socket events cannot roll the board or match pointer back',async()=>{
  const originalFetch=globalThis.fetch,OriginalEventSource=globalThis.EventSource;let stream,resolveOld;let response={ok:true,match:{id:'fast',game:'four',moveNumber:2,revision:2,turn:'friend-one',board:[null,'friend-two']}};
  globalThis.EventSource=class{constructor(){stream=this;this.events={};}addEventListener(n,fn){this.events[n]=fn;}};
  globalThis.fetch=async url=>({ok:true,json:async()=>String(url).includes('/api/session')?{user:{uid:'friend-one'},players:[]}:String(url).includes('/api/call/')?response:new Promise(resolve=>{resolveOld=resolve;})});
  try{
    const api=await import('../src/api.js?test-fast-ack');await api.persistenceReady;const states=[],pairs=[];
    const stop=api.onSnapshot(api.doc(api.db,'spaces/our-space/matches/fast'),s=>{if(s.exists())states.push(s.data());});
    const emit=(event,payload)=>stream.events[event]({data:JSON.stringify(payload)});
    emit('document',{path:'spaces/our-space/matches/fast',doc:{id:'fast',moveNumber:1,revision:1,turn:'friend-two',board:['friend-one']}});
    await api.call('makeMove',{matchId:'fast'});assert.equal(states.at(-1).moveNumber,2);
    emit('document',{path:'spaces/our-space/matches/fast',doc:{id:'fast',moveNumber:1,revision:1,board:['old']}});assert.equal(states.at(-1).moveNumber,2);
    resolveOld?.({id:'fast',moveNumber:0,revision:0});await new Promise(resolve=>setTimeout(resolve,10));assert.equal(states.at(-1).moveNumber,2);
    emit('document',{path:'spaces/our-space',doc:{id:'our-space',members:['friend-one','friend-two'],matchRevision:5,activeMatch:'fast'}});
    const stopPair=api.onSnapshot(api.doc(api.db,'spaces/our-space'),s=>{if(s.exists())pairs.push(s.data());});
    response={ok:true,match:{id:'fast',moveNumber:3,revision:3,status:'won'},pairChanges:{activeMatch:null,lastMatch:'fast',matchRevision:6}};await api.call('makeMove',{});assert.equal(pairs.at(-1).activeMatch,null);
    emit('document',{path:'spaces/our-space',doc:{id:'our-space',matchRevision:7,activeMatch:'new-game',lastMatch:'fast'}});
    await api.call('makeMove',{});assert.equal(pairs.at(-1).activeMatch,'new-game');
    emit('document',{path:'spaces/our-space',doc:{id:'our-space',matchRevision:5,activeMatch:'fast'}});assert.equal(pairs.at(-1).activeMatch,'new-game');stop();stopPair();
  }finally{globalThis.fetch=originalFetch;globalThis.EventSource=OriginalEventSource;}
});

test('a match update does not rerun chat subscriptions and message patches preserve ordering',async()=>{
  const originalFetch=globalThis.fetch,OriginalEventSource=globalThis.EventSource;let stream;
  globalThis.EventSource=class{constructor(){stream=this;this.events={};}addEventListener(n,fn){this.events[n]=fn;}};
  globalThis.fetch=async url=>({ok:true,json:async()=>String(url).includes('/api/session')?{user:{uid:'friend-one'},players:[]}:[]});
  try{const api=await import('../src/api.js?test-targeted-patch');await api.persistenceReady;
    const emit=(event,payload)=>stream.events[event]({data:JSON.stringify(payload)});emit('snapshot',{path:'spaces/our-space/messages',docs:[{id:'a',createdAt:{__timestamp:1}}]});let calls=0,ids=[];
    const stop=api.onSnapshot(api.query(api.collection(api.db,'spaces/our-space/messages'),api.orderBy('createdAt','desc'),api.limit(2)),s=>{calls++;ids=s.docs.map(d=>d.id);});
    const before=calls;emit('document',{path:'spaces/our-space/matches/fast',doc:{id:'fast',moveNumber:1}});assert.equal(calls,before);
    emit('patch',{path:'spaces/our-space/messages',changes:[{id:'c',doc:{id:'c',createdAt:{__timestamp:3}}},{id:'b',doc:{id:'b',createdAt:{__timestamp:2}}}]});assert.deepEqual(ids,['c','b']);stop();
  }finally{globalThis.fetch=originalFetch;globalThis.EventSource=OriginalEventSource;}
});
