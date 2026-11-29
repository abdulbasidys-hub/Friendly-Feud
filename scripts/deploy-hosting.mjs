import {api,app,project} from './cloud.mjs';
import {readdir,readFile} from 'node:fs/promises';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
async function walk(dir){const files=[];for(const item of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,item.name);if(item.isDirectory())files.push(...await walk(p));else files.push(p);}return files;}
const base=`https://firebasehosting.googleapis.com/v1beta1/sites/${project}`;
const version=await api(`${base}/versions`,'POST',{config:{rewrites:[{glob:'**',path:'/index.html'}],headers:[{glob:'**',headers:{'X-Content-Type-Options':'nosniff','Referrer-Policy':'strict-origin-when-cross-origin'}}]}});
const blobs=new Map(),files={},directory=process.env.FRIENDLY_FEUD_HOSTING_DIR || 'dist';
for(const file of await walk(directory)){const bytes=gzipSync(await readFile(file)),hash=createHash('sha256').update(bytes).digest('hex');blobs.set(hash,bytes);files['/'+path.relative(directory,file).split(path.sep).join('/')]=hash;}
const populate=await api(`https://firebasehosting.googleapis.com/v1beta1/${version.name}:populateFiles`,'POST',{files});
for(const hash of populate.uploadRequiredHashes || []){const {access_token}=await app.options.credential.getAccessToken();const r=await fetch(`${populate.uploadUrl}/${hash}`,{method:'POST',headers:{Authorization:`Bearer ${access_token}`,'Content-Type':'application/octet-stream'},body:blobs.get(hash)});if(!r.ok)throw new Error(`Hosting upload failed: ${r.status}`);}
await api(`https://firebasehosting.googleapis.com/v1beta1/${version.name}?update_mask=status`,'PATCH',{status:'FINALIZED'});
await api(`${base}/releases?versionName=${encodeURIComponent(version.name)}`,'POST',{});
console.log(`Firebase Hosting published: https://${project}.web.app`);
