import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
test('install manifest has usable standalone icons and the service worker never caches private API traffic',async()=>{
  const manifest=JSON.parse(await readFile('public/manifest.webmanifest','utf8'));assert.equal(manifest.display,'standalone');assert.equal(manifest.start_url,'/');
  for(const size of [192,512]){const icon=manifest.icons.find(icon=>icon.sizes===`${size}x${size}`);assert.ok(icon);const png=await readFile('public'+icon.src);assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);}
  const handlers={},puts=[],cache={addAll:async()=>{},put:(...args)=>puts.push(args)},offline={offline:true};
  const scope={self:{location:{origin:'https://feud.example'},addEventListener:(name,fn)=>handlers[name]=fn,skipWaiting(){},clients:{claim:async()=>{}}},URL,caches:{open:async()=>cache,match:async request=>request==='/offline.html'?offline:undefined,keys:async()=>[],delete:async()=>{}},fetch:async()=>{throw Error('Offline');}};
  vm.runInNewContext(await readFile('public/sw.js','utf8'),scope);for(const [url,method]of [['/api/session','GET'],['/api/data','GET'],['/api/events','GET'],['/api/call/sendMessage','POST']]){let intercepted=false;handlers.fetch({request:{url:'https://feud.example'+url,method},respondWith(){intercepted=true;}});assert.equal(intercepted,false,url);}
  let response;handlers.fetch({request:{url:'https://feud.example/',method:'GET',mode:'navigate'},respondWith(value){response=value;}});assert.equal(await response,offline);assert.equal(puts.length,0);
});

test('push alerts display safely and notification taps return to the matching app screen',async()=>{
  const handlers={},shown=[],opened=[];
  const scope={self:{location:{origin:'https://feud.example'},addEventListener:(name,fn)=>handlers[name]=fn,registration:{showNotification:async(title,options)=>shown.push({title,...options})},clients:{matchAll:async()=>[],openWindow:async url=>opened.push(url)}},URL};
  vm.runInNewContext(await readFile('public/sw.js','utf8'),scope);
  let pending;handlers.push({data:{json:()=>({title:'Current name',body:'Made a move',url:'/?screen=match&match=one',tag:'move-one'})},waitUntil:value=>pending=value});await pending;
  assert.equal(shown[0].data.url,'/?screen=match&match=one');assert.equal(shown[0].title,'Current name');
  let closed=false;handlers.notificationclick({notification:{data:shown[0].data,close:()=>closed=true},waitUntil:value=>pending=value});await pending;assert(closed);assert.equal(opened[0],'https://feud.example/?screen=match&match=one');
  handlers.push({data:{json:()=>({title:'Friend',body:'Message',url:'https://evil.example/'})},waitUntil:value=>pending=value});await pending;assert.equal(shown[1].data.url,'/');
});
