import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {create,act} from 'react-test-renderer';
import {build} from 'esbuild';
import {writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

test('live activity ignores loaded history and own actions, but alerts for the other player and opens the right screen',async()=>{
  const file=path.resolve('.notification-ui-check.mjs'),output=await build({stdin:{contents:"export {useActivityNotifications} from './src/notifications.jsx';",resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',write:false});await writeFile(file,output.outputFiles[0].text);
  const saved={window:globalThis.window,document:globalThis.document};globalThis.window={isSecureContext:false};globalThis.document={visibilityState:'visible'};globalThis.IS_REACT_ACT_ENVIRONMENT=true;let renderer;
  try{
    const {useActivityNotifications}=await import(pathToFileURL(file).href);let opened;
    function Harness(props){return useActivityNotifications({...props,uid:'a',name:uid=>uid==='b'?'D':'Me',onOpen:notice=>opened=notice});}
    let props={messages:[{id:'old',sender:'b',createdAt:{toMillis:()=>1}}],match:{id:'game',game:'rps',moveNumber:1,lastActor:'b'}};
    await act(()=>renderer=create(React.createElement(Harness,props)));assert.equal(renderer.toJSON(),null);
    props={...props,messages:[{id:'new',sender:'b',createdAt:{toMillis:()=>Date.now()+1}}]};await act(()=>renderer.update(React.createElement(Harness,props)));assert.equal(renderer.root.findByType('strong').children[0],'D');
    await act(()=>renderer.root.findByProps({className:'activity-open'}).props.onClick());assert.equal(opened.screen,'chat');assert.equal(renderer.toJSON(),null);
    props={...props,messages:[{id:'own',sender:'a',createdAt:{toMillis:()=>Date.now()+1}}],match:{...props.match,moveNumber:2,lastActor:'a'}};await act(()=>renderer.update(React.createElement(Harness,props)));assert.equal(renderer.toJSON(),null);
    props={...props,match:{...props.match,moveNumber:3,lastActor:'b',turn:'b'}};await act(()=>renderer.update(React.createElement(Harness,props)));await act(()=>renderer.root.findByProps({className:'activity-open'}).props.onClick());assert.equal(opened.screen,'match');assert.equal(opened.matchId,'game');
    props={...props,currentGameId:'game',match:{...props.match,moveNumber:4,lastActor:'b'}};await act(()=>renderer.update(React.createElement(Harness,props)));assert.equal(renderer.toJSON(),null,'No move banner while looking at the same game');
    props={...props,currentGameId:null,match:{...props.match,moveNumber:5,lastActor:'b'}};await act(()=>renderer.update(React.createElement(Harness,props)));assert.equal(renderer.root.findByType('strong').children[0],'D','A move can notify while elsewhere in the app');
  }finally{if(renderer)await act(()=>renderer.unmount());Object.assign(globalThis,saved);await unlink(file);}
});
