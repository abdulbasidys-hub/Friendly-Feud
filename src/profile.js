export const PLAYER_COLORS=['#ffbd35','#b36bff','#ff5578','#20c8a4','#38a4ff','#ff823f','#ef64cf','#60c84b','#df4242','#5464f5','#08a3a5','#9554d8'];
export const defaultColor=uid=>uid==='friend-two'?'#b36bff':'#ffbd35';
export const playerColor=(profiles,uid)=>profiles?.[uid]?.color||defaultColor(uid);
export function colorInk(hex){const n=parseInt(hex.slice(1),16),brightness=((n>>16)*299+((n>>8)&255)*587+(n&255)*114)/1000;return brightness>155?'#17283c':'#ffffff';}
export const playerPhoto=uid=>uid==='friend-one'?'/avatars/player-one-nightfall.webp':uid==='friend-two'?'/avatars/player-two-enhanced.png':null;
