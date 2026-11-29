import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {create,act} from 'react-test-renderer';
import {build} from 'esbuild';
import {writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

test('the in-game composer dismisses the keyboard only after a successful send and keeps failed drafts',async()=>{
  const file=path.resolve('.composer-keyboard-check.mjs'),compiled=await build({entryPoints:['src/Composer.jsx'],bundle:true,platform:'node',format:'esm',packages:'external',write:false});await writeFile(file,compiled.outputFiles[0].text);
  const saved={window:globalThis.window,localStorage:globalThis.localStorage},storage=new Map();let renderer,blurs=0,done,confirm,submission;
  globalThis.IS_REACT_ACT_ENVIRONMENT=true;globalThis.window={addEventListener(){},removeEventListener(){},dispatchEvent(){}};globalThis.localStorage={getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value),removeItem:key=>storage.delete(key)};
  try{
    const {Composer}=await import(pathToFileURL(file).href),action=(name,data,onSuccess)=>{assert.equal(name,'sendMessage');assert.equal(data.text,'Hello friend');confirm=onSuccess;return new Promise(resolve=>{done=resolve;});};
    await act(()=>{renderer=create(React.createElement(Composer,{uid:'a',action,busy:false,dismissKeyboard:true}),{createNodeMock:element=>element.type==='input'?{blur:()=>blurs++}:null});});
    await act(()=>renderer.root.findByType('input').props.onChange({target:{value:'Hello friend'}}));assert.equal(storage.get('chat-draft-a'),'Hello friend');
    let prevented=false;renderer.root.findByProps({'aria-label':'Send message'}).props.onPointerDown({preventDefault:()=>{prevented=true;}});assert.equal(prevented,true);
    await act(()=>{submission=renderer.root.findByType('form').props.onSubmit({preventDefault(){}});});assert.equal(blurs,0);assert.equal(renderer.root.findByProps({'aria-label':'Send message'}).props.disabled,true);
    await act(async()=>{done(undefined);await submission;});assert.equal(blurs,0);assert.equal(renderer.root.findByType('input').props.value,'Hello friend');
    await act(()=>{submission=renderer.root.findByType('form').props.onSubmit({preventDefault(){}});});await act(async()=>{confirm({ok:true});done({ok:true});await submission;});assert.equal(blurs,1);assert.equal(renderer.root.findByType('input').props.value,'');assert.equal(storage.get('chat-draft-a'),'');
    await act(()=>renderer.update(React.createElement(Composer,{uid:'a',action,busy:false,dismissKeyboard:false})));await act(()=>renderer.root.findByType('input').props.onChange({target:{value:'Hello friend'}}));await act(()=>{submission=renderer.root.findByType('form').props.onSubmit({preventDefault(){}});});await act(async()=>{confirm({ok:true});done({ok:true});await submission;});assert.equal(blurs,1,'The full chat composer should keep focus for the next message.');
  }finally{if(renderer)await act(()=>renderer.unmount());Object.assign(globalThis,saved);delete globalThis.IS_REACT_ACT_ENVIRONMENT;await unlink(file);}
});
