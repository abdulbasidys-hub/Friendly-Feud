import {createServer} from 'node:http';
import handler from '../api/index.mjs';
createServer((req,res)=>{const url=new URL(req.url,'http://localhost');req.query={...Object.fromEntries(url.searchParams),path:url.searchParams.get('__route')};const response=handler(req,res);if(url.searchParams.get('__route')==='events')setTimeout(()=>req.emit('close'),50);return response;}).listen(3103,'127.0.0.1',()=>console.log('Vercel fixture ready'));
