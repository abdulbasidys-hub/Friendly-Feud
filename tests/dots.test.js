import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newGame,applyExtraMove} from '../functions/extra-games.js';
import {createDotEdges,nearestDotEdge,claimDotLine,dotsSize} from '../functions/dots.js';
const members=['a','b'];
for(const size of [4,5,6]){
  test(`${size} by ${size} counts boxes, handles every line, and awards exactly one point per owned box`,()=>{
    let match={game:'dots',status:'active',turn:'a',...newGame('dots','a',members,{dotsSize:size})};
    assert.equal(match.state.boxes.length,size*size);assert.equal(match.state.edges.length,2*size*(size+1));
    const edges=createDotEdges(size);assert.equal(new Set(edges.map(edge=>edge.id)).size,match.state.edges.length);
    for(const edge of edges){assert.equal(nearestDotEdge((edge.x1+edge.x2)/2,(edge.y1+edge.y2)/2,size),edge.id);const before=match.state.boxes.filter(Boolean).length,uid=match.turn;match={...match,...applyExtraMove(match,uid,{edge:edge.id},members).update};if(match.state.boxes.filter(Boolean).length>before)assert.equal(match.turn,uid);}
    assert.ok(['won','draw'].includes(match.status));assert.equal(match.state.boxes.filter(Boolean).length,size*size);
    for(const member of members)assert.equal(match.state.points[member],match.state.boxes.filter(owner=>owner===member).length);
    assert.equal(match.state.points.a+match.state.points.b,size*size);
  });
  test(`${size} by ${size} a shared edge captures both adjacent boxes and keeps the turn`,()=>{
    let match={game:'dots',status:'active',turn:'a',...newGame('dots','a',members,{dotsSize:size})};const h=size*(size+1);
    for(const edge of [0,1,size,size+1,h,h+2])match={...match,...applyExtraMove(match,match.turn,{edge},members).update};
    const uid=match.turn,previous=match.state,claimed=claimDotLine(previous,uid,h+1);assert.equal(claimed.gained,2);assert.equal(previous.boxes.filter(Boolean).length,0);
    match={...match,...applyExtraMove(match,uid,{edge:h+1},members).update};assert.equal(match.state.points[uid],2);assert.equal(match.state.boxes[0],uid);assert.equal(match.state.boxes[1],uid);assert.equal(match.turn,uid);
    for(const edge of [-1,2*h,.5])assert.throws(()=>claimDotLine(match.state,uid,edge),/empty line/);
    assert.throws(()=>claimDotLine(match.state,uid,h+1),/empty line/);
  });
}
test('invalid new sizes are rejected, and existing nine-box matches retain their geometry',()=>{
  for(const dotsSize of [3,7,4.5,'4']){assert.throws(()=>newGame('dots','a',members,{dotsSize}),/Choose/);}
  let state={edges:Array(24).fill(null),boxes:Array(9).fill(null),points:{a:0,b:0}};assert.equal(dotsSize(state),3);
  for(const edge of [0,3,12,13])state=claimDotLine(state,'a',edge).state;assert.equal(state.boxes[0],'a');assert.equal(state.points.a,1);
});
