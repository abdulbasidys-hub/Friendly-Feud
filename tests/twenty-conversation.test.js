import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {create,act} from 'react-test-renderer';
import {build} from 'esbuild';
import {writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {games} from '../functions/catalog.js';
import {newGame} from '../functions/extra-games.js';
import {newBoard} from '../functions/game.js';

test('20 Questions has a separate conversation, private keeper secret and game-only send controls; every game exposes ending',async()=>{
  const file=path.resolve('.twenty-ui-check.mjs'),compiled=await build({stdin:{contents:"export {TwentyQuestions,twentyMessages} from './src/TwentyQuestions.jsx';export {GameRoom} from './src/GameRoom.jsx';export {MatchEndPrompt} from './src/MatchEndPrompt.jsx';",resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',write:false});await writeFile(file,compiled.outputFiles[0].text);
  const saved={localStorage:globalThis.localStorage,window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch},storage=new Map();globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  globalThis.localStorage={getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)};
  globalThis.window={innerHeight:844,innerWidth:390,scrollTo(){},addEventListener(){},removeEventListener(){}};
  globalThis.document={body:{dataset:{}},documentElement:{style:{setProperty(){},removeProperty(){}}}};
  let privateReads=0;globalThis.fetch=async()=>{privateReads++;return {ok:true,json:async()=>({word:'private piano'})};};let renderer;
  try{
    const {TwentyQuestions,twentyMessages,GameRoom,MatchEndPrompt}=await import(pathToFileURL(file).href),members=['a','b'],shared={uid:'a',members,name:id=>id==='a'?'Ada':'Tobi',player:id=>id,color:id=>id==='a'?'#ffbd35':'#b36bff',busy:false,disabled:false,onMove:async()=>({ok:true})};
    const state={thinker:'a',phase:'answer',asked:1,currentQuestion:'Does it have keys?',history:[{kind:'question',question:'Is it an object?',answer:'Yes'}]};
    assert.deepEqual(twentyMessages(state,members).map(item=>[item.sender,item.text]),[['b','Is it an object?'],['a','Yes'],['b','Does it have keys?']]);
    const legacy={...state,phase:'ask',currentQuestion:null,history:[{question:'Guess: violin',answer:'Not quite.'}]};assert.equal(twentyMessages(legacy,members)[1].sender,null);
    let match={id:'conversation',game:'twenty',state,turn:'a',starter:'a',status:'active',moveNumber:3,endVotes:[]},sent=[];
    await act(()=>{renderer=create(React.createElement(TwentyQuestions,{...shared,match,onMove:async move=>{sent.push(move);return {ok:true};}}));});
    assert.ok(JSON.stringify(renderer.toJSON()).includes('private piano'));const log=renderer.root.findByProps({role:'log'});assert.equal(log.findAllByType('p').some(p=>p.children.join('').includes('private piano')),false);assert.equal(log.findAllByProps({className:'twenty-bubble theirs'}).length,2);assert.equal(log.findAllByProps({className:'twenty-bubble mine'}).length,1);
    await act(()=>renderer.root.findByProps({'aria-label':'Answer the game question'}).findAllByType('button')[0].props.onClick());assert.deepEqual(sent[0],{type:'answer',answer:'Yes'});await act(()=>renderer.unmount());
    const readsBefore=privateReads;match={...match,state:{...state,phase:'ask',currentQuestion:null},turn:'b'};
    await act(()=>{renderer=create(React.createElement(TwentyQuestions,{...shared,uid:'b',match,onMove:async move=>{sent.push(move);return {ok:true};}}));});assert.equal(privateReads,readsBefore);assert.equal(JSON.stringify(renderer.toJSON()).includes('private piano'),false);
    await act(()=>renderer.root.findByType('input').props.onChange({target:{value:'Is it musical?'}}));await act(()=>renderer.root.findByType('form').props.onSubmit({preventDefault(){}}));assert.deepEqual(sent.at(-1),{type:'question',text:'Is it musical?'});assert.equal(renderer.root.findByType('input').props.value,'');
    await act(()=>renderer.root.findByProps({'aria-label':'Ask or guess'}).findAllByType('button')[1].props.onClick());await act(()=>renderer.root.findByType('input').props.onChange({target:{value:'piano'}}));await act(()=>renderer.root.findByType('form').props.onSubmit({preventDefault(){}}));assert.deepEqual(sent.at(-1),{type:'guess',text:'piano'});await act(()=>renderer.unmount());
    const host={clientWidth:390,clientHeight:500},node={style:{},scrollHeight:480},mock=element=>element.props.className==='fit-stage'?host:element.props.className==='fit-content'?node:element.props.role==='log'?{scrollHeight:200,scrollTop:0}:null;
    for(const game of games){
      const extra=['four','tic'].includes(game.id)?{}:newGame(game.id,'a',members),match={id:game.id,game:game.id,turn:'a',starter:'a',status:'active',moveNumber:0,revision:0,endVotes:[],winningLine:[],board:['four','tic'].includes(game.id)?newBoard(game.id):[],...extra};let endings=0;
      await act(()=>{renderer=create(React.createElement(GameRoom,{...shared,match,onBack(){},onEnd:()=>endings++,onRematch(){},chat:React.createElement('p',null,'Main chat fixture')}),{createNodeMock:mock});});
      const endButton=renderer.root.findByProps({className:'room-end-button'});assert.equal(endButton.children[0],'End game',game.id);await act(()=>endButton.props.onClick());assert.equal(endings,1,game.id);const main=renderer.root.findByProps({'aria-label':'Main chat'});assert.ok(main.findAllByType('p').some(p=>p.children.includes('Main chat fixture')));
      if(game.id==='twenty'){assert.equal(renderer.root.findAllByProps({className:'conversation-stage'}).length,1);assert.equal(renderer.root.findByProps({role:'log'}).findAllByType('p').some(p=>p.children.includes('Main chat fixture')),false);}
      await act(()=>renderer.unmount());let decision;
      await act(()=>{renderer=create(React.createElement(MatchEndPrompt,{match:{...match,endVotes:['a'],endRequestId:'end-'+game.id},uid:'b',name:shared.name,busy:false,onRespond:value=>{decision=value;}}));});assert.ok(JSON.stringify(renderer.toJSON()).includes(game.name));const choices=renderer.root.findAllByType('button');await act(()=>choices[0].props.onClick());assert.equal(decision.accept,false,game.id);await act(()=>choices[1].props.onClick());assert.equal(decision.accept,true,game.id);await act(()=>renderer.unmount());renderer=null;
    }
  }finally{if(renderer)await act(()=>renderer.unmount());Object.assign(globalThis,saved);delete globalThis.IS_REACT_ACT_ENVIRONMENT;await unlink(file);}
});
