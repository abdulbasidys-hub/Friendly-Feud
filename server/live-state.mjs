export function createLiveState({db,root,space,serialize,broadcast}){
  const cache=new Map(),matches=new Map(),snapshots=new Map(),stops=[];
  function accept(path,snapshot){const previous=snapshots.get(path)?.updateTime,next=snapshot.updateTime;if(previous&&next&&(previous.seconds>next.seconds||(previous.seconds===next.seconds&&previous.nanoseconds>next.nanoseconds)))return false;snapshots.set(path,snapshot);return true;}
  function document(path,value){const doc=value?serialize(value):null;cache.set(path,doc?[doc]:[]);broadcast('document',{path,doc});}
  function collection(path,snapshot){
    const changes=snapshot.docChanges().map(change=>({id:change.doc.id,doc:change.type==='removed'?null:serialize({...change.doc.data(),id:change.doc.id})}));
    if(!cache.has(path)){const docs=snapshot.docs.map(d=>serialize({...d.data(),id:d.id}));cache.set(path,docs);broadcast('snapshot',{path,docs});return;}
    if(!changes.length)return;const rows=new Map(cache.get(path).map(doc=>[doc.id,doc]));
    for(const change of changes)if(change.doc)rows.set(change.id,change.doc);else rows.delete(change.id);
    cache.set(path,[...rows.values()]);broadcast('patch',{path,changes});
  }
  function watchMatches(pair){
    const ids=new Set([pair?.activeMatch,pair?.lastMatch].filter(Boolean));
    for(const [id,stop]of matches)if(!ids.has(id)){stop();matches.delete(id);cache.delete(`${space}/matches/${id}`);snapshots.delete(`${space}/matches/${id}`);}
    for(const id of ids)if(!matches.has(id)){const path=`${space}/matches/${id}`;matches.set(id,db.doc(path).onSnapshot(s=>{if(accept(path,s))document(path,s.exists?{...s.data(),id:s.id}:null);},e=>console.error('Match stream:',e.code)));}
  }
  stops.push(root.onSnapshot(s=>{if(!accept(space,s))return;const pair=s.data();document(space,s.exists?{...pair,id:s.id}:null);watchMatches(pair);},e=>console.error('Space stream:',e.code)));
  for(const name of ['messages','questions','reveals','results']){
    let query=root.collection(name);
    if(name==='messages')query=query.orderBy('createdAt','desc').limit(30);
    if(name==='results')query=query.orderBy('finishedAt','desc').limit(30);
    if(name==='reveals')query=query.orderBy('revealedAt','desc').limit(30);
    stops.push(query.onSnapshot(s=>collection(`${space}/${name}`,s),e=>console.error('Collection stream:',name,e.code)));
  }
  stops.push(db.collectionGroup('replies').onSnapshot(snapshot=>{
    const grouped=new Map();for(const change of snapshot.docChanges()){if(!change.doc.ref.path.startsWith(`${space}/questions/`))continue;const path=change.doc.ref.parent.path;if(!grouped.has(path))grouped.set(path,[]);grouped.get(path).push(change);}
    for(const [path,changes]of grouped){const old=new Map((cache.get(path)||[]).map(doc=>[doc.id,doc]));for(const change of changes)if(change.type==='removed')old.delete(change.doc.id);else old.set(change.doc.id,serialize({...change.doc.data(),id:change.doc.id}));cache.set(path,[...old.values()]);broadcast('patch',{path,changes:changes.map(change=>({id:change.doc.id,doc:change.type==='removed'?null:serialize({...change.doc.data(),id:change.doc.id})}))});}
  },e=>console.error('Reply stream:',e.code)));
  return {cache,readSnapshot:path=>snapshots.get(path),confirmSnapshot(path,data,updateTime){const id=path.split('/').at(-1),snapshot={id,exists:true,data:()=>data,updateTime};if(accept(path,snapshot)){document(path,{...data,id});if(path===space)watchMatches(data);}},close(){stops.forEach(stop=>stop());matches.forEach(stop=>stop());}};
}
