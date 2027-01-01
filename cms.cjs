const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const {promisify}=require('node:util');
const scrypt=promisify(crypto.scrypt);
const defaults=require('./content-defaults.json');
const langs=['ms','en','zh'];
const groupFields=Object.keys(defaults.group.ms);
const brandNames=Object.keys(defaults.brands);
const digest=value=>crypto.createHash('sha256').update(value).digest('hex');
const equal=(a,b)=>crypto.timingSafeEqual(Buffer.from(digest(a)),Buffer.from(digest(b)));
const fail=(status,message)=>Object.assign(new Error(message),{status});
function createCMS({dataDir,setupToken='',secureCookies=true,publicOrigin=''}){
 fs.mkdirSync(path.join(dataDir,'uploads'),{recursive:true});
 const db=new DatabaseSync(path.join(dataDir,'website.sqlite'));
 db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS admin(username TEXT PRIMARY KEY,salt TEXT NOT NULL,password_hash TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,csrf TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS content(id INTEGER PRIMARY KEY CHECK(id=1),revision INTEGER NOT NULL,json TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS history(revision INTEGER PRIMARY KEY,json TEXT NOT NULL,created TEXT NOT NULL);`);
 db.prepare('INSERT OR IGNORE INTO content VALUES(1,0,?)').run(JSON.stringify(defaults));
 const attempts=new Map();
 function adminExists(){return Boolean(db.prepare('SELECT username FROM admin LIMIT 1').get());}
 function content(){return JSON.parse(db.prepare('SELECT json FROM content WHERE id=1').get().json);}
 function session(req){const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('group_session='))?.slice(14);if(!token||!/^[a-f0-9]{64}$/.test(token))return null;return db.prepare('SELECT * FROM sessions WHERE hash=? AND expires>?').get(digest(token),Date.now());}
 function openSession(res){db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());const token=crypto.randomBytes(32).toString('hex'),csrf=crypto.randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),csrf,Date.now()+8*3600000);res.setHeader('Set-Cookie',`group_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800${secureCookies?'; Secure':''}`);return csrf;}
 function origin(req){const expected=publicOrigin||`${secureCookies?'https':'http'}://${req.headers.host}`;if(req.headers.origin!==expected)throw fail(403,'页面来源不符，请从本站后台重新操作。');}
 function authorize(req,write=false){const s=session(req);if(!s)throw fail(401,'登录已过期，请重新登录。');if(write){origin(req);if(!equal(String(req.headers['x-csrf-token']||''),s.csrf))throw fail(403,'请求验证失败，请刷新后台。');}return s;}
 function throttle(req){const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',').pop().trim();const now=Date.now();for(const [key,value]of attempts)if(value.until<now)attempts.delete(key);for(const key of ['global',ip]){const item=attempts.get(key)||{count:0,until:now+15*60000};if(item.count>=(key==='global'?60:10))throw fail(429,'尝试次数过多，请 15 分钟后再试。');item.count++;attempts.set(key,item);}}
 async function read(req,max){const declared=Number(req.headers['content-length']);if(declared>max)throw fail(413,'内容过大。照片请小于 4 MB。');const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>max)throw fail(413,'内容过大。照片请小于 4 MB。');chunks.push(chunk);}return Buffer.concat(chunks);}
 async function json(req){if(!String(req.headers['content-type']).startsWith('application/json'))throw fail(415,'请使用 JSON 资料格式。');try{return JSON.parse((await read(req,512*1024)).toString('utf8'));}catch(e){if(e.status)throw e;throw fail(400,'资料格式错误。');}}
 function valid(data){
  if(!data||data.version!==1||!Number.isSafeInteger(data.revision)||!data.group||!data.brands)throw fail(400,'网站资料格式错误。');
  const out={version:1,revision:data.revision,updatedAt:null,group:{},brands:{}};
  const text=(value,max)=>{if(typeof value!=='string'||!value.trim()||value.length>max)throw fail(400,'请填写所有语言，且不要超过字数限制。');return value.trim();};
  for(const lang of langs){out.group[lang]={};for(const key of groupFields)out.group[lang][key]=text(data.group[lang]?.[key],10000);}
  for(const name of brandNames){const b=data.brands[name];if(!b)throw fail(400,'缺少品牌介绍。');out.brands[name]={};for(const lang of langs)out.brands[name][lang]=text(b[lang],10000);if(!Array.isArray(b.photos)||b.photos.length>12)throw fail(400,'每个品牌最多保留 12 张照片。');out.brands[name].photos=b.photos.map(photo=>{if(typeof photo!=='string'||!/^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(photo)||!fs.existsSync(path.join(dataDir,photo.slice(1))))throw fail(400,'照片不存在，请重新上传。');return photo;});}
  return out;
 }
 function send(res,status,data){const body=JSON.stringify(data);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(body);}
 async function handle(req,res,pathname){
  if(pathname.startsWith('/uploads/')){
   if(!['GET','HEAD'].includes(req.method))throw fail(405,'不支持的请求。');
   if(!/^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(pathname))throw fail(404,'图片不存在。');
   const file=path.join(dataDir,pathname.slice(1));if(!fs.existsSync(file))throw fail(404,'图片不存在。');const ext=path.extname(file);const data=fs.readFileSync(file);res.writeHead(200,{'Content-Type':{'.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'}[ext],'Content-Length':data.length,'Cache-Control':'public, max-age=31536000, immutable'});res.end(req.method==='HEAD'?undefined:data);return true;
  }
  if(!pathname.startsWith('/api/'))return false;
  if(pathname==='/api/content'&&req.method==='GET'){send(res,200,content());return true;}
  if(pathname==='/api/admin/session'&&req.method==='GET'){const s=session(req);send(res,200,{authenticated:Boolean(s),needsSetup:!adminExists(),setupAvailable:Boolean(setupToken),csrf:s?.csrf||null});return true;}
  if((pathname==='/api/admin/setup'||pathname==='/api/admin/login')&&req.method==='POST'){
   origin(req);throttle(req);const input=await json(req);const username=typeof input.username==='string'?input.username.trim():'';const password=typeof input.password==='string'?input.password:'';
   if(pathname.endsWith('setup')){
    if(adminExists())throw fail(409,'管理员已经建立，请直接登录。');
    if(!setupToken||!equal(String(req.headers['x-setup-token']||''),setupToken))throw fail(403,'设置链接无效，请使用管理员首次设置链接。');
    if(!/^[A-Za-z0-9._-]{3,32}$/.test(username)||password.length<12||password.length>128)throw fail(400,'账号需 3–32 个英文字母或数字；密码需 12–128 个字符。');
    const salt=crypto.randomBytes(16).toString('hex');const hash=await scrypt(password,salt,64);if(adminExists())throw fail(409,'管理员已经建立。');db.prepare('INSERT INTO admin VALUES(?,?,?)').run(username,salt,hash.toString('hex'));
   }else{
    if(password.length>128)throw fail(401,'账号或密码不正确。');const user=db.prepare('SELECT * FROM admin WHERE username=?').get(username);const hash=await scrypt(password,user?.salt||'invalid-account',64);if(!user||!crypto.timingSafeEqual(hash,Buffer.from(user.password_hash,'hex')))throw fail(401,'账号或密码不正确。');
   }
   send(res,200,{ok:true,csrf:openSession(res)});return true;
  }
  if(pathname==='/api/admin/logout'&&req.method==='POST'){const s=authorize(req,true);db.prepare('DELETE FROM sessions WHERE hash=?').run(s.hash);res.setHeader('Set-Cookie',`group_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureCookies?'; Secure':''}`);send(res,200,{ok:true});return true;}
  if(pathname==='/api/admin/content'&&req.method==='GET'){authorize(req);send(res,200,content());return true;}
  if(pathname==='/api/admin/content'&&req.method==='PUT'){
   authorize(req,true);const data=valid(await json(req));const old=content();if(data.revision!==old.revision)throw fail(409,'资料已被另一个页面更新。请先导出备份，再重新载入最新资料。');data.revision++;data.updatedAt=new Date().toISOString();
   db.exec('BEGIN IMMEDIATE');try{db.prepare('INSERT OR REPLACE INTO history VALUES(?,?,?)').run(old.revision,JSON.stringify(old),new Date().toISOString());db.prepare('UPDATE content SET revision=?,json=? WHERE id=1').run(data.revision,JSON.stringify(data));db.exec('DELETE FROM history WHERE revision NOT IN (SELECT revision FROM history ORDER BY revision DESC LIMIT 20)');db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}send(res,200,data);return true;
  }
  if(pathname==='/api/admin/upload'&&req.method==='POST'){
   authorize(req,true);const data=await read(req,4*1024*1024);let ext;
   if(data.length>=24&&data.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))&&data.toString('ascii',12,16)==='IHDR'&&data.readUInt32BE(16)>0&&data.readUInt32BE(20)>0&&data.readUInt32BE(16)<=12000&&data.readUInt32BE(20)<=12000)ext='png';
   else if(data.length>=16&&data[0]===255&&data[1]===216&&data[2]===255&&data[data.length-2]===255&&data[data.length-1]===217)ext='jpg';
   else if(data.length>=20&&data.toString('ascii',0,4)==='RIFF'&&data.toString('ascii',8,12)==='WEBP'&&data.readUInt32LE(4)+8===data.length)ext='webp';
   if(!ext)throw fail(415,'只支持有效的 JPG、PNG、WebP 图片；PNG 尺寸不能超过 12000 像素。');
   const dir=path.join(dataDir,'uploads');if(fs.readdirSync(dir).length>=2000)throw fail(507,'图片存储数量已满，请联系管理员整理。');const name=crypto.randomBytes(16).toString('hex')+'.'+ext;fs.writeFileSync(path.join(dir,name),data,{flag:'wx'});send(res,201,{url:'/uploads/'+name});return true;
  }
  throw fail(404,'接口不存在。');
 }
 return {handle,close(){db.close()},defaults};
}
module.exports={createCMS};
