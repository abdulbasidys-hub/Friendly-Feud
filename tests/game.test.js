import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newBoard,applyMove} from '../functions/game.js';
import {questions} from '../src/questions.js';
const match=(game,board=newBoard(game))=>({game,board,status:'active',turn:'a'});
test('all 400 original questions have unique IDs and text and 20 per category',()=>{assert.equal(questions.length,400);assert.equal(new Set(questions.map(q=>q.id)).size,400);assert.equal(new Set(questions.map(q=>q.text)).size,400);const counts={};for(const q of questions)counts[q.category]=(counts[q.category]||0)+1;assert.equal(Object.keys(counts).length,20);for(const count of Object.values(counts))assert.equal(count,20);});
for (const [label,line,position] of [['horizontal',[35,36,37],3],['vertical',[35,28,21],0],['diagonal down',[14,22,30],3],['diagonal up',[35,29,23],3]]) test(`Four in a Row ${label} victory`,()=>{const board=newBoard('four');for(const i of line)board[i]='a';if(label==='diagonal up')for(const i of [38,31,24])board[i]='b';const result=applyMove(match('four',board),'a',position);assert.equal(result.status,'won');assert.equal(result.winningLine.length,4);});
test('Four in a Row drops into lowest free cell and rejects a full column',()=>{let m=match('four');let r=applyMove(m,'a',0);assert.equal(r.board[35],'a');for(let y=0;y<6;y++)m.board[y*7]='b';assert.throws(()=>applyMove(m,'a',0),/full/);});
test('rejects out of turn, terminal, invalid position and occupied square',()=>{assert.throws(()=>applyMove(match('tic'),'b',0),/turn/);assert.throws(()=>applyMove({...match('tic'),status:'draw'},'a',0),/finished/);for(const p of [-1,9,1.5,'0'])assert.throws(()=>applyMove(match('tic'),'a',p),/Invalid/);assert.throws(()=>applyMove(match('tic',['b',...Array(8).fill(null)]),'a',0),/full/);});
for(const line of [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]])test(`Tic Tac Toe wins along ${line.join(',')}`,()=>{let b=newBoard('tic');b[line[0]]=b[line[1]]='a';assert.equal(applyMove(match('tic',b),'a',line[2]).status,'won');});
test('Tic Tac Toe draw and final-cell win takes priority',()=>{assert.equal(applyMove(match('tic',['a','b','a','a','b','b','b','a',null]),'a',8).status,'draw');assert.equal(applyMove(match('tic',['a','b','a','b','a','b','b','a',null]),'a',8).status,'won');});
for(const [direction,columns]of [
  ['horizontal',[0,6,1,6,2,5,3]],
  ['vertical',[0,1,0,1,0,2,0]],
  ['rising diagonal',[0,1,1,2,4,2,2,3,4,3,5,3,3]],
  ['falling diagonal',[6,5,5,4,2,4,4,3,2,3,1,3,3]]
])test(`complete legal Four in a Row play recognizes a ${direction} win`,()=>{
  let current={...match('four'),starter:'a',moveNumber:0};
  for(let i=0;i<columns.length;i++){const result=applyMove(current,current.turn,columns[i]);if(i<columns.length-1)assert.equal(result.status,'active');current={...current,...result,moveNumber:i+1,turn:current.turn==='a'?'b':'a'};}
  assert.equal(current.status,'won');assert.equal(current.winner,'a');assert.equal(current.winningLine.length,4);assert.ok(current.winningLine.every(index=>current.board[index]==='a'));
  const [a,b]=current.winningLine,difference=Math.abs(a-b);assert.equal(difference,{horizontal:1,vertical:7,'rising diagonal':6,'falling diagonal':8}[direction]);
});
test('Four in a Row highlights a five-disc connection and never wraps across rows',()=>{const b=newBoard('four');for(const i of [35,36,38,39])b[i]='a';const result=applyMove(match('four',b),'a',2);assert.equal(result.status,'won');assert.equal(result.winningLine.length,5);const wrap=newBoard('four');for(const i of [33,34,35])wrap[i]='a';assert.equal(applyMove(match('four',wrap),'a',1).status,'active');});
test('a full Four in a Row board with no connected four is a draw',()=>{const b=['a','a','b','b','a','a','b','b','b','a','a','b','b','a','a','a','b','b','a','a','b','b','b','a','a','b','b','a','a','a','b','b','a','a','b','b','b','a','a','b','b','a'];b[0]=null;assert.equal(applyMove(match('four',b),'a',0).status,'draw');});

