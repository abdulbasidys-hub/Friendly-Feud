import {DatabaseSync} from 'node:sqlite';
import {Timestamp} from 'firebase-admin/firestore';
import {mkdir,chmod} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import path from 'node:path';

const marker={__roomServerTime:true};
function encode(value){if(value?.toMillis&&Number.isInteger(value.seconds))return {__roomTimestamp:[value.seconds,value.nanoseconds]};if(Array.isArray(value))return value.map(encode);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,encode(item)]));return value;}
function decode(value){if(value?.__roomTimestamp)return new Timestamp(...value.__roomTimestamp);if(Array.isArray(value))return value.map(decode);if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,decode(item)]));return value;}
function resolveTime(value,time){if(value?.__roomServerTime===true)return time;if(value?.toMillis)return value;if(Array.isArray(value))return value.map(item=>resolveTime(item,time));if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,resolveTime(item,time)]));return value;}
const stringify=value=>JSON.stringify(encode(value)),parse=value=>decode(JSON.parse(value));
function patch(object,fields){const next=structuredClone(encode(object));for(const [field,value]of Object.entries(fields)){const keys=field.split('.');let cursor=next;for(const key of keys.slice(0,-1))cursor=cursor[key]??={};cursor[keys.at(-1)]=encode(value);}return decode(next);}
const comparable=value=>value?.toMillis?value.toMillis():value instanceof Date?value.getTime():value;

export async function openRoomDatabase({cloud,directory,projectId,space='spaces/our-space'}){
  await mkdir(directory,{recursive:true,mode:0o700});const filename=path.join(directory,`room-${projectId}.sqlite`),sql=new DatabaseSync(filename);
  await chmod(filename,0o600).catch(()=>{});
  sql.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS documents(path TEXT PRIMARY KEY, body TEXT NOT NULL, version INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS metadata(key TEXT PRIMARY KEY,value TEXT NOT NULL); CREATE TABLE IF NOT EXISTS outbox(id INTEGER PRIMARY KEY AUTOINCREMENT,body TEXT NOT NULL);');
  const getRow=sql.prepare('SELECT * FROM documents WHERE path=?'),upsert=sql.prepare('INSERT INTO documents(path,body,version) VALUES(?,?,?) ON CONFLICT(path) DO UPDATE SET body=excluded.body,version=excluded.version'),remove=sql.prepare('DELETE FROM documents WHERE path=?'),meta=sql.prepare('SELECT value FROM metadata WHERE key=?'),putMeta=sql.prepare('INSERT INTO metadata(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value');
  if(!meta.get('initialized')){
    const initial=await cloud.doc(space).get(),rows=[];if(initial.exists)rows.push(initial);
    const collections=await Promise.all(['matches','results','messages','questions','reveals','gameSecrets','sealed','requests'].map(name=>cloud.doc(space).collection(name).get()));for(const snapshot of collections)rows.push(...snapshot.docs);
    const replies=await cloud.collectionGroup('replies').get();rows.push(...replies.docs.filter(doc=>doc.ref.path.startsWith(space+'/questions/')));
    for(const name of ['attempts','timeline']){const nested=await cloud.collectionGroup(name).get();rows.push(...nested.docs.filter(doc=>doc.ref.path.startsWith(space+'/matches/')));}
    sql.exec('BEGIN IMMEDIATE');try{for(const row of rows)upsert.run(row.ref.path,stringify(row.data()),row.updateTime?.toMillis()||Date.now());putMeta.run('clock',String(Date.now()));putMeta.run('initialized','true');sql.exec('COMMIT');}catch(error){sql.exec('ROLLBACK');sql.close();throw error;}
  }
  const watchers=new Set();let queue=Promise.resolve(),syncPromise=null,retryTimer=null,closed=false,lastSyncError=null;
  const enqueue=task=>{const result=queue.then(task);queue=result.catch(()=>{});return result;};
  function snapshot(ref){const row=getRow.get(ref.path);return {id:ref.id,ref,exists:Boolean(row),updateTime:row?Timestamp.fromMillis(row.version):undefined,data:()=>row?parse(row.body):undefined};}
  function querySnapshot(query,previous=new Map()){
    let docs=sql.prepare('SELECT path FROM documents').all().filter(row=>query.group?row.path.split('/').at(-2)===query.group:row.path.startsWith(query.path+'/')&&!row.path.slice(query.path.length+1).includes('/')).map(row=>snapshot(doc(row.path)));
    for(const filter of query.filters)docs=docs.filter(item=>filter.op==='=='?item.data()[filter.field]===filter.value:filter.op==='in'?filter.value.includes(item.data()[filter.field]):true);
    if(query.orders.length)docs.sort((a,b)=>{for(const order of query.orders){const av=comparable(order.field==='__name__'?a.id:a.data()[order.field]),bv=comparable(order.field==='__name__'?b.id:b.data()[order.field]),difference=av<bv?-1:av>bv?1:0;if(difference)return order.direction==='desc'?-difference:difference;}return a.id.localeCompare(b.id);});
    if(query.after){docs=docs.filter(item=>{for(let i=0;i<query.orders.length;i++){const order=query.orders[i],a=comparable(order.field==='__name__'?item.id:item.data()[order.field]),b=comparable(query.after[i]);if(a!==b)return order.direction==='desc'?a<b:a>b;}return false;});}
    if(query.maximum!==null)docs=docs.slice(0,query.maximum);
    const current=new Map(docs.map(item=>[item.ref.path,item])),changes=[];
    for(const item of docs){const before=previous.get(item.ref.path);if(!before||before.updateTime.toMillis()!==item.updateTime.toMillis())changes.push({type:before?'modified':'added',doc:item});}
    for(const [key,item]of previous)if(!current.has(key))changes.push({type:'removed',doc:item});
    return {docs,size:docs.length,empty:!docs.length,docChanges:()=>changes,current};
  }
  function watch(target,callback,onError){const entry={target,callback,onError,previous:new Map(),version:null,active:true,initial:true};watchers.add(entry);queueMicrotask(()=>emit(entry));return()=>{entry.active=false;watchers.delete(entry);};}
  function emit(entry){if(!entry.active)return;try{if(entry.target.kind==='document'){const value=snapshot(entry.target),version=value.updateTime?.toMillis()||0;if(entry.initial||entry.version!==version){entry.version=version;entry.initial=false;entry.callback(value);}}else{const value=querySnapshot(entry.target,entry.previous);entry.previous=value.current;if(entry.initial||value.docChanges().length){entry.initial=false;entry.callback(value);}}}catch(error){entry.onError?.(error);}}
  function notify(){queueMicrotask(()=>{for(const entry of watchers)emit(entry);});}
  function apply(operations){
    if(!operations.length)return [];
    const now=Math.max(Date.now(),Number(meta.get('clock')?.value||0)+1),time=Timestamp.fromMillis(now),replication=[];
    sql.exec('BEGIN IMMEDIATE');
    try{
      for(const operation of operations){const ref=operation.ref,before=snapshot(ref);
        if(operation.condition?.lastUpdateTime?.toMillis()!==undefined&&operation.condition.lastUpdateTime.toMillis()!==before.updateTime?.toMillis())throw Object.assign(Error('Document version changed.'),{code:9});
        if(operation.kind==='create'&&before.exists)throw Object.assign(Error('Document already exists.'),{code:6});
        if(operation.kind==='update'&&!before.exists)throw Object.assign(Error('Document not found.'),{code:5});
        if(operation.kind==='delete'){remove.run(ref.path);replication.push({path:ref.path,deleted:true});continue;}
        const input=resolveTime(operation.data,time),value=operation.kind==='update'?patch(before.data(),input):operation.merge?{...before.data(),...input}:input;
        upsert.run(ref.path,stringify(value),now);replication.push({path:ref.path,data:encode(value)});
      }
      putMeta.run('clock',String(now));sql.prepare('INSERT INTO outbox(body) VALUES(?)').run(JSON.stringify(replication));sql.exec('COMMIT');
    }catch(error){sql.exec('ROLLBACK');throw error;}
    notify();kick();return operations.map(()=>({writeTime:time}));
  }
  function writer(){const operations=[],value={get:async ref=>snapshot(ref),getAll:async(...refs)=>refs.map(snapshot),create(ref,data){operations.push({kind:'create',ref,data});return value;},set(ref,data,options={}){operations.push({kind:'set',ref,data,merge:options.merge});return value;},update(ref,data,condition){operations.push({kind:'update',ref,data,condition});return value;},delete(ref){operations.push({kind:'delete',ref});return value;},commit:()=>enqueue(()=>apply(operations)),operations};return value;}
  function query(pathValue,options={}){const value={kind:'query',path:pathValue,group:options.group,orders:options.orders||[],filters:options.filters||[],maximum:options.maximum??null,after:options.after||null,doc:id=>doc(pathValue+'/'+(id||randomUUID().replaceAll('-',''))),orderBy(field,direction='asc'){return query(pathValue,{...value,orders:[...value.orders,{field,direction}]});},where(field,op,filterValue){return query(pathValue,{...value,filters:[...value.filters,{field,op,value:filterValue}]});},limit(maximum){return query(pathValue,{...value,maximum});},startAfter(...after){return query(pathValue,{...value,after});},get:async()=>querySnapshot(value),onSnapshot:(fn,error)=>watch(value,fn,error)};return value;}
  function doc(pathValue){return {kind:'document',path:pathValue,id:pathValue.split('/').at(-1),parent:{path:pathValue.slice(0,pathValue.lastIndexOf('/'))},get:async()=>snapshot(doc(pathValue)),collection:name=>query(pathValue+'/'+name),create:data=>enqueue(()=>apply([{kind:'create',ref:doc(pathValue),data}])),set:(data,options={})=>enqueue(()=>apply([{kind:'set',ref:doc(pathValue),data,merge:options.merge}])),update:data=>enqueue(()=>apply([{kind:'update',ref:doc(pathValue),data}])),delete:()=>enqueue(()=>apply([{kind:'delete',ref:doc(pathValue)}])),onSnapshot:(fn,error)=>watch(doc(pathValue),fn,error)};}
  function kick(){if(closed||syncPromise)return;syncPromise=(async()=>{while(!closed){const item=sql.prepare('SELECT id,body FROM outbox ORDER BY id LIMIT 1').get();if(!item)break;const operations=JSON.parse(item.body);for(let offset=0;offset<operations.length;offset+=400){const batch=cloud.batch();for(const operation of operations.slice(offset,offset+400))if(operation.deleted)batch.delete(cloud.doc(operation.path));else batch.set(cloud.doc(operation.path),decode(operation.data));await batch.commit();}sql.prepare('DELETE FROM outbox WHERE id=?').run(item.id);lastSyncError=null;}})().catch(error=>{lastSyncError=error.code||'unavailable';if(!closed)retryTimer=setTimeout(kick,2000);}).finally(()=>{syncPromise=null;});}
  const database={doc,collection:query,collectionGroup:name=>query('',{group:name}),getAll:async(...refs)=>refs.map(snapshot),batch:writer,runTransaction:handler=>enqueue(async()=>{const transaction=writer(),result=await handler(transaction);apply(transaction.operations);return result;}),serverTimestamp:()=>marker,filename,pending:()=>Number(sql.prepare('SELECT count(*) AS count FROM outbox').get().count),syncError:()=>lastSyncError,async flush(){kick();await syncPromise;if(database.pending())throw Error('Firestore synchronization is pending.');},async close(){await queue;closed=true;clearTimeout(retryTimer);await syncPromise;watchers.clear();sql.close();}};
  kick();return database;
}
