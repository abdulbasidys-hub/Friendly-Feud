const localMoves=new Set();
export function markLocalMove(id,move){localMoves.add(id+':'+move);if(localMoves.size>64)localMoves.delete(localMoves.values().next().value);}
export function consumeLocalMove(id,move){const key=id+':'+move,found=localMoves.has(key);localMoves.delete(key);return found;}
let context,enabled=true;
export function setSoundEnabled(value){enabled=value;}
function unlock(){try{if(!context||context.state==='closed')context=new (window.AudioContext||window.webkitAudioContext)();if(context.state==='suspended')context.resume().catch(()=>{});}catch{}}
export function installAudio(){const wake=()=>unlock();window.addEventListener('pointerdown',wake);window.addEventListener('keydown',wake);window.addEventListener('touchend',wake);return()=>{window.removeEventListener('pointerdown',wake);window.removeEventListener('keydown',wake);window.removeEventListener('touchend',wake);};}
export function playSound(kind='tap'){
  if(!enabled)return;unlock();if(!context)return;if(context.state!=='running'){context.resume().then(()=>{if(enabled&&context.state==='running')renderSound(kind);}).catch(()=>{});return;}renderSound(kind);
}
function renderSound(kind){
  const notes={tap:[[580,0,.05]],move:[[410,0,.07],[590,.045,.08]],drop:[[560,0,.045],[340,.035,.075],[220,.075,.11]],send:[[500,0,.07],[850,.06,.1]],receive:[[780,0,.06],[620,.07,.1]],win:[[523,0,.14],[659,.12,.14],[784,.24,.2],[1046,.39,.3]],lose:[[440,0,.14],[349,.14,.22]],draw:[[440,0,.12],[523,.13,.2]],shot:[[180,0,.035],[110,.035,.09]],reveal:[[420,0,.09],[630,.08,.15]]}[kind]||[[580,0,.05]];
  for(const [frequency,delay,length]of notes){const start=context.currentTime+delay,osc=context.createOscillator(),gain=context.createGain();osc.type='triangle';osc.frequency.setValueAtTime(frequency,start);gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(kind==='drop'?.13:.065,start+.009);gain.gain.exponentialRampToValueAtTime(.0001,start+length);osc.connect(gain);gain.connect(context.destination);osc.start(start);osc.stop(start+length+.015);}
}
