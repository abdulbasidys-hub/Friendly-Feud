import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {create,act} from 'react-test-renderer';
import {build} from 'esbuild';
import {writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {applyMove,newBoard} from '../functions/game.js';

test('Four in a Row paints before a slow save, blocks double taps, confirms cleanly and rolls back a failed save',async()=>{
  const file=path.resolve('.board-interaction-check.mjs'),compiled=await build({entryPoints:['src/ClassicBoard.jsx'],bundle:true,platform:'node',format:'esm',packages:'external',write:false});
  await writeFile(file,compiled.outputFiles[0].text);globalThis.IS_REACT_ACT_ENVIRONMENT=true;let renderer;
  try{
    const {ClassicBoard}=await import(pathToFileURL(file).href),base={id:'fast-board',game:'four',turn:'a',starter:'a',status:'active',winningLine:[],moveNumber:0,board:newBoard('four')};let resolveSave,click,calls=0;
    const props={match:base,uid:'a',color:uid=>uid==='a'?'#ffbd35':'#b36bff',name:uid=>uid,busy:false,onMove:()=>{calls++;return new Promise(resolve=>{resolveSave=resolve;});}};
    await act(()=>{renderer=create(React.createElement(ClassicBoard,props));});
    assert.equal(renderer.root.findAllByProps({className:'playing-disc'}).length,0);
    const button=renderer.root.findAllByType('button')[35];
    await act(()=>{click=button.props.onClick();button.props.onClick();});
    assert.equal(calls,1);assert.equal(renderer.root.findAllByProps({className:'playing-disc'}).length,1);assert.match(renderer.root.findByProps({role:'status'}).children.join(''),/Saving/);
    const accepted={...base,...applyMove(base,'a',0),moveNumber:1,turn:'b'};
    await act(async()=>{renderer.update(React.createElement(ClassicBoard,{...props,match:accepted}));resolveSave({ok:true});await click;});
    assert.equal(renderer.root.findAllByProps({className:'playing-disc'}).length,1);assert.equal(renderer.root.findAllByType('button').every(button=>button.props.disabled),true);
    await act(()=>{renderer.update(React.createElement(ClassicBoard,{...props,match:{...accepted,turn:'a'}}));});
    await act(()=>{click=renderer.root.findAllByType('button')[36].props.onClick();});
    assert.equal(renderer.root.findAllByProps({className:'playing-disc'}).length,2);
    await act(async()=>{resolveSave(undefined);await click;});
    assert.equal(renderer.root.findAllByProps({className:'playing-disc'}).length,1);assert.equal(renderer.root.findAllByType('button')[1].props.disabled,false);
  }finally{if(renderer)await act(()=>renderer.unmount());await unlink(file);delete globalThis.IS_REACT_ACT_ENVIRONMENT;}
});

test('gesture aiming has no animation loop, and reopening pool does not replay an old shot',async()=>{
  const file=path.resolve('.game-interaction-check.mjs'),compiled=await build({stdin:{contents:"export {ExtraGame} from './src/ExtraGames.jsx';",resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',write:false});
  await writeFile(file,compiled.outputFiles[0].text);globalThis.IS_REACT_ACT_ENVIRONMENT=true;
  const oldRAF=globalThis.requestAnimationFrame,oldCancel=globalThis.cancelAnimationFrame,queue=new Map();let sequence=0,mutations=0,commits=0,renderer;
  globalThis.requestAnimationFrame=callback=>{queue.set(++sequence,callback);return sequence;};globalThis.cancelAnimationFrame=id=>queue.delete(id);
  try{
    const {ExtraGame}=await import(pathToFileURL(file).href),shared={uid:'a',members:['a','b'],player:uid=>uid,name:uid=>uid,busy:false,onMove:()=>{}};
    const match={id:'aim',game:'archery',turn:'a',starter:'a',status:'active',moveNumber:0,state:{points:{a:0,b:0},shots:{a:[],b:[]},wind:{x:0,y:0}}};
    await act(()=>{renderer=create(React.createElement(React.Profiler,{id:'target',onRender:()=>commits++},React.createElement(ExtraGame,{...shared,match})),{createNodeMock:()=>({setAttribute:()=>mutations++})});});
    assert.equal(queue.size,0);assert.equal(mutations,0);
    await act(()=>renderer.unmount());renderer=null;assert.equal(queue.size,0);
    const pool={id:'pool',game:'pool',turn:'a',starter:'a',status:'active',moveNumber:8,state:{balls:[{id:0,x:100,y:100},{id:1,x:200,y:200}],groups:{a:null,b:null},potted:[],ballInHand:null,lastShot:{frames:[{balls:[{id:0,x:80,y:80}]}],potted:[],foul:false}}};
    await act(()=>{renderer=create(React.createElement(ExtraGame,{...shared,match:pool}));});assert.equal(queue.size,0);const shot=renderer.root.findAllByType('button').find(button=>button.children.includes('Take shot'));assert.equal(shot.props.disabled,false);
  }finally{if(renderer)await act(()=>renderer.unmount());globalThis.requestAnimationFrame=oldRAF;globalThis.cancelAnimationFrame=oldCancel;delete globalThis.IS_REACT_ACT_ENVIRONMENT;await unlink(file);}
});
