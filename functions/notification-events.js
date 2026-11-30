import {gameInfo} from './catalog.js';

export function queueNotification(writer,root,pair,actor,{type,id,matchId,game},stamp){
  const recipient=pair.members.find(uid=>uid!==actor);
  if(!recipient)return null;
  const notificationId=`${type}-${id}`,name=pair.profiles?.[actor]?.name||'Your friend';
  writer.create(root.collection('notificationEvents').doc(notificationId),{
    recipient,actor,type,title:name,body:type==='message'?'Sent you a message':`Made a move in ${gameInfo(game)?.name||'your game'}`,
    url:type==='message'?'/?screen=chat':`/?screen=match&match=${encodeURIComponent(matchId)}`,
    tag:notificationId,createdAt:stamp(),status:'pending'
  });
  return notificationId;
}
