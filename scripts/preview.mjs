import http from 'node:http';
import fs from 'node:fs/promises';
import {createReadStream} from 'node:fs';
import path from 'node:path';
import {createGzip} from 'node:zlib';
const root = path.resolve('out');
const base = process.env.NEXT_PUBLIC_BASE_PATH || '';
const mime = {'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json','.png':'image/png','.woff2':'font/woff2','.txt':'text/plain; charset=utf-8','.xml':'application/xml'};
http.createServer(async (req,res)=>{
 let route = new URL(req.url,'http://localhost').pathname;
 if (base && (route===base || route.startsWith(base+'/'))) route=route.slice(base.length);
 try {
   let p = path.resolve(root,'.'+decodeURIComponent(route || '/'));
   if (p!==root&&!p.startsWith(root+path.sep)) throw Error('Invalid path');
   if ((await fs.stat(p)).isDirectory()) p=path.join(p,'index.html');
   if (!(await fs.stat(p)).isFile()) throw Error('Invalid path');
   res.setHeader('content-type',mime[path.extname(p)]||'application/octet-stream');
   const stream=createReadStream(p);
   if (/\bgzip\b/.test(req.headers['accept-encoding']||'') && /\.(html|css|js|json|txt|xml)$/.test(p)) {
     res.setHeader('content-encoding','gzip');res.setHeader('vary','Accept-Encoding');
     stream.pipe(createGzip()).pipe(res);
   } else stream.pipe(res);
 } catch {res.statusCode=404;res.end('Not found');}
}).listen(Number(process.env.PORT)||4173,'0.0.0.0');
