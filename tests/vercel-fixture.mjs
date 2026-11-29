import {createServer} from 'node:http';
import handler from '../api/index.mjs';
createServer((req,res)=>handler(req,res)).listen(3103,'127.0.0.1',()=>console.log('Vercel fixture ready'));
