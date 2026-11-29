import {test} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
test('word grid, tap-to-drop discs, avatar and profile controls render their intended structure',async()=>{
  const output=await build({stdin:{contents:"export {StartupScreen} from './src/StartupScreen.jsx'; export {ClassicBoard} from './src/ClassicBoard.jsx'; export {WordGame} from './src/WordGame.jsx'; export {ProfileSettings,Avatar} from './src/ProfileSettings.jsx';",resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',write:false});
  const file=path.resolve('.ui-structure-check.mjs'),previousStorage=globalThis.localStorage;await writeFile(file,output.outputFiles[0].text);globalThis.localStorage={getItem:()=>null};
  try{
    const {ClassicBoard,WordGame,ProfileSettings,Avatar,StartupScreen}=await import(pathToFileURL(file).href),color=uid=>uid==='a'?'#38a4ff':'#ff5578';
    const match={game:'four',board:Array(42).fill(null),turn:'a',starter:'a',status:'active',winningLine:[]};match.board[35]='a';match.board[36]='b';
    const board=renderToStaticMarkup(React.createElement(ClassicBoard,{match,uid:'a',color,name:uid=>uid,busy:false,onMove:()=>{}}));
    assert.equal((board.match(/<button/g)||[]).length,42);assert.equal((board.match(/class="playing-disc"/g)||[]).length,2);assert.equal(board.includes('column-controls'),false);assert.equal(board.includes('<svg'),false);assert.ok(board.includes('--piece-color:#38a4ff'));assert.ok(board.includes('--piece-color:#ff5578'));
    const word=renderToStaticMarkup(React.createElement(WordGame,{match:{id:'word',state:{phase:'guess',chooser:'a',wordLength:7,guesses:[]},turn:'b',status:'active'},uid:'b',name:uid=>uid,busy:false,onMove:()=>{}}));
    assert.equal((word.match(/role="gridcell"/g)||[]).length,42);assert.equal((word.match(/class="word-row"/g)||[]).length,6);assert.equal((word.match(/<button/g)||[]).length,28);assert.ok(word.includes('Word keyboard'));
    const settings=renderToStaticMarkup(React.createElement(ProfileSettings,{uid:'friend-two',profile:{name:'Friend',color:'#ff5578',soundEnabled:false},busy:false,onSave:()=>{},onBack:()=>{}}));assert.ok(settings.includes('role="switch"'));assert.ok(settings.includes('type="color"'));assert.ok(settings.includes('Save profile'));assert.ok(settings.includes('/avatars/player-two-enhanced.png'));
    const loading=renderToStaticMarkup(React.createElement(StartupScreen,{}));assert.ok(loading.includes('loading-orbit'));assert.ok(loading.includes('aria-label="Loading"'));assert.equal(loading.includes('Opening'),false);const firstPhoto=renderToStaticMarkup(React.createElement(Avatar,{uid:'friend-one',name:'Player One'}));assert.ok(firstPhoto.includes('player-one-nightfall.webp'));
    const photo=renderToStaticMarkup(React.createElement(Avatar,{uid:'friend-two',name:'Friend'}));assert.ok(photo.includes('<img'));assert.ok(photo.includes('player-two-enhanced.png'));
  }finally{globalThis.localStorage=previousStorage;await unlink(file);}
});
