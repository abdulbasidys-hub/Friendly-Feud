import {test} from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {build} from 'esbuild';
import {writeFile,unlink} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';
import {newGame,applyExtraMove} from '../functions/extra-games.js';

test('each completed scramble round retains both answers without exposing future words',()=>{
  const members=['a','b'],initial=newGame('scramble','a',members);let hidden=initial.secret,match={game:'scramble',state:initial.state,status:'active',turn:'a'};
  for(let round=1;round<=5;round++){
    const word=hidden.words[round-1],first=applyExtraMove(match,'a',{guess:word,round},members,hidden);assert.equal((first.update.state.history||[]).length,round-1);
    if(round<5)assert(!JSON.stringify(first.update.state).includes(hidden.words[round]));
    match={...match,...first.update};hidden=first.secret;
    const second=applyExtraMove(match,'b',{guess:'wrong',round},members,hidden);match={...match,...second.update};hidden=second.secret;
    assert.equal(match.state.history[round-1].word,word);assert.equal(match.state.history[round-1].answers.a,word);assert.equal(match.state.history[round-1].answers.b,'wrong');
  }
  assert.equal(match.state.history.length,5);assert.equal(match.winner,'a');
});

test('game chat shows only the latest message in an open-chat button and word history shows right and wrong guesses',async()=>{
  const file=path.resolve('.history-chat-check.mjs'),output=await build({stdin:{contents:"export {latestMessage,InGameChatPreview} from './src/InGameChatPreview.jsx';export {SavedGameDetails} from './src/GameHistory.jsx';",resolveDir:process.cwd(),loader:'jsx'},bundle:true,platform:'node',format:'esm',packages:'external',write:false});await writeFile(file,output.outputFiles[0].text);
  try{
    const {latestMessage,InGameChatPreview,SavedGameDetails}=await import(pathToFileURL(file).href);
    const messages=[{id:'other1',sender:'b',text:'Older other',createdAtMs:1},{id:'other2',sender:'b',text:'Latest other',createdAtMs:2},...Array.from({length:60},(_,i)=>({id:'own'+i,sender:'a',text:'Own '+i,createdAtMs:i+3}))];
    assert.equal(latestMessage(messages).text,'Own 59');
    const preview=renderToStaticMarkup(React.createElement(InGameChatPreview,{messages,uid:'a',members:['a','b']}));assert.equal((preview.match(/<p>/g)||[]).length,1);assert(!preview.includes('<strong'));assert(preview.includes('<button'));assert(preview.includes('aria-label="Open chat"'));assert(!preview.includes('Own 58'));assert(!preview.includes('Own 57'));
    const html=renderToStaticMarkup(React.createElement(SavedGameDetails,{match:{id:'finished',game:'wordguess',status:'won',winner:'b',state:{chooser:'a',answer:'planet',guesses:[{word:'planer',feedback:['correct','correct','correct','correct','correct','absent']},{word:'planet',feedback:Array(6).fill('correct')}] }},members:['a','b'],name:id=>id==='a'?'Setter':'Guesser'}));
    assert(html.includes('PLANET'));assert(html.includes('PLANER'));assert(html.includes('Guessed correctly'));assert(html.includes('Incorrect'));assert(html.includes('Correct'));
  }finally{await unlink(file);}
});
