// Populate the two-message-per-player preview without changing chat history.
import {getFirestore} from 'firebase-admin/firestore';
import {app} from './cloud.mjs';
const db=getFirestore(app),root=db.doc('spaces/our-space');
try{
  const snapshot=await root.collection('messages').get(),messages=snapshot.docs.map(doc=>({...doc.data(),id:doc.id}));
  await db.runTransaction(async tx=>{
    const pair=(await tx.get(root)).data();if(pair?.members?.length!==2)throw Error('Expected the two-player space');
    const all=[...new Map([...Object.values(pair.chatPreview||{}).flat(),...messages].map(message=>[message.id,message])).values()];
    const chatPreview=Object.fromEntries(pair.members.map(uid=>[uid,all.filter(message=>message.sender===uid).sort((a,b)=>(a.createdAt?.toMillis?.()||a.createdAtMs||0)-(b.createdAt?.toMillis?.()||b.createdAtMs||0)||a.id.localeCompare(b.id)).slice(-2)]));
    tx.update(root,{chatPreview});
  });
  console.log('Existing chat previews refreshed; message history preserved');
}finally{await db.terminate();}
