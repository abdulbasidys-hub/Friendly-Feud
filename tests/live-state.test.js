import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLiveState} from '../server/live-state.mjs';

test('live state watches only the current and last match and broadcasts one changed document',()=>{
  const space='spaces/our-space',callbacks=new Map(),active=new Set(),queries=[],events=[];
  const documentRef=path=>({onSnapshot(fn){callbacks.set(path,fn);active.add(path);return()=>active.delete(path);}});
  const root={...documentRef(space),collection(name){const descriptor={name,limit:null};queries.push(descriptor);const query={orderBy(){return query;},limit(count){descriptor.limit=count;return query;},onSnapshot(fn){callbacks.set(name,fn);return()=>{};}};return query;}};
  const live=createLiveState({db:{doc:documentRef,collectionGroup:()=>({onSnapshot:()=>()=>{}})},root,space,serialize:value=>value,broadcast:(event,value)=>events.push({event,value})});
  const snapshot=(id,data)=>({id,exists:true,data:()=>data});
  callbacks.get(space)(snapshot('our-space',{activeMatch:'one',lastMatch:'zero'}));assert.equal([...active].filter(path=>path.includes('/matches/')).length,2);
  callbacks.get(`${space}/matches/one`)(snapshot('one',{board:Array(42).fill(null),moveNumber:1}));
  assert.equal(events.at(-1).event,'document');assert.equal(events.at(-1).value.path,`${space}/matches/one`);assert.equal(events.at(-1).value.doc.moveNumber,1);
  callbacks.get(space)(snapshot('our-space',{activeMatch:'two',lastMatch:'one'}));assert.equal(active.has(`${space}/matches/zero`),false);assert.equal(active.has(`${space}/matches/two`),true);assert.equal([...active].filter(path=>path.includes('/matches/')).length,2);
  assert.equal(queries.some(query=>query.name==='matches'),false);assert.equal(queries.find(query=>query.name==='messages').limit,30);assert.equal(queries.find(query=>query.name==='results').limit,30);
  live.close();assert.equal(active.size,0);
});
