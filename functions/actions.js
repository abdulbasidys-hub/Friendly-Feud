import {recordMatchFrame} from './match-history.js';
import {queueNotification} from './notification-events.js';
import { HttpsError } from 'firebase-functions/v2/https';
import { newBoard, applyMove } from './game.js';
import { questions } from './questions.js';
import { gameInfo } from './catalog.js';
import {zeroScores} from './scores.js';
import {newGame,applyExtraMove} from './extra-games.js';

export function createActions(db, serverTimestamp, options={}) {
const root = db.doc('spaces/our-space'), stamp = serverTimestamp;
const fail = (message, code = 'failed-precondition') => { throw new HttpsError(code, message); };
const text = (v, max) => { if (typeof v !== 'string' || !v.trim() || v.length > max) fail(`Enter text between 1 and ${max} characters.`, 'invalid-argument'); return v.trim(); };
const id = v => { if (typeof v !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(v)) fail('Invalid request ID.', 'invalid-argument'); return v; };
function callable(handler) { return async request => {
  if (!request.auth) fail('Please sign in.', 'unauthenticated');
  const members=options.members||(await root.get()).data()?.members;
  if (!members?.includes(request.auth.uid)) fail('This space is private.', 'permission-denied');
  return handler(request.data || {}, request.auth.uid);
}; }
const updateDisplayName = callable(async (data, uid) => {
  const name = text(data.name, 40);
  if (/[\u0000-\u001f\u007f]/u.test(name)) fail('Use a single line for your display name.', 'invalid-argument');
  await root.update({[`profiles.${uid}.name`]:name});
  return {name};
});
const updateProfile=callable(async(data,uid)=>{
  const name=text(data.name,40);
  if(/[\u0000-\u001f\u007f]/u.test(name))fail('Use a single line for your display name.','invalid-argument');
  if(typeof data.color!=='string'||!/^#[0-9a-fA-F]{6}$/.test(data.color))fail('Choose a valid player colour.','invalid-argument');
  if(typeof data.soundEnabled!=='boolean')fail('Choose whether to enable sound effects.','invalid-argument');
  return db.runTransaction(async tx=>{const pair=(await tx.get(root)).data(),other=pair.members.find(m=>m!==uid),otherColor=pair.profiles[other]?.color||(pair.members.indexOf(other)===0?'#ffbd35':'#b36bff'),color=data.color.toLowerCase();
    if(color===otherColor.toLowerCase())fail('Your friend already uses that colour. Choose another so your pieces stay distinct.');
    tx.update(root,{[`profiles.${uid}.name`]:name,[`profiles.${uid}.color`]:color,[`profiles.${uid}.soundEnabled`]:data.soundEnabled});return {name,color,soundEnabled:data.soundEnabled};});
});
const startMatch = callable(async (data, uid) => db.runTransaction(async tx => {
  const requestRef = root.collection('requests').doc(id(data.requestId));
  const [pairDoc,prior]=await tx.getAll(root,requestRef),pair=pairDoc.data();
  if (pair.activeMatch) return {id:pair.activeMatch};
  if (!gameInfo(data.game)) fail('Unknown game.', 'invalid-argument');
  if (prior.exists) return prior.data();
  let previous = null;
  if (pair.lastMatch&&!pair.lastStarter) previous = (await tx.get(root.collection('matches').doc(pair.lastMatch))).data();
  if (data.rematchOf && data.rematchOf !== pair.lastMatch) fail('That match is no longer the latest.');
  const lastStarter=pair.lastStarter||previous?.starter;
  const starter = lastStarter ? pair.members.find(x => x !== lastStarter) : uid;
  const ref = root.collection('matches').doc();
  if(data.game==='dots'&&data.dotsSize!==undefined&&![4,5,6].includes(data.dotsSize))fail('Choose 4 by 4, 5 by 5, or 6 by 6 boxes.','invalid-argument');
  const extra=['four','tic'].includes(data.game)?{}:newGame(data.game,data.game==='wordguess'?uid:starter,pair.members,{dotsSize:data.dotsSize});
  const match={game:data.game,creator:uid, starter, turn:data.game==='wordguess'?uid:starter, board:['four','tic'].includes(data.game)?newBoard(data.game):[],state:extra.state||null, moveNumber:0,revision:0, status:'active', winner:null, winningLine:[], endVotes:[]};
  tx.create(ref, {...match,createdAt:stamp()});recordMatchFrame(tx,root,ref.id,match,stamp);
  if(extra.secret)tx.create(root.collection('gameSecrets').doc(ref.id),extra.secret);
  const pairChanges={activeMatch:ref.id,matchRevision:(pair.matchRevision||0)+1};
  const notificationId=queueNotification(tx,root,pair,uid,{type:'challenge',id:ref.id,matchId:ref.id,game:match.game},stamp);
  tx.update(root, pairChanges); tx.create(requestRef, {id:ref.id,notificationId}); return {id:ref.id,notificationId,match:{...match,id:ref.id},pairChanges};
}));
function publicMatch(match,id){if(!match)return null;const value={id};for(const key of ['game','creator','starter','turn','board','state','moveNumber','lastActor','revision','status','winner','winningLine','endVotes','endRequestId'])if(match[key]!==undefined)value[key]=match[key];return value;}
const readPrivateGame=callable(async(data,uid)=>{
  const ref=root.collection('matches').doc(id(data.matchId)),[matchDoc,secretDoc]=await db.getAll(ref,root.collection('gameSecrets').doc(ref.id)),match=matchDoc.data(),secret=secretDoc.data()||{};
  if(!match)fail('Game not found.');
  if(match.game==='wordguess'){if(match.state.chooser!==uid&&match.status==='active')fail('Only the word setter can see the word.','permission-denied');return {word:secret.word||match.state.answer||''};}
  if(match.game==='twenty'){if(match.state.thinker!==uid&&match.status==='active')fail('Only the secret keeper can see it.','permission-denied');return {word:secret.answer||match.state.answer||''};}
  if(match.game==='rps')return {choice:secret.choices?.[uid]||null};
  fail('This game has no private view.');
});
const makeMove = callable(async (data, uid) => {try{if(options.tryFastMove){const fast=await options.tryFastMove(data,uid);if(fast)return fast;}return await db.runTransaction(async tx => {
  const ref = root.collection('matches').doc(id(data.matchId)), requestRef = root.collection('requests').doc(id(data.requestId));
  const secretRef=root.collection('gameSecrets').doc(ref.id);
  const [p, m, retry, hidden] = await tx.getAll(root,ref,requestRef,secretRef);
  if (retry.exists) return {...retry.data(),match:publicMatch(m.data(),ref.id)};
  const match = m.data(), pair = p.data();
  const parallel=match&&((['rps','scramble'].includes(match.game)&&data.position?.round===match.state.round)||(match.game==='hunt'&&match.state.mode==='timed'));
  if (!match || pair.activeMatch !== ref.id || (data.moveNumber !== match.moveNumber&&!(parallel&&Number.isInteger(data.moveNumber)&&data.moveNumber<match.moveNumber))) fail('The board changed. Check the current turn.');
  if(match.endVotes?.length)fail('Respond to the end-match request before playing.');
  let result,nextSecret; try {if(['four','tic'].includes(match.game))result=applyMove(match,uid,data.position);else{const next=applyExtraMove(match,uid,data.position,pair.members,hidden.data());result=next.update;nextSecret=next.secret;}} catch (e) {fail(e.message);}
  const update = {...result, moveNumber:match.moveNumber + 1,lastActor:uid,revision:(match.revision??match.moveNumber)+1, turn:result.turn || pair.members.find(x => x !== uid)};
  let pairChanges;
  if (result.status !== 'active') {
    update.finishedAt = stamp();
    const totals = structuredClone(pair.totals);
    if (result.winner) {totals[result.winner].wins++; totals[result.winner][match.game]=(totals[result.winner][match.game]||0)+1;} else for (const member of pair.members) totals[member].draws++;
    pairChanges={activeMatch:null,lastMatch:ref.id,lastStarter:match.starter,totals,matchRevision:(pair.matchRevision||0)+1};
    tx.update(root, pairChanges);
    tx.create(root.collection('results').doc(ref.id), {scoreEpoch:pair.scoreEpoch||0,game:match.game, status:result.status, winner:result.winner, finishedAt:stamp()});
  }
  if(result.status!=='active')tx.delete(secretRef);else if(nextSecret&&hidden.exists)tx.set(secretRef,nextSecret);
  if(match.game==='hunt'&&typeof data.position?.word==='string'){
    const word=data.position.word.trim().toLowerCase(),found=result.state?.found?.find(item=>item.uid===uid&&item.word===word);
    if(found)tx.create(ref.collection('attempts').doc(data.requestId),{uid,word,correct:true,score:found.score,createdAt:stamp()});
  }
  const notificationId=queueNotification(tx,root,pair,uid,{type:'move',id:ref.id+'-'+update.moveNumber,matchId:ref.id,game:match.game,turn:update.turn,status:update.status},stamp);
  recordMatchFrame(tx,root,ref.id,{...match,...update},stamp);
  tx.update(ref, update); tx.create(requestRef, {ok:true,notificationId}); return {ok:true,notificationId,match:publicMatch({...match,...update},ref.id),...(pairChanges?{pairChanges}:{})};
});}catch(error){
  if(typeof data.position?.word==='string'&&data.position.word.length<=100&&/^[a-zA-Z0-9_-]{1,100}$/.test(data.matchId||'')&&/^[a-zA-Z0-9_-]{1,100}$/.test(data.requestId||'')){
    try{const ref=root.collection('matches').doc(data.matchId),match=(await ref.get()).data();if(match?.game==='hunt'&&match.status==='active'&&match.state.started?.[uid])await ref.collection('attempts').doc(data.requestId).create({uid,word:data.position.word.trim().toLowerCase(),correct:false,reason:error.message,createdAt:stamp()});}catch{}
  }
  throw error;
}});
function finishAbandoned(tx,ref,match,pair,votes,secret={}){
  const update={status:'abandoned',endVotes:votes,endRequestId:null,revision:(match.revision??match.moveNumber)+1,finishedAt:stamp()};
  if(match.game==='wordguess'&&secret.word)update.state={...match.state,answer:secret.word,phase:'finished'};
  if(match.game==='twenty'&&secret.answer)update.state={...match.state,answer:secret.answer,phase:'finished'};
  if(match.game==='rps'&&Object.keys(secret.choices||{}).length)update.state={...match.state,finalChoices:secret.choices};
  if(match.game==='scramble'&&secret.words?.[match.state.round-1])update.state={...match.state,history:[...(match.state.history||[]),{round:match.state.round,word:secret.words[match.state.round-1],scrambled:match.state.scrambled,answers:secret.answers||{},unfinished:true}]};
  recordMatchFrame(tx,root,ref.id,{...match,...update},stamp);
  const pairChanges={activeMatch:null,lastMatch:ref.id,lastStarter:match.starter,matchRevision:(pair.matchRevision||0)+1};
  tx.update(ref,update);tx.update(root,pairChanges);tx.delete(root.collection('gameSecrets').doc(ref.id));
  tx.create(root.collection('results').doc(ref.id),{scoreEpoch:pair.scoreEpoch||0,game:match.game,status:'abandoned',winner:null,finishedAt:stamp()});
  return {ok:true,match:publicMatch({...match,...update},ref.id),pairChanges};
}
const endMatch=callable(async(data,uid)=>db.runTransaction(async tx=>{
  const ref=root.collection('matches').doc(id(data.matchId)),receipt=data.requestId?root.collection('requests').doc(id(data.requestId)):null;
  const [p,m,hidden,prior]=await tx.getAll(root,ref,root.collection('gameSecrets').doc(ref.id),...(receipt?[receipt]:[])),pair=p.data(),match=m.data();
  if(!match||match.status!=='active'||prior?.exists)return {ok:true,match:publicMatch(match,ref.id)};
  if(pair.activeMatch!==ref.id)fail('This match is no longer active.');
  const votes=[...new Set([...(match.endVotes||[]),uid])];let result;
  if(votes.length===2)result=finishAbandoned(tx,ref,match,pair,votes,hidden.data());
  else if(match.endVotes?.includes(uid))result={ok:true,match:publicMatch(match,ref.id)};
  else {const update={endVotes:votes,endRequestId:data.requestId||`end-${uid}-${(match.revision??match.moveNumber)+1}`,revision:(match.revision??match.moveNumber)+1};tx.update(ref,update);result={ok:true,match:publicMatch({...match,...update},ref.id)};}
  if(receipt)tx.create(receipt,{ok:true});return result;
}));
const respondEndMatch=callable(async(data,uid)=>db.runTransaction(async tx=>{
  if(typeof data.accept!=='boolean')fail('Choose whether to end or continue.','invalid-argument');
  const ref=root.collection('matches').doc(id(data.matchId)),receipt=data.requestId?root.collection('requests').doc(id(data.requestId)):null;
  const [p,m,hidden,prior]=await tx.getAll(root,ref,root.collection('gameSecrets').doc(ref.id),...(receipt?[receipt]:[])),pair=p.data(),match=m.data();
  if(!match||match.status!=='active'||prior?.exists)return {ok:true,match:publicMatch(match,ref.id)};
  if(pair.activeMatch!==ref.id||match.endVotes?.length!==1||match.endVotes[0]===uid)fail('Only the other player can answer this request.');
  if(data.endRequestId!==(match.endRequestId||`legacy-${match.revision??match.moveNumber}`))fail('That end-match request is no longer pending.');
  let result;
  if(data.accept)result=finishAbandoned(tx,ref,match,pair,[match.endVotes[0],uid],hidden.data());
  else{const update={endVotes:[],endRequestId:null,revision:(match.revision??match.moveNumber)+1};tx.update(ref,update);result={ok:true,match:publicMatch({...match,...update},ref.id)};}
  if(receipt)tx.create(receipt,{ok:true});return result;
}));
const requestScoreReset=callable(async(data,uid)=>db.runTransaction(async tx=>{
  const receipt=root.collection('requests').doc(id(data.requestId)),[p,prior]=await tx.getAll(root,receipt),pair=p.data();
  if(prior.exists)return {ok:true};if(pair.scoreReset)return {ok:true};
  const scoreReset={id:data.requestId,requestedBy:uid};tx.update(root,{scoreReset});tx.create(receipt,{ok:true});return {ok:true,pairChanges:{scoreReset}};
}));
const respondScoreReset=callable(async(data,uid)=>db.runTransaction(async tx=>{
  const receipt=root.collection('requests').doc(id(data.requestId)),[p,prior]=await tx.getAll(root,receipt),pair=p.data();if(prior.exists)return {ok:true};
  if(typeof data.accept!=='boolean')fail('Choose whether to reset or keep scores','invalid-argument');
  if(!pair.scoreReset||pair.scoreReset.id!==data.resetId)fail('That reset request is no longer pending');
  if(pair.scoreReset.requestedBy===uid)fail('Your friend needs to approve the reset','permission-denied');
  const pairChanges={scoreReset:null,...(data.accept?{totals:zeroScores(pair.members),scoreEpoch:(pair.scoreEpoch||0)+1,matchRevision:(pair.matchRevision||0)+1}:{})};
  tx.update(root,pairChanges);tx.create(receipt,{ok:true});return {ok:true,pairChanges};
}));
const sendMessage = callable(async (data, uid) => {
  const ref = root.collection('messages').doc(id(data.requestId)), body = text(data.text,4000);
  return db.runTransaction(async tx => {
    const existing = await tx.get(ref);
    let notificationId,pairChanges;
    if (!existing.exists){
      const pair=(await tx.get(root)).data(),selected=pair.profiles?.[uid]?.color;
      const color=typeof selected==='string'&&/^#[0-9a-fA-F]{6}$/.test(selected)?selected.toLowerCase():uid==='friend-two'?'#b36bff':'#ffbd35';
      const message={id:ref.id,text:body,sender:uid,color,createdAt:stamp()};
      tx.create(ref,message);
      const chatPreview={...pair.chatPreview,[uid]:[...(pair.chatPreview?.[uid]||[]),{...message,createdAt:null,createdAtMs:Date.now()}].slice(-2)};
      pairChanges={chatPreview,matchRevision:pair.matchRevision||0};tx.update(root,{chatPreview});
      notificationId=queueNotification(tx,root,pair,uid,{type:'message',id:ref.id},stamp);
    }
    return {ok:true,notificationId:notificationId||'message-'+ref.id,...(pairChanges?{pairChanges}:{})};
  });
});
const askQuestion = callable(async (data, uid) => db.runTransaction(async tx => {
  const ref = root.collection('questions').doc(id(data.requestId)), [p,q] = await Promise.all([tx.get(root),tx.get(ref)]);
  if (q.exists) return {id:ref.id};
  const prompt = text(data.prompt,1000), sourceId = data.sourceId || null;
  if (sourceId && !questions.some(q => q.id === sourceId)) fail('Unknown question.');
  const used = p.data().usedPresets || [];
  tx.create(ref,{prompt,sourceId,author:uid,status:'open',submitted:[],createdAt:stamp()});
  if (sourceId) tx.update(root,{usedPresets:[...new Set([...(used.length >= 400 ? [] : used),sourceId])]});
  return {id:ref.id};
}));
const submitAnswer = callable(async (data, uid) => db.runTransaction(async tx => {
  const ref = root.collection('questions').doc(id(data.questionId)), [p,q] = await Promise.all([tx.get(root),tx.get(ref)]);
  const question = q.data();
  if (!question) fail('Question not found.');
  if (question.submitted.includes(uid)) return {ok:true};
  if (question.status !== 'open') fail('This question has closed.');
  const answer = text(data.answer,4000), other = p.data().members.find(x => x !== uid);
  const otherRef = root.collection('sealed').doc(`${ref.id}_${other}`), ownRef = root.collection('sealed').doc(`${ref.id}_${uid}`);
  const sealed = await tx.get(otherRef);
  if (sealed.exists) {
    tx.create(root.collection('reveals').doc(ref.id),{answers:{[uid]:answer,[other]:sealed.data().answer},revealedAt:stamp()});
    tx.update(ref,{status:'revealed',submitted:[other,uid]}); tx.delete(otherRef); tx.delete(ownRef);
  } else {tx.create(ownRef,{answer}); tx.update(ref,{submitted:[uid]});}
  return {ok:true};
}));
const skipQuestion = callable(async (data, uid) => db.runTransaction(async tx => {
  const ref = root.collection('questions').doc(id(data.questionId)), [p,q] = await Promise.all([tx.get(root),tx.get(ref)]);
  if (!q.exists) fail('Question not found.');
  if (q.data().status === 'skipped') return {ok:true};
  if (q.data().status !== 'open') fail('The answers have already been revealed.');
  tx.update(ref,{status:'skipped',skippedBy:uid});
  for (const member of p.data().members) tx.delete(root.collection('sealed').doc(`${ref.id}_${member}`));
  return {ok:true};
}));
const replyQuestion = callable(async (data, uid) => db.runTransaction(async tx => {
  const q = await tx.get(root.collection('questions').doc(id(data.questionId)));
  if (q.data()?.status !== 'revealed') fail('Replies open after both answers are revealed.');
  const ref = root.collection('questions').doc(data.questionId).collection('replies').doc(id(data.requestId)), prior = await tx.get(ref);
  if (!prior.exists) tx.create(ref,{sender:uid,text:text(data.text,4000),createdAt:stamp()});
  return {ok:true};
}));

return {updateDisplayName, updateProfile, readPrivateGame, startMatch, makeMove, endMatch, respondEndMatch, requestScoreReset, respondScoreReset, sendMessage, askQuestion, submitAnswer, skipQuestion, replyQuestion};
}
