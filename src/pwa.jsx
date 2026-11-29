import React,{useEffect,useState} from 'react';
export function InstallApp(){
  const [prompt,setPrompt]=useState(null),[help,setHelp]=useState(false),[installed,setInstalled]=useState(()=>Boolean(window.matchMedia?.('(display-mode: standalone)').matches||navigator.standalone));
  useEffect(()=>{const ready=event=>{event.preventDefault();setPrompt(event);},done=()=>{setInstalled(true);setPrompt(null);};window.addEventListener('beforeinstallprompt',ready);window.addEventListener('appinstalled',done);return()=>{window.removeEventListener('beforeinstallprompt',ready);window.removeEventListener('appinstalled',done);};},[]);
  if(installed)return null;
  async function install(){if(!prompt){setHelp(true);return;}await prompt.prompt();await prompt.userChoice;setPrompt(null);}
  return <><button className="install-app" onClick={install}>Install app</button>{help&&<div className="modal-backdrop"><section className="end-request-dialog" role="dialog" aria-modal="true" aria-label="Install Friendly Feud"><h2>Install Friendly Feud</h2><p>Use your browser menu and choose Install app or Add to Home Screen</p><p>On iPhone or iPad, open this page in Safari, tap Share, then Add to Home Screen</p>{!window.isSecureContext&&<p>Installation needs your hosted HTTPS address</p>}<button className="button primary" onClick={()=>setHelp(false)}>Done</button></section></div>}</>;
}
if(import.meta.env.PROD&&'serviceWorker' in navigator)window.addEventListener('load',()=>{navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{});});
