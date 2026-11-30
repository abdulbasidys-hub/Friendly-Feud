import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import path from 'node:path';
import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto';
const directory=process.env.FRIENDLY_FEUD_PRIVATE_DIR || path.join(homedir(),'.friendly-feud');
if(!process.env.FRIENDLY_FEUD_ACCESS_JSON&&!process.env.VERCEL)await mkdir(directory,{recursive:true});
export const credentialPath=path.join(directory,'player-access.json');
let settings=process.env.FRIENDLY_FEUD_ACCESS_JSON?JSON.parse(process.env.FRIENDLY_FEUD_ACCESS_JSON):await readFile(credentialPath,'utf8').then(JSON.parse).catch(e=>{if(e.code!=='ENOENT')throw e;return null;});
if(process.env.VERCEL&&!process.env.FRIENDLY_FEUD_ACCESS_JSON)throw Object.assign(Error('Set FRIENDLY_FEUD_ACCESS_JSON in the server environment'),{code:'server/not-configured'});
if(!settings){settings={sessionSecret:randomBytes(48).toString('base64url'),players:[{uid:'friend-one',name:'Player One',code:randomBytes(5).toString('hex').toUpperCase()},{uid:'friend-two',name:'Player Two',code:randomBytes(5).toString('hex').toUpperCase()}]};await writeFile(credentialPath,JSON.stringify(settings,null,2),{mode:0o600});}
const config=await readFile('operator-config.json','utf8').then(JSON.parse).catch(()=>null);
if(config?.players&&!process.env.FRIENDLY_FEUD_ACCESS_JSON){if(config.players.length!==2||new Set(config.players.map(p=>p.uid)).size!==2)throw Error('Exactly two players are required.');for(const p of config.players){const existing=settings.players.find(x=>x.uid===p.uid);if(!existing)throw Error('The existing player UIDs cannot be changed.');existing.name=p.name;}await writeFile(credentialPath,JSON.stringify(settings,null,2),{mode:0o600});}
export const players=settings.players;
export const sessionSecret=settings.sessionSecret;
const normalizeCode=code=>String(code).replace(/[\s\u200b-\u200d\ufeff]/gu,'').toUpperCase();
const hashes=new Map(players.map(p=>[p.uid,scryptSync(normalizeCode(p.code),sessionSecret,32)]));
export function playerForCode(code){
  if(typeof code!=='string'||code.length>256)return null;
  const actual=scryptSync(normalizeCode(code),sessionSecret,32);let found=null;
  for(const player of players)if(timingSafeEqual(actual,hashes.get(player.uid)))found=player;
  return found;
}
export function verifyCode(uid,code){const player=playerForCode(code);return Boolean(player&&player.uid===uid);}
