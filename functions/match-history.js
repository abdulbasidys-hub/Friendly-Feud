// Store only the public game state. Private choices/answers never enter a
// historical frame before they are revealed by the game's normal rules.
export function recordMatchFrame(writer,root,matchId,match,stamp){
  const frame={id:matchId};
  for(const key of ['game','creator','starter','turn','board','state','moveNumber','lastActor','revision','status','winner','winningLine','endVotes'])if(match[key]!==undefined)frame[key]=match[key];
  const sequence=match.revision??match.moveNumber??0;
  writer.create(root.collection(`matches/${matchId}/timeline`).doc(String(sequence).padStart(8,'0')),{frame,moveNumber:match.moveNumber||0,createdAt:stamp()});
}
