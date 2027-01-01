const http=require('node:http');
const fs=require('node:fs/promises');
const path=require('node:path');
const {createCMS}=require('./cms.cjs');
const root=__dirname;
const publicFiles=new Set(['index.html','style.css','layout.css','app.js','social.js','brand-profiles.js','site-content.js','remote-content.js','admin.html','admin.css','admin.js']);
const publicAssets=new Set(['group.png','oren.jpeg','oren.webp','redone.webp','topcity.jpg','mart.jpg','lisboa.webp','comel.webp','manis.webp']);
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'};
function createServer(options={}){
 const cms=createCMS({dataDir:options.dataDir||process.env.DATA_DIR||path.join(root,'data'),setupToken:options.setupToken??process.env.ADMIN_SETUP_TOKEN??'',secureCookies:options.secureCookies??process.env.NODE_ENV==='production',publicOrigin:options.publicOrigin||process.env.PUBLIC_ORIGIN||''});
 const server=http.createServer(async(req,res)=>{
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options','SAMEORIGIN');
  let pathname;
  try{pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);}catch{res.writeHead(400).end('Bad request');return;}
  try{if(await cms.handle(req,res,pathname))return;}catch(error){if(!res.headersSent){res.writeHead(error.status||500,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify({error:error.status?error.message:'服务器暂时无法处理请求，请稍后重试。'}));}return;}
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405,{'Allow':'GET, HEAD'}).end();return;}
  if(pathname==='/health'){res.writeHead(200,{'Content-Type':'text/plain'}).end(req.method==='HEAD'?undefined:'ok');return;}
  const file=pathname==='/'?'index.html':pathname==='/admin'||pathname==='/admin/'?'admin.html':pathname.slice(1);
  if(!publicFiles.has(file)&&!(file.startsWith('assets/')&&publicAssets.has(file.slice(7)))){res.writeHead(404).end('Not found');return;}
  try{
    let data=await fs.readFile(path.join(root,file));
    if(file==='index.html'){
      // Local editing tools are intentionally omitted from the public preview.
      data=Buffer.from(data.toString('utf8').replace('<body>','<body class="cms-loading">').replace(/^.*<link[^>]+href="editor\.css"[^>]*>.*\r?\n/gm,'').replace(/^.*<script src="(?:file-save|editor)\.js"><\/script>.*\r?\n/gm,''));
    }
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'self'; form-action 'self'");
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Length':data.length,'Cache-Control':'no-cache'});
    res.end(req.method==='HEAD'?undefined:data);
  }catch{res.writeHead(404).end('Not found');}
 });server.on('close',()=>cms.close());return server;
}
if(require.main===module){const port=Number(process.env.PORT||3333);createServer().listen(port,'0.0.0.0',()=>console.log(`33Group listening on port ${port}`));}
module.exports={createServer};
