import {randomInt} from 'node:crypto';
import {createRequire} from 'node:module';
import {rack,poolMove} from './pool.js';
import {dartImpact,arrowImpact} from './gestures.js';
import {claimDotLine} from './dots.js';
const require=createRequire(import.meta.url);
let dictionary;
export function prepareGames(){dictionary ||= new Set(require('an-array-of-english-words'));}
function huntLetters(){const dice=['AAEEGN','ABBJOO','ACHOPS','AFFKPS','AOOTTW','CIMOTU','DEILRX','DELRVY','DISTTY','EEGHNW','EEINSU','EHRTVW','EIOSST','ELRTTY','HIMNQU','HLNNRZ'];for(let i=dice.length-1;i>0;i--){const j=randomInt(i+1);[dice[i],dice[j]]=[dice[j],dice[i]];}return dice.map(die=>die[randomInt(6)]);}
const common='planet garden silver orange bridge forest candle pocket window friend summer winter puzzle rocket animal banana bottle camera castle cherry circle coffee cotton desert dragon flower frozen guitar island jacket jungle kitten ladder lemon little magnet marble monkey mother mountain music nature ocean pencil pepper picnic pillow planet pocket purple rabbit rainbow river rocket school shadow simple soccer spider spring square star storm stream street sugar sunset table tiger travel turtle valley velvet village violet water window wonder yellow zebra'.split(' ');
const words=[...new Set(common.filter(w=>w.length>=5&&w.length<=8))];
const choose=()=>words[randomInt(words.length)];
function shuffle(word){let letters;do{letters=[...word];for(let i=letters.length-1;i>0;i--){const j=randomInt(i+1);[letters[i],letters[j]]=[letters[j],letters[i]];}}while(letters.join('')===word);return letters.join('').toUpperCase();}
const points=members=>Object.fromEntries(members.map(uid=>[uid,0]));
const finish=(state,turn,winner=null,done=false)=>({state,turn,status:done?winner?'won':'draw':'active',winner:done?winner:null,winningLine:[]});
const leader=(scores,members)=>scores[members[0]]===scores[members[1]]?null:scores[members[0]]>scores[members[1]]?members[0]:members[1];
const clean=v=>typeof v==='string'?v.trim().toLowerCase().replace(/\s+/g,' '):'';
function validText(v,max=300){if(typeof v!=='string'||!v.trim()||v.length>max)throw Error(`Enter between 1 and ${max} characters.`);return v.trim();}
export function scoreGuess(answer,guess){
  const feedback=Array(guess.length).fill('absent'),remaining={};
  for(let i=0;i<answer.length;i++){if(guess[i]===answer[i])feedback[i]='correct';else remaining[answer[i]]=(remaining[answer[i]]||0)+1;}
  for(let i=0;i<guess.length;i++)if(feedback[i]!=='correct'&&remaining[guess[i]]>0){feedback[i]='present';remaining[guess[i]]--;}
  return feedback;
}
export function newGame(game,starter,members,options={}){
  if(game==='wordguess')return {state:{phase:'choose',chooser:starter,delegated:false,wordLength:7,guesses:[],answer:null},secret:{word:''}};
  if(game==='twenty')return {state:{phase:'secret',thinker:starter,asked:0,history:[],currentQuestion:null},secret:{answer:''}};
  if(game==='rps')return {state:{round:1,points:points(members),submitted:[],lastRound:null},secret:{choices:{}}};
  if(game==='scramble'){const selected=[];while(selected.length<5){const word=choose();if(!selected.includes(word))selected.push(word);}return {state:{round:1,scrambled:shuffle(selected[0]),points:points(members),submitted:[],lastRound:null},secret:{words:selected,answers:{}}};}
  if(game==='dots'){const size=options.dotsSize??4;if(![4,5,6].includes(size))throw Error('Choose 4 by 4, 5 by 5, or 6 by 6 boxes.');return {state:{size,edges:Array(2*size*(size+1)).fill(null),boxes:Array(size*size).fill(null),points:points(members)}};}
  if(game==='archery')return {state:{round:1,roundWins:points(members),roundPoints:points(members),lastRound:null,shots:Object.fromEntries(members.map(uid=>[uid,[]])),points:points(members),wind:{x:(randomInt(21)-10)/100,y:(randomInt(21)-10)/100}}};
  if(game==='darts')return {state:{remaining:Object.fromEntries(members.map(uid=>[uid,301])),mode:301,doubleOut:false,visitStart:301,darts:0,lastShots:[],lastVisit:null}};
  if(game==='pool')return {state:{balls:rack(),groups:Object.fromEntries(members.map(uid=>[uid,null])),potted:[],ballInHand:null,lastShot:null}};
  if(game==='hunt'){prepareGames();return {state:{letters:huntLetters(),mode:'timed',started:{},finished:[],found:[],points:points(members),turns:points(members)}};}
  throw Error('Unknown game.');
}
export function dartScore(x,y){const r=Math.hypot(x,y);if(r>1)return {score:0,double:false};if(r<=.045)return {score:50,double:true};if(r<=.1)return {score:25,double:false};const numbers=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5],angle=(Math.atan2(x,-y)+Math.PI*2+Math.PI/20)%(Math.PI*2),number=numbers[Math.floor(angle/(Math.PI*2)*20)];return {score:number*(r>=.91?2:r>=.54&&r<=.62?3:1),double:r>=.91};}
export function wordPath(letters,word){word=word.toUpperCase();function walk(index,n,used){if(letters[index]!==word[n]||used.has(index))return false;if(n===word.length-1)return true;used=new Set([...used,index]);const y=Math.floor(index/4),x=index%4;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const ny=y+dy,nx=x+dx;if((dx||dy)&&ny>=0&&ny<4&&nx>=0&&nx<4&&walk(ny*4+nx,n+1,used))return true;}return false;}return letters.some((_,i)=>walk(i,0,new Set()));}
export function applyExtraMove(match,uid,move,members,secret={}){
  if(!move||typeof move!=='object'||Array.isArray(move))throw Error('Choose a valid move.');
  if(match.status!=='active')throw Error('This match has finished.');
  const simultaneous=['rps','scramble'].includes(match.game)||(match.game==='hunt'&&match.state.mode==='timed'),other=members.find(m=>m!==uid);
  if(!simultaneous&&match.turn!==uid)throw Error('It is not your turn.');
  const state=structuredClone(match.state),hidden=structuredClone(secret);
  if(match.game==='wordguess'){
    if(state.phase==='choose'){
      if(move.type==='delegate'){if(state.delegated)throw Error('The other player is already setting the word.');state.chooser=other;state.delegated=true;return {update:finish(state,other),secret:hidden};}
      if(uid!==state.chooser||move.type!=='choose'||typeof move.word!=='string'||!/^[a-zA-Z]{3,10}$/.test(move.word.trim()))throw Error('Choose a word of 3–10 letters, with no spaces.');
      hidden.word=move.word.trim().toUpperCase();state.wordLength=hidden.word.length;state.phase='guess';return {update:finish(state,other),secret:hidden};
    }
    if(move.type!=='guess'||typeof move.word!=='string')throw Error('Enter your guess.');
    const word=move.word.trim().toUpperCase();if(!/^[A-Z]+$/.test(word)||word.length!==state.wordLength)throw Error(`Enter a ${state.wordLength}-letter word.`);
    const feedback=scoreGuess(hidden.word,word);state.guesses.push({word,feedback});const correct=word===hidden.word,done=correct||state.guesses.length===6;
    if(done){state.phase='finished';state.answer=hidden.word;}
    return {update:finish(state,uid,done?correct?uid:state.chooser:null,done),secret:hidden};
  }
  if(match.game==='pool')return {update:poolMove(match,uid,move,members),secret:hidden};
  if(match.game==='twenty'){
    if(state.phase==='secret'){if(uid!==state.thinker||move.type!=='secret')throw Error('The secret keeper needs to choose a secret.');hidden.answer=validText(move.text,100);state.phase='ask';return {update:finish(state,other),secret:hidden};}
    if(state.phase==='ask'){
      if(move.type==='guess'){const guess=validText(move.text,100),correct=clean(guess)===clean(hidden.answer);state.asked++;state.history.push({kind:'guess',question:`Guess: ${guess}`,answer:correct?'Correct!':'Not quite.'});const done=correct||state.asked>=20;if(done){state.answer=hidden.answer;state.phase='finished';}return {update:finish(state,uid,correct?uid:state.thinker,done),secret:hidden};}
      if(move.type!=='question')throw Error('Ask a yes/no question or make a guess.');state.currentQuestion=validText(move.text);state.phase='answer';return {update:finish(state,other),secret:hidden};
    }
    if(state.phase==='answer'){if(move.type!=='answer'||!['Yes','No','Sometimes','Not sure','Correct!'].includes(move.answer))throw Error('Choose a response.');state.asked++;state.history.push({kind:'question',question:state.currentQuestion,answer:move.answer});state.currentQuestion=null;const correct=move.answer==='Correct!',done=correct||state.asked>=20;state.phase=done?'finished':'ask';if(done)state.answer=hidden.answer;return {update:finish(state,other,done?correct?other:state.thinker:null,done),secret:hidden};}
  }
  if(match.game==='rps'){
    if(!['rock','paper','scissors'].includes(move.choice))throw Error('Choose rock, paper, or scissors.');if(state.submitted.includes(uid))throw Error('Your choice is already locked.');hidden.choices[uid]=move.choice;state.submitted.push(uid);
    if(state.submitted.length===2){const [a,b]=members,choices=hidden.choices,winner=choices[a]===choices[b]?null:({rock:'scissors',paper:'rock',scissors:'paper'}[choices[a]]===choices[b]?a:b);if(winner)state.points[winner]++;state.lastRound={choices,winner,round:state.round};state.history=[...(state.history||[]),state.lastRound];state.round++;state.submitted=[];hidden.choices={};const done=winner&&state.points[winner]>=3;return {update:finish(state,other,done?winner:null,Boolean(done)),secret:hidden};}
    return {update:finish(state,other),secret:hidden};
  }
  if(match.game==='scramble'){
    if(typeof move.guess!=='string'||move.guess.length>40)throw Error('Enter a word or pass.');if(state.submitted.includes(uid))throw Error('Your answer is already locked.');hidden.answers[uid]=clean(move.guess);state.submitted.push(uid);
    if(state.submitted.length===2){const word=hidden.words[state.round-1];for(const member of members)if(hidden.answers[member]===word)state.points[member]++;state.lastRound={word,answers:hidden.answers,round:state.round,scrambled:state.scrambled};state.history=[...(state.history||[]),state.lastRound];const done=state.round===5;state.round++;state.submitted=[];hidden.answers={};if(!done)state.scrambled=shuffle(hidden.words[state.round-1]);return {update:finish(state,other,done?leader(state.points,members):null,done),secret:hidden};}
    return {update:finish(state,other),secret:hidden};
  }
  if(match.game==='dots'){
    const claimed=claimDotLine(state,uid,move.edge),done=claimed.state.boxes.every(Boolean);return {update:finish(claimed.state,claimed.gained?uid:other,done?leader(claimed.state.points,members):null,done),secret:hidden};
  }
  if(match.game==='archery'||match.game==='darts'){
    if(match.game==='darts'&&move.type==='configure'){
      if(state.lastShots.length||state.darts||state.remaining[members[0]]!==(state.mode||301)||state.remaining[members[1]]!==(state.mode||301))throw Error('Choose the mode before the first dart.');
      if(![101,201,301].includes(move.mode)||typeof move.doubleOut!=='boolean')throw Error('Choose 101, 201, or 301.');state.mode=move.mode;state.doubleOut=move.doubleOut;state.remaining=Object.fromEntries(members.map(member=>[member,move.mode]));state.visitStart=move.mode;return {update:finish(state,uid),secret:hidden};
    }
    if(move.gesture)move={...move,...(match.game==='darts'?dartImpact(move.gesture):arrowImpact(move.gesture))};
    if(!Number.isFinite(move.x)||!Number.isFinite(move.y)||Math.abs(move.x)>1.5||Math.abs(move.y)>1.5)throw Error('Aim at the target.');
    if(match.game==='archery'){
      const x=move.x+state.wind.x,y=move.y+state.wind.y,score=Math.max(0,10-Math.floor(Math.hypot(x,y)*10));state.shots[uid].push({x,y,score});state.points[uid]+=score;state.wind={x:(randomInt(21)-10)/100,y:(randomInt(21)-10)/100};
      if(!state.roundWins){const done=members.every(m=>state.shots[m].length>=9);return {update:finish(state,other,done?leader(state.points,members):null,done),secret:hidden};}
      state.roundPoints[uid]+=score;let turn=state.shots[uid].length%3===0?other:uid,done=false,winner=null;
      if(members.every(member=>state.shots[member].length===state.round*3)){
        const roundWinner=leader(state.roundPoints,members);if(roundWinner)state.roundWins[roundWinner]++;state.lastRound={round:state.round,winner:roundWinner,points:{...state.roundPoints}};done=members.some(member=>state.roundWins[member]>=2)||state.round===3;winner=done?leader(state.roundWins,members):null;state.round++;state.roundPoints=points(members);turn=match.starter;
      }
      return {update:finish(state,turn,winner,done),secret:hidden};
    }
    const {score,double}=dartScore(move.x,move.y),remaining=state.remaining[uid]-score,bust=remaining<0||((state.doubleOut??true)&&(remaining===1||(remaining===0&&!double)));state.lastShots.push({x:move.x,y:move.y,score,bust,uid});state.lastShots=state.lastShots.slice(-3);state.darts++;
    if(remaining===0&&!bust){state.remaining[uid]=0;return {update:finish(state,other,uid,true),secret:hidden};}
    if(bust||state.darts===3){state.remaining[uid]=bust?state.visitStart:remaining;state.lastVisit={uid,bust,scored:bust?0:state.visitStart-remaining};state.darts=0;state.visitStart=state.remaining[other];return {update:finish(state,other),secret:hidden};}
    state.remaining[uid]=remaining;return {update:finish(state,uid),secret:hidden};
  }
  if(match.game==='hunt'){
    if(state.mode==='timed'){
      const now=Date.now();
      for(const member of members)if(state.started[member]&&now>=state.started[member]+80000&&!state.finished.includes(member))state.finished.push(member);
      if(move.type==='start'){if(state.started[uid])throw Error('Your timer is already running.');state.started[uid]=now;}
      else if(move.type==='finish'){if(!state.started[uid])throw Error('Start your timer first.');if(now<state.started[uid]+80000)throw Error('Your timer is still running.');if(!state.finished.includes(uid))state.finished.push(uid);}
      else{
        if(!state.started[uid])throw Error('Start your 80-second round first.');
        if(!state.finished.includes(uid)){
          const word=clean(move.word);if(!/^[a-z]{3,16}$/.test(word))throw Error('Find a word of at least three letters.');if(state.found.some(item=>item.uid===uid&&item.word===word))throw Error('You already found that word.');if(!wordPath(state.letters,word))throw Error('Use neighboring tiles without repeating a tile.');dictionary ||= new Set(require('an-array-of-english-words'));if(!dictionary.has(word))throw Error('That word is not in the dictionary.');const score=word.length===3?100:word.length===4?400:word.length===5?800:word.length===6?1400:1800+(word.length-7)*400;state.points[uid]+=score;state.found.push({uid,word,score});
        }
      }
      const done=state.finished.length===2;return {update:finish(state,other,done?leader(state.points,members):null,done),secret:hidden};
    }

    const word=clean(move.word);if(word){if(!/^[a-z]{3,16}$/.test(word))throw Error('Find a word of at least three letters.');if(state.found.some(w=>w.word===word))throw Error('That word has already been found.');if(!wordPath(state.letters,word))throw Error('Use neighboring tiles without repeating a tile.');dictionary ||= new Set(require('an-array-of-english-words'));if(!dictionary.has(word))throw Error('That word is not in the dictionary.');const score=Math.min(5,word.length-2);state.points[uid]+=score;state.found.push({uid,word,score});}
    state.turns[uid]++;const done=members.every(m=>state.turns[m]>=5);return {update:finish(state,other,done?leader(state.points,members):null,done),secret:hidden};
  }
  throw Error('Unknown move.');
}
