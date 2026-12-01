export const COLOUR_CHOICES=[['Ocean','#4f6fd2'],['Amethyst','#7664bd'],['Rose','#cf7c98'],['Jade','#438e7a'],['Apricot','#dda477'],['Slate','#7996b5'],['Orchid','#b381a8'],['Sage','#85a58d'],['Coral','#d07e70'],['Honey','#c6a66b'],['Lagoon','#6a9faa'],['Lilac','#a18ac8']];
export const PLAYER_COLORS=COLOUR_CHOICES.map(([,colour])=>colour);
export const colourName=colour=>COLOUR_CHOICES.find(([,value])=>value===colour)?.[0]||'Custom';
export const defaultColor=uid=>uid==='friend-two'?'#b36bff':'#ffbd35';
export const playerColor=(profiles,uid)=>profiles?.[uid]?.color||defaultColor(uid);
export function colorInk(hex){
  const linear=value=>{const c=value/255;return c<=.04045?c/12.92:((c+.055)/1.055)**2.4;};
  const luminance=colour=>{const n=parseInt(colour.slice(1),16);return .2126*linear(n>>16&255)+.7152*linear(n>>8&255)+.0722*linear(n&255);};
  const light=luminance(hex),dark=luminance('#111827');return (light+.05)/(dark+.05)>=1.05/(light+.05)?'#111827':'#ffffff';
}
export const playerPhoto=uid=>uid==='friend-one'?'/avatars/player-one-nightfall.webp':uid==='friend-two'?'/avatars/player-two-enhanced.png':null;
