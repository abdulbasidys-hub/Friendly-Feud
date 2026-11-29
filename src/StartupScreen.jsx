import React from 'react';
export function StartupScreen({error,onRetry}){
  return <div className="loading"><img src="/icons/icon-192.png" width="72" height="72" alt="Friendly Feud" style={{borderRadius:18}}/>{error?<><h1 style={{fontSize:24}}>Unable to connect</h1><p role="alert" style={{maxWidth:420,textAlign:'center',padding:'0 20px'}}>{error}</p><button className="button primary" onClick={onRetry}>Try again</button></>:<><div className="loader"/><p>Opening Friendly Feud</p></>}</div>;
}
