import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
const port=Number(process.env.PORT ?? 3000);
const assets=new Map([['index.html','text/html'],['style.css','text/css'],['app.js','text/javascript'],
  ['engine.js','text/javascript'],['discovery.js','text/javascript'],['manifest.webmanifest','application/manifest+json'],['icon.svg','image/svg+xml'],['data/rules.json','application/json'],['data/feed.json','application/json']]);
createServer(async (request,response)=>{
  const path=request.url.split('?')[0].replace(/^\/(?:indian-compliance\/)?/,'') || 'index.html';
  if(!['GET','HEAD'].includes(request.method)||!assets.has(path)){
    response.writeHead(404).end('Not found');
    return;
  }
  try{
    const file=await readFile(new URL('../site/'+path,import.meta.url));
    response.writeHead(200,{'Content-Type':assets.get(path)+'; charset=utf-8'});
    response.end(request.method==='HEAD'?undefined:file);
  }catch{response.writeHead(500).end('Could not load file');}
}).listen(port,'127.0.0.1',()=>console.log('Listening at http://127.0.0.1:'+port+'/indian-compliance/'));
