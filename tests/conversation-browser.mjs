import {createServer} from 'node:http';
import {readFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';

// Isolated UI fixture: no Firebase credentials, real player data or live writes.
const space='spaces/our-space',members=['friend-one','friend-two'];
const pair={id:'our-space',members,profiles:{'friend-one':{name:'Mr. Nobody',color:'#ffbd35'},'friend-two':{name:'Player Two',color:'#b36bff'}},totals:Object.fromEntries(members.map(uid=>[uid,{wins:0,draws:0}])),activeMatch:null,usedPresets:[]};
const messages=[{id:'1',sender:members[0],text:'First message',color:'#38a4ff',createdAt:{__timestamp:1}},{id:'2',sender:members[0],text:'One more thought',color:'#38a4ff',createdAt:{__timestamp:2}},{id:'3',sender:members[1],text:'Sounds good',createdAt:{__timestamp:3}}];
const match={id:'finished',game:'tic',status:'won',winner:members[1],starter:members[0],turn:members[1],board:[members[1],members[1],members[1],null,null,null,null,null,null],winningLine:[0,1,2],moveNumber:5,endVotes:[]};
let winning=false;const streams=new Set();
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');const send=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
  if(url.pathname==='/api/session')return send({user:{uid:members[0]},players:members.map(uid=>({uid,name:pair.profiles[uid].name})),pair:{...pair,activeMatch:winning?match.id:null},...(winning?{match:{...match,status:'active',winner:null,winningLine:[]}}:{})});
  if(url.pathname==='/api/events'){res.writeHead(200,{'Content-Type':'text/event-stream'});res.write(': connected\n\n');streams.add(res);res.on('close',()=>streams.delete(res));return;}
  if(url.pathname==='/api/data'){const p=url.searchParams.get('path');return send(p===space?pair:p.endsWith('/messages')?messages:p.endsWith('/finished')?match:[]);}
  if(url.pathname==='/api/call/updateProfile'){let body='';for await(const chunk of req)body+=chunk;const profile=JSON.parse(body);pair.profiles[members[0]]=profile;return send(profile);}
  const filename=path.join(process.cwd(),'dist',url.pathname==='/'?'index.html':url.pathname);
  const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.svg':'image/svg+xml'};
  try{res.setHeader('Content-Type',types[path.extname(filename)]||'application/octet-stream');res.end(await readFile(filename));}catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${server.address().port}`;
let browser;const errors=[];
try{
  browser=await chromium.launch({channel:'msedge',headless:true});
  const page=await browser.newPage({viewport:{width:390,height:844},deviceScaleFactor:1});page.on('pageerror',error=>errors.push(error.message));
  await page.goto(base);await page.getByRole('heading',{name:'Hey, Mr. Nobody'}).waitFor();
  await mkdir('test-artifacts',{recursive:true});
  for(const width of [320,390,430,768,1280]){
    await page.setViewportSize({width,height:844});await page.evaluate(()=>document.fonts.ready);
    const layout=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,banner:document.querySelector('.score-banner').getBoundingClientRect().height,names:[...document.querySelectorAll('.score-player .display-name')].map(n=>({height:n.getBoundingClientRect().height,size:parseFloat(getComputedStyle(n).fontSize)}))}));
    assert(layout.scroll<=layout.width,'Horizontal overflow at '+width);assert(layout.banner<310,'Oversized scoreboard at '+width);assert(layout.names.every(n=>n.height<45&&n.size<=14),'Name typography at '+width);
    assert.equal(await page.locator('.wave,.teaser-art,.score-summary,.score-versus').count(),0);assert.equal(await page.locator('.page-content .game-card').count(),0);
    const left=await page.locator('.score-player-0').boundingBox(),right=await page.locator('.score-player-1').boundingBox();assert(left.y+left.height<=right.y&&left.x<right.x,'Staggered score rows at '+width);
    const title=await page.locator('.ask-teaser h2').boundingBox(),link=await page.locator('.ask-teaser>button').boundingBox();assert(title.y+title.height<=link.y,'Question card overlap at '+width);
    if(width===390){await page.screenshot({path:'test-artifacts/home-phone.png'});await page.locator('.lower-grid').screenshot({path:'test-artifacts/home-cards-phone.png'});}
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>scrollTo(0,0));
  await page.locator('.mobile-nav').getByRole('button',{name:'Questions'}).click();await page.getByRole('heading',{name:'Questions',exact:true}).waitFor();
  await page.locator('.mobile-nav').getByRole('button',{name:'Chat',exact:true}).click();await page.locator('.chat-scrollback .message-group').last().waitFor();
  assert.equal(await page.locator('.chat-participants').count(),0);assert.equal(await page.locator('.message-group time').count(),0);
  assert.equal(await page.locator('.chat-scrollback .message-group').count(),2);assert.equal(await page.locator('.chat-scrollback .message-group').first().locator('p').count(),2);
  assert.equal(await page.getByRole('textbox',{name:'Message your friend'}).getAttribute('placeholder'),null);
  assert.equal(await page.locator('.chat-scrollback .message-group').first().evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(56, 164, 255)');
  const bubble=await page.locator('.chat-scrollback .message-group').last().boundingBox();assert(bubble.width<200);assert(bubble.height<70);
  await mkdir('test-artifacts',{recursive:true});await page.screenshot({path:'test-artifacts/chat-phone.png'});
  await page.locator('.mobile-nav').getByRole('button',{name:'Home',exact:true}).click();await page.getByRole('button',{name:'Open your profile settings'}).last().click();
  await page.getByLabel('Display name').fill('New Nightfall');await page.getByRole('button',{name:'Save profile'}).click();await page.getByRole('status').filter({hasText:'Saved'}).waitFor();
  await page.getByRole('button',{name:'Back to home'}).click();await page.getByRole('heading',{name:'Hey, New Nightfall'}).waitFor();
  await page.locator('.mobile-nav').getByRole('button',{name:'Chat',exact:true}).click();await page.locator('.chat-scrollback strong').filter({hasText:'New Nightfall'}).waitFor();assert.equal(await page.locator('.chat-scrollback .message-group').first().evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(56, 164, 255)');
  winning=true;await page.reload();await page.getByRole('button',{name:'Join Tic Tac Toe'}).click();await page.locator('.game-room').waitFor();for(const stream of streams)stream.write('event: document\ndata: '+JSON.stringify({path:space+'/matches/'+match.id,doc:{...match,moveNumber:6,lastActor:members[1]}})+'\n\n');const dialog=page.getByRole('dialog',{name:'Player Two wins!'});await dialog.waitFor();
  const box=await dialog.boundingBox();assert.equal(box.width,390);assert.equal(box.height,844);await page.locator('.game-room').waitFor();await page.screenshot({path:'test-artifacts/winner-phone.png',animations:'disabled'});
  await page.setViewportSize({width:320,height:568});const replayBox=await page.getByRole('button',{name:'Play again'}).boundingBox();assert(replayBox.y>=0&&replayBox.y+replayBox.height<=568);await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'View board'}).click();await page.getByRole('button',{name:'Rematch',exact:true}).waitFor();assert.equal(await page.locator('.match-celebration').count(),0);
  assert.deepEqual(errors,[]);console.log('PASS phone chat grouping, empty composer, current names across screens, full-screen winner and dismissal; no browser errors');
}finally{await browser?.close();for(const res of streams)res.end();await new Promise(resolve=>server.close(resolve));}
