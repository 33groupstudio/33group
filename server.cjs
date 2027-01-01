const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const root=__dirname;
const publicFiles=new Set(['index.html','style.css','layout.css','app.js','brand-profiles.js','site-content.js']);
const publicAssets=new Set(['group.png','oren.jpeg','oren.webp','redone.webp','topcity.jpg','mart.jpg','lisboa.webp','comel.webp','manis.webp']);
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
function createServer(){return http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options','SAMEORIGIN');
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'}).end();return;}
  let pathname;
  try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400).end('Bad request');return;}
  if(pathname==='/health'){res.writeHead(200,{'Content-Type':'text/plain'}).end(req.method==='HEAD'?undefined:'ok');return;}
  const file=pathname==='/'?'index.html':pathname.slice(1);
  if(!publicFiles.has(file)&&!(file.startsWith('assets/')&&publicAssets.has(file.slice(7)))){res.writeHead(404).end('Not found');return;}
  try{
    let data=await fs.readFile(path.join(root,file));
    if(file==='index.html'){
      // Local editing tools are intentionally omitted from the public preview.
      data=Buffer.from(data.toString('utf8').replace(/^.*<link[^>]+href="editor\.css"[^>]*>.*\r?\n/gm,'').replace(/^.*<script src="(?:file-save|editor)\.js"><\/script>.*\r?\n/gm,''));
    }
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Length':data.length,'Cache-Control':'no-cache'});
    res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(404).end('Not found');}
});}
if(require.main===module){const port=Number(process.env.PORT||3333);createServer().listen(port,'0.0.0.0',()=>console.log(`33Group listening on port ${port}`));}
module.exports={createServer};
