import React from 'react';
import {X,Circle} from 'lucide-react';
export function StartupScreen({error,onRetry}){
  return <div className="loading"><div className={`loading-mark ${error?'paused':''}`} role="status" aria-label={error?'Friendly Feud':'Loading'}><div className="loading-orbit"><span className="loading-symbol cross"><X strokeWidth={3}/></span><span className="loading-symbol circle"><Circle strokeWidth={3}/></span></div></div>{error&&<><h1 style={{fontSize:24}}>Unable to connect</h1><p role="alert" style={{maxWidth:420,textAlign:'center',padding:'0 20px'}}>{error}</p><button className="button primary" onClick={onRetry}>Try again</button></>}</div>;
}
