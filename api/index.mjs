let application;
export default async function handler(req,res){
  const url=new URL(req.url,'http://localhost'),route=req.query?.__route||url.searchParams.get('__route');
  if(route!==null&&route!==undefined){url.searchParams.delete('__route');req.url='/api/'+(Array.isArray(route)?route.join('/'):route)+(url.searchParams.size?'?'+url.searchParams:'');}
  // Vercel pre-populates req.query with rewrite parameters. Express must parse
  // the canonical URL instead, so route names cannot overwrite data paths.
  if(Object.hasOwn(req,'query'))delete req.query;
  try{
    application ||= import('../server/index.mjs').then(module=>module.default);
    const app=await application;
    await new Promise(resolve=>{res.once('finish',resolve);res.once('close',resolve);req.backgroundTasks=[];app(req,res);});
    for(let index=0;index<(req.backgroundTasks?.length||0);index++)await Promise.allSettled([req.backgroundTasks[index]]);
  }catch(error){
    console.error('Friendly Feud API initialization failed',error.code||error.name);
    if(!res.headersSent){res.statusCode=503;res.setHeader('Content-Type','application/json');res.setHeader('Cache-Control','no-store');res.end(JSON.stringify({error:'The app server is not configured yet. Add the Firebase service account and player access settings in Vercel, then redeploy.',code:'server/not-configured'}));}
    else res.end();
  }
}
