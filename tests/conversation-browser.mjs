import {applyMove} from '../functions/game.js';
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
const savedTic={id:'tic-history',game:'tic',status:'won',winner:members[0],starter:members[0],turn:members[1],board:[members[0],members[0],members[0],members[1],members[1],null,null,null,null],winningLine:[0,1,2],moveNumber:5,revision:5,endVotes:[]};
let gameWrites=0;
let winning=false,audioMode=false,registeredDevices=0,testNotifications=0;let fourMatch={id:'four-audio',game:'four',board:Array(42).fill(null),starter:members[0],turn:members[0],status:'active',winner:null,winningLine:[],moveNumber:0,revision:0,endVotes:[]};const streams=new Set();
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');const send=data=>{res.setHeader('Content-Type','application/json');res.end(JSON.stringify(data));};
  if(req.method==='POST'&&url.pathname.startsWith('/api/call/'))gameWrites++;
  if(url.pathname==='/api/session'){const current=audioMode?fourMatch:match;return send({user:{uid:members[0]},players:members.map(uid=>({uid,name:pair.profiles[uid].name})),pair:{...pair,activeMatch:winning?current.id:null},...(winning?{match:{...current,status:'active',winner:null,winningLine:[]}}:{})});}
  if(url.pathname==='/api/events'){res.writeHead(200,{'Content-Type':'text/event-stream'});res.write(': connected\n\n');streams.add(res);res.on('close',()=>streams.delete(res));return;}
  if(url.pathname==='/api/notifications/subscribe'){registeredDevices++;return send({ok:true});}
  if(url.pathname==='/api/notifications/test'){testNotifications++;return send({ok:true,foreground:true});}
  if(url.pathname==='/api/notifications/activity')return send({ok:true,registered:true});
  if(url.pathname==='/api/data'){const p=url.searchParams.get('path');return send(p===space?pair:p.endsWith('/messages')?messages:p.endsWith('/finished')?match:p.endsWith('/tic-history/timeline')?[{id:'00000000',frame:{...savedTic,status:'active',winner:null,moveNumber:0,revision:0,board:Array(9).fill(null),winningLine:[]}},{id:'00000005',frame:savedTic}]:p.endsWith('/matches')?[{id:'word-old',game:'wordguess',status:'won',winner:members[1],finishedAt:{__timestamp:10},state:{phase:'finished',wordLength:6,chooser:members[0],answer:'planet',guesses:[{word:'planer',feedback:['correct','correct','correct','correct','correct','absent']},{word:'planet',feedback:Array(6).fill('correct')}] }},savedTic]:[]);}
  if(url.pathname==='/api/call/makeMove'&&audioMode){let body='';for await(const chunk of req)body+=chunk;const data=JSON.parse(body);fourMatch={...fourMatch,...applyMove(fourMatch,members[0],data.position),turn:members[1],moveNumber:fourMatch.moveNumber+1,revision:fourMatch.revision+1,lastActor:members[0]};return send({ok:true,match:fourMatch});}
  if(url.pathname==='/api/call/updateProfile'){let body='';for await(const chunk of req)body+=chunk;const profile=JSON.parse(body);pair.profiles[members[0]]=profile;return send(profile);}
  const filename=path.join(process.cwd(),'dist',url.pathname==='/'?'index.html':url.pathname);
  const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.woff2':'font/woff2','.svg':'image/svg+xml'};
  try{res.setHeader('Content-Type',types[path.extname(filename)]||'application/octet-stream');res.end(await readFile(filename));}catch{res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const base=`http://127.0.0.1:${server.address().port}`;
async function swipeBack(page,surface){
  const box=await surface.boundingBox(),base={pointerId:9,pointerType:'touch',isPrimary:true,button:0,clientY:box.y+100};
  await surface.dispatchEvent('pointerdown',{...base,clientX:box.x+5});await surface.dispatchEvent('pointermove',{...base,clientX:box.x+120,clientY:box.y+108});await surface.dispatchEvent('pointerup',{...base,clientX:box.x+120,clientY:box.y+108});await page.locator('body').dispatchEvent('click');
}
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
  for(let i=0;i<80;i++)messages.push({id:'bulk-'+i,sender:members[i%2],text:'Bulk message '+i+' with enough content to exercise the message scroller',...(i%2===0?{color:'#38a4ff'}:{}),createdAt:{__timestamp:i+10}});
  for(const stream of streams)stream.write('event: snapshot\ndata: '+JSON.stringify({path:space+'/messages',docs:messages})+'\n\n');
  await page.locator('.chat-scrollback').getByText('Bulk message 79 with enough content to exercise the message scroller').waitFor();
  const headingBefore=await page.locator('.chat-fixed-header').boundingBox(),composerBefore=await page.locator('.chat-panel>.composer-wrap').boundingBox();
  await page.locator('.chat-scrollback').evaluate(node=>{node.scrollTop=0;});await page.locator('.chat-scrollback').evaluate(node=>{node.scrollTop=node.scrollHeight;});
  assert.equal((await page.locator('.chat-fixed-header').boundingBox()).y,headingBefore.y);assert.equal((await page.locator('.chat-panel>.composer-wrap').boundingBox()).y,composerBefore.y);
  assert((await page.locator('.chat-scrollback').evaluate(node=>getComputedStyle(node).backgroundImage)).includes('chat-pattern.svg'));
  await page.getByRole('textbox',{name:'Message your friend'}).focus();await page.setViewportSize({width:390,height:480});await page.waitForFunction(()=>document.body.dataset.keyboard==='open');
  const lifted=await page.locator('.chat-panel>.composer-wrap').boundingBox();assert(lifted.y+lifted.height<=480,'Only composer rises above keyboard');assert.equal((await page.locator('.chat-fixed-header').boundingBox()).y,headingBefore.y);assert.equal(await page.locator('.mobile-nav').evaluate(node=>getComputedStyle(node).visibility),'hidden');
  assert.equal(await page.getByRole('textbox',{name:'Message your friend'}).evaluate(node=>parseFloat(getComputedStyle(node).fontSize)),16);await page.screenshot({path:'test-artifacts/chat-keyboard-phone.png'});
  await page.getByRole('textbox',{name:'Message your friend'}).blur();await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>!document.body.dataset.keyboard);assert.equal(await page.locator('.mobile-nav').evaluate(node=>getComputedStyle(node).visibility),'visible');
  await page.locator('.mobile-nav').getByRole('button',{name:'Home',exact:true}).click();await page.getByRole('button',{name:'Open your profile settings'}).last().click();
  await page.getByRole('button',{name:'Choose Ocean colour'}).click();assert.equal(await page.locator('.color-palette button').count(),12);await page.locator('.color-palette').screenshot({path:'test-artifacts/colour-palette-phone.png'});
  await page.getByLabel('Display name').fill('New Nightfall');await page.getByRole('button',{name:'Save profile'}).click();await page.getByRole('status').filter({hasText:'Saved'}).waitFor();
  await page.getByRole('button',{name:'Back to home'}).click();await page.getByRole('heading',{name:'Hey, New Nightfall'}).waitFor();
  await page.locator('.mobile-nav').getByRole('button',{name:'Chat',exact:true}).click();assert.equal(await page.locator('.chat-scrollback strong').count(),0);assert.equal(await page.locator('.chat-scrollback .message-group').first().evaluate(node=>getComputedStyle(node).backgroundColor),'rgb(56, 164, 255)');
  await page.locator('.mobile-nav').getByRole('button',{name:'Games',exact:true}).click();await page.getByRole('button',{name:'Game history',exact:true}).click();await page.getByRole('button',{name:'Word Game',exact:true}).waitFor();assert.deepEqual(await page.locator('.saved-game-link').allTextContents(),['Word Game','Tic Tac Toe']);assert.equal(await page.locator('.saved-details').count(),0);const writesBeforeHistory=gameWrites;
  await page.getByRole('button',{name:'Word Game',exact:true}).click();await page.locator('.read-only-room.room-wordguess').waitFor();assert.equal(await page.locator('.word-row').count(),6);assert.equal(await page.locator('.word-letter.correct').count(),11);assert.equal(await page.getByRole('button',{name:'End game',exact:true}).count(),0);await page.locator('.word-answer').filter({hasText:'PLANET'}).waitFor();await page.screenshot({path:'test-artifacts/history-word-game-phone.png'});
  await page.getByRole('button',{name:'Hints & game data',exact:true}).click();const savedData=page.getByRole('dialog',{name:'Hints and saved game data'});await savedData.getByText('Word: PLANET').waitFor();assert(await savedData.getByText('Incorrect',{exact:true}).count()>0);assert(await savedData.getByText('Correct',{exact:true}).count()>0);assert.equal(await savedData.locator('.saved-letter-feedback>span').count(),12);await savedData.getByRole('button',{name:'Close game data'}).click();await page.getByRole('button',{name:'Back to history',exact:true}).click();
  await page.getByRole('button',{name:'Tic Tac Toe',exact:true}).click();await page.getByRole('slider',{name:'Saved game timeline'}).waitFor();assert.equal(await page.locator('.board.tic .occupied').count(),5);await page.getByRole('button',{name:'Previous saved move'}).click();assert.equal(await page.locator('.board.tic .occupied').count(),0);assert.equal(await page.locator('.board.tic button').evaluateAll(buttons=>buttons.every(button=>button.disabled)),true);await page.getByRole('button',{name:'Next saved move'}).click();assert.equal(await page.locator('.board.tic .occupied').count(),5);assert.equal(gameWrites,writesBeforeHistory,'Viewing and scrubbing saved matches must never write game actions');await page.getByRole('button',{name:'Back to history',exact:true}).click();

  messages.at(-1).text='Short latest';
  pair.chatPreview=Object.fromEntries(members.map(uid=>[uid,messages.filter(message=>message.sender===uid).slice(-2)]));
  winning=true;await page.reload();await page.getByRole('button',{name:'Join Tic Tac Toe'}).click();await page.locator('.game-room').waitFor();await swipeBack(page,page.locator('.game-room'));const resume=await page.getByRole('button',{name:'Resume current game'}).boundingBox(),firstCard=await page.locator('.game-card').first().boundingBox();assert(resume.y<firstCard.y);await page.getByRole('button',{name:'Resume current game'}).click();await page.locator('.game-room').waitFor();
  assert.equal(await page.locator('.room-header p,.room-header .room-players,.room-help').count(),0);assert.equal(await page.locator('.room-actions').count(),0);assert.equal(await page.locator('.room-header').getByRole('button',{name:'End game',exact:true}).count(),1);
  assert.equal(await page.locator('.room-chat .preview-messages p').count(),1);assert.equal(await page.locator('.room-chat .preview-messages p').innerText(),'Short latest');assert.equal(await page.locator('.room-chat .preview-messages svg').count(),0);
  const previewBox=await page.locator('.room-chat .preview-messages').boundingBox();assert(previewBox.height<=40);assert(previewBox.width<160,'Short messages should have natural chat-bubble width');
  await page.screenshot({path:'test-artifacts/game-preview-phone.png'});
  await page.getByRole('button',{name:'Open chat',exact:true}).click();const expanded=page.getByRole('dialog',{name:'Expanded chat'});await expanded.waitFor();const closeBefore=await expanded.getByRole('button',{name:'Return to game'}).boundingBox(),expandedHeading=await expanded.locator('.chat-fixed-header').boundingBox();
  await expanded.locator('.chat-scrollback').evaluate(node=>{node.scrollTop=0;});await expanded.locator('.chat-scrollback').evaluate(node=>{node.scrollTop=node.scrollHeight;});assert.equal((await expanded.getByRole('button',{name:'Return to game'}).boundingBox()).y,closeBefore.y);assert.equal((await expanded.locator('.chat-fixed-header').boundingBox()).y,expandedHeading.y);
  const roomHeight=(await page.locator('.game-room').boundingBox()).height;await expanded.getByRole('textbox',{name:'Message your friend'}).focus();await page.setViewportSize({width:390,height:480});await page.waitForFunction(()=>document.body.dataset.keyboard==='open');const expandedComposer=await expanded.locator('.composer-wrap').boundingBox();assert(expandedComposer.y+expandedComposer.height<=480);assert.equal((await page.locator('.game-room').boundingBox()).height,roomHeight);assert.equal((await expanded.getByRole('button',{name:'Return to game'}).boundingBox()).y,closeBefore.y);await page.screenshot({path:'test-artifacts/game-chat-keyboard-phone.png'});
  await expanded.getByRole('textbox',{name:'Message your friend'}).blur();await page.setViewportSize({width:390,height:844});await page.waitForFunction(()=>!document.body.dataset.keyboard);await swipeBack(page,expanded.locator('.chat-panel'));assert.equal(await page.getByRole('dialog',{name:'Expanded chat'}).count(),0);assert.equal(await page.locator('.game-room').count(),1);
for(const stream of streams)stream.write('event: document\ndata: '+JSON.stringify({path:space+'/matches/'+match.id,doc:{...match,moveNumber:6,lastActor:members[1]}})+'\n\n');const dialog=page.getByRole('dialog',{name:'Player Two wins!'});await dialog.waitFor();
  const box=await dialog.boundingBox();assert.equal(box.width,390);assert.equal(box.height,844);await page.locator('.game-room').waitFor();await page.screenshot({path:'test-artifacts/winner-phone.png',animations:'disabled'});
  await page.setViewportSize({width:320,height:568});const replayBox=await page.getByRole('button',{name:'Play again'}).boundingBox();assert(replayBox.y>=0&&replayBox.y+replayBox.height<=568);await page.setViewportSize({width:390,height:844});await page.getByRole('button',{name:'View board'}).click();await page.getByRole('button',{name:'Rematch',exact:true}).waitFor();assert.equal(await page.locator('.match-celebration').count(),0);
  const restored=await browser.newPage({viewport:{width:390,height:844}});
  await restored.addInitScript(()=>{
    const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/browser-fixture',toJSON(){return {endpoint:this.endpoint,keys:{p256dh:'test',auth:'test'}};}};
    const registration={pushManager:{getSubscription:async()=>subscription}};
    Object.defineProperty(navigator,'serviceWorker',{value:{register:async()=>registration,ready:new Promise(resolve=>setTimeout(()=>resolve(registration),300)),getRegistration:async()=>registration}});
    Object.defineProperty(window,'Notification',{value:{permission:'granted',requestPermission:async()=> 'granted'}});Object.defineProperty(window,'PushManager',{value:function(){}});
  });
  winning=false;await restored.goto(base);await restored.getByRole('heading',{name:'Hey, New Nightfall'}).waitFor();await restored.waitForFunction(()=>!document.querySelector('.notification-prompt'));assert(registeredDevices>0,'Approved subscriptions restore after delayed worker readiness');
  await restored.getByRole('button',{name:'Open your profile settings'}).last().click();await restored.getByRole('button',{name:'Send test notification'}).click();await restored.getByText('Test notification shown in app',{exact:true}).waitFor();await restored.locator('.activity-notice').getByText('Notifications are ready').waitFor();assert(testNotifications>0);await restored.close();
  audioMode=true;winning=true;const audioPage=await browser.newPage({viewport:{width:390,height:844}});audioPage.on('pageerror',error=>errors.push(error.message));
  await audioPage.addInitScript(()=>{window.audioNotes=[];window.AudioContext=class{state='running';currentTime=0;destination={};async resume(){this.state='running';}createOscillator(){return {frequency:{setValueAtTime:value=>window.audioNotes.push(value)},connect(){},start(){},stop(){}};}createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){}};}};});
  await audioPage.goto(base);await audioPage.getByRole('button',{name:'Join Four in a Row'}).click();await audioPage.getByRole('button',{name:'Drop a disc in column 1; slot 1 empty'}).click();await audioPage.waitForFunction(()=>window.audioNotes.length===3);assert.deepEqual(await audioPage.evaluate(()=>window.audioNotes),[560,340,220]);await audioPage.waitForFunction(()=>document.querySelector('.board.four')?.getAttribute('aria-busy')==='false'&&document.querySelectorAll('.playing-disc').length===1);
  for(const [uid,column] of [[members[1],1],[members[0],2]]){fourMatch={...fourMatch,...applyMove(fourMatch,uid,column),turn:members.find(member=>member!==uid),moveNumber:fourMatch.moveNumber+1,revision:fourMatch.revision+1,lastActor:uid};for(const stream of streams)stream.write('event: document\ndata: '+JSON.stringify({path:space+'/matches/'+fourMatch.id,doc:fourMatch})+'\n\n');await audioPage.waitForFunction(count=>window.audioNotes.length>=count,uid===members[1]?6:9);}
  assert.equal(await audioPage.evaluate(()=>window.audioNotes.length),9);assert.equal(await audioPage.locator('.activity-notice').count(),0,'No turn banner while already playing this game');await audioPage.locator('.room-turn').getByText("Player Two's turn",{exact:true}).waitFor();await audioPage.close();
  assert.deepEqual(errors,[]);console.log('PASS fixed chat headers/composers, keyboard overlays, single-message tap-to-open game preview, history, restored notifications and winner screens; no browser errors');
}finally{await browser?.close();for(const res of streams)res.end();await new Promise(resolve=>server.close(resolve));}
