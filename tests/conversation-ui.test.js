import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {create,act} from 'react-test-renderer';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'esbuild';
import {writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

test('conversations merge consecutive senders, use current names, and winner screens support replay and dismissal',async()=>{
  const file=path.resolve('.conversation-check.mjs');
  const output=await build({stdin:{contents:"export {MessageGroups,groupMessages} from './src/MessageGroups.jsx';export {MatchCelebration} from './src/MatchCelebration.jsx';export {Composer} from './src/Composer.jsx';",resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',write:false});
  await writeFile(file,output.outputFiles[0].text);
  const previous=globalThis.localStorage;globalThis.localStorage={getItem:()=>null};globalThis.IS_REACT_ACT_ENVIRONMENT=true;let renderer;
  try{
    const {MessageGroups,groupMessages,MatchCelebration,Composer}=await import(pathToFileURL(file).href);
    const messages=[{id:'1',sender:'a',text:'One'},{id:'2',sender:'a',text:'Two'},{id:'3',sender:'b',text:'Reply'},{id:'4',sender:'a',text:'Back'}];
    assert.deepEqual(groupMessages(messages).map(g=>g.messages.length),[2,1,1]);
    const name=uid=>uid==='a'?'Nightfall':'D';
    const html=renderToStaticMarkup(React.createElement(MessageGroups,{messages,uid:'a',name}));
    assert.equal((html.match(/class="message-group/g)||[]).length,3);assert.equal((html.match(/<strong>/g)||[]).length,0);assert.equal((html.match(/<p>/g)||[]).length,4);assert(!html.includes('<time'));assert(!html.includes('Nightfall'));
    const input=renderToStaticMarkup(React.createElement(Composer,{uid:'a',action:()=>{}}));assert(!input.includes('placeholder='));assert(input.includes('aria-label="Send message"'));
    const coloured=[{id:'old',sender:'a',text:'Legacy'}, {id:'blue',sender:'a',text:'Blue',color:'#38A4FF'},{id:'blue2',sender:'a',text:'Also blue',color:'#38a4ff'},{id:'pink',sender:'a',text:'Pink',color:'#ff5578'}];
    assert.deepEqual(groupMessages(coloured).map(g=>g.messages.length),[1,2,1]);
    const tinted=renderToStaticMarkup(React.createElement(MessageGroups,{messages:coloured,uid:'a',name}));assert(tinted.includes('background-color:#38a4ff'));assert(tinted.includes('background-color:#ff5578'));assert.equal((tinted.match(/data-message-color=/g)||[]).length,2);
    const dark=renderToStaticMarkup(React.createElement(MessageGroups,{messages:[{id:'dark',sender:'b',text:'Dark',color:'#000000'}],uid:'a',name}));assert(dark.includes('color:#ffffff'));
    let rematches=0,games=0;const props={match:{id:'first',status:'won',winner:'a'},name,color:()=> '#00aaff',onRematch:()=>{rematches++;},onGames:()=>{games++;}};
    await act(()=>{renderer=create(React.createElement(MatchCelebration,props));});
    assert.equal(renderer.root.findByProps({role:'dialog'}).props['aria-modal'],'true');
    assert.equal(renderer.root.findByType('h1').findByType('span').children[0],'Nightfall');
    await act(()=>renderer.update(React.createElement(MatchCelebration,{...props,name:()=> 'New name'})));assert.equal(renderer.root.findByType('h1').findByType('span').children[0],'New name');
    const button=text=>renderer.root.findAllByType('button').find(node=>node.children.includes(text));
    await act(()=>button('Play again').props.onClick());await act(()=>button('Games').props.onClick());assert.equal(rematches,1);assert.equal(games,1);
    await act(()=>button('View board').props.onClick());assert.equal(renderer.toJSON(),null);
    await act(()=>renderer.update(React.createElement(MatchCelebration,{...props,match:{id:'second',status:'draw'}})));assert.equal(renderer.root.findByType('h1').children[0],'A draw!');
    await act(()=>renderer.update(React.createElement(MatchCelebration,{...props,match:{id:'third',status:'active'}})));assert.equal(renderer.toJSON(),null);
  }finally{if(renderer)await act(()=>renderer.unmount());globalThis.localStorage=previous;await unlink(file);}
});
