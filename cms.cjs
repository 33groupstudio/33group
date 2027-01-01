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
const originalLogos={OREN33:'oren.jpeg',REDONE55:'redone.webp',TOPCITY26:'topcity.jpg',MART333:'mart.jpg',LISBOA33:'lisboa.webp',COMEL33:'comel.webp',MANIS33:'manis.webp'};
const staticLogos=new Set(Object.values(originalLogos).map(file=>'/assets/'+file));
function normalizeContent(data){
 const migrated=JSON.parse(JSON.stringify(data));migrated.schemaVersion=2;migrated.socialLinks??=[];migrated.announcement??={enabled:false,company:'',ms:'',en:'',zh:''};
 for(const lang of langs){migrated.group[lang].readProfile??=defaults.group[lang].readProfile;migrated.group[lang].footerText??=defaults.group[lang].footerText;migrated.group[lang].brandsTitle??=defaults.group[lang].brandsTitle;}
 Object.entries(migrated.brands).forEach(([id,b],index)=>{b.name??=id;b.logo??=b.photos?.[0]|| (originalLogos[id]?'/assets/'+originalLogos[id]:'');b.order??=(index+1)*10;b.visible??=true;b.photos??=[];b.website??='';b.isNew??=false;});
 return migrated;
}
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
 CREATE TABLE IF NOT EXISTS history(revision INTEGER PRIMARY KEY,json TEXT NOT NULL,created TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS company_trash(id TEXT PRIMARY KEY,json TEXT NOT NULL,deleted_at TEXT NOT NULL);`);
 db.prepare('INSERT OR IGNORE INTO content VALUES(1,0,?)').run(JSON.stringify(defaults));
 const attempts=new Map();
 function adminExists(){return Boolean(db.prepare('SELECT username FROM admin LIMIT 1').get());}
 function content(){return normalizeContent(JSON.parse(db.prepare('SELECT json FROM content WHERE id=1').get().json));}
 function session(req){const token=(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith('group_session='))?.slice(14);if(!token||!/^[a-f0-9]{64}$/.test(token))return null;return db.prepare('SELECT * FROM sessions WHERE hash=? AND expires>?').get(digest(token),Date.now());}
 function openSession(res){db.prepare('DELETE FROM sessions WHERE expires<=?').run(Date.now());const token=crypto.randomBytes(32).toString('hex'),csrf=crypto.randomBytes(32).toString('hex');db.prepare('INSERT INTO sessions VALUES(?,?,?)').run(digest(token),csrf,Date.now()+8*3600000);res.setHeader('Set-Cookie',`group_session=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800${secureCookies?'; Secure':''}`);return csrf;}
 function origin(req){const expected=publicOrigin||`${secureCookies?'https':'http'}://${req.headers.host}`;if(req.headers.origin!==expected)throw fail(403,'页面来源不符，请从本站后台重新操作。');}
 function authorize(req,write=false){const s=session(req);if(!s)throw fail(401,'登录已过期，请重新登录。');if(write){origin(req);if(!equal(String(req.headers['x-csrf-token']||''),s.csrf))throw fail(403,'请求验证失败，请刷新后台。');}return s;}
 function throttle(req){const ip=String(req.headers['x-forwarded-for']||req.socket.remoteAddress||'').split(',').pop().trim();const now=Date.now();for(const [key,value]of attempts)if(value.until<now)attempts.delete(key);for(const key of ['global',ip]){const item=attempts.get(key)||{count:0,until:now+15*60000};if(item.count>=(key==='global'?60:10))throw fail(429,'尝试次数过多，请 15 分钟后再试。');item.count++;attempts.set(key,item);}}
 async function read(req,max){const declared=Number(req.headers['content-length']);if(declared>max)throw fail(413,'内容过大。照片请小于 4 MB。');const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>max)throw fail(413,'内容过大。照片请小于 4 MB。');chunks.push(chunk);}return Buffer.concat(chunks);}
 async function json(req){if(!String(req.headers['content-type']).startsWith('application/json'))throw fail(415,'请使用 JSON 资料格式。');try{return JSON.parse((await read(req,4*1024*1024)).toString('utf8'));}catch(e){if(e.status)throw e;throw fail(400,'资料格式错误。');}}
 function link(value,name){
  const message=name+' 的公司网站需以 http:// 或 https:// 开头，且不超过 500 个字符。';
  if(typeof value!=='string'||value.length>500)throw fail(400,message);
  const address=value.trim();if(!address)return '';
  if(!/^https?:\/\//i.test(address)||/\s/.test(address))throw fail(400,message);
  try{new URL(address);}catch{throw fail(400,message);}
  return address;
 }
 function valid(data){
  if(!data||data.version!==1||data.schemaVersion!==2||!Number.isSafeInteger(data.revision)||!data.group||!data.brands||Array.isArray(data.brands))throw fail(400,'后台资料格式已更新，请先导出未保存内容，再刷新后台。');
  const ids=Object.keys(data.brands);if(ids.length>100)throw fail(400,'最多可管理 100 间公司。');
  for(const [id,company]of Object.entries(content().brands))if(!Object.hasOwn(data.brands,id)&&data.deletionConfirmations?.[id]!==company.name)throw fail(409,'删除公司需要单独确认，请使用「删除公司」按钮。');
  const out={version:1,schemaVersion:2,revision:data.revision,updatedAt:null,group:{},brands:{}};
  const text=(value,max)=>{if(typeof value!=='string'||!value.trim()||value.length>max)throw fail(400,'请填写所有语言，且不要超过字数限制。');return value.trim();};
  const savedGroup=content().group;
  for(const lang of langs){out.group[lang]={};for(const key of groupFields){const value=data.group[lang]?.[key]??(key==='readProfile'||key==='footerText'||key==='brandsTitle'?savedGroup[lang][key]:undefined);try{out.group[lang][key]=text(value,key==='readProfile'?80:10000);}catch{if(key==='readProfile')throw fail(400,'品牌按钮文字不可留空，每种语言最多 80 个字符。');throw fail(400,'请填写完整的三语集团资料。');}}}
  const links=data.socialLinks??content().socialLinks;if(!Array.isArray(links)||links.length>8)throw fail(400,'社交链接最多 8 个。');
  out.socialLinks=links.map(value=>{try{return link(value,'');}catch{throw fail(400,'社交链接需以 http:// 或 https:// 开头，且不能有空格。');}}).filter(Boolean);
  const names=new Set();
  function image(value,allowStatic=false){if(allowStatic&&staticLogos.has(value))return value;if(typeof value!=='string'||!/^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(value)||!fs.existsSync(path.join(dataDir,value.slice(1))))throw fail(400,'图片不存在，请重新上传。');return value;}
  for(const id of ids){
   if(!/^[A-Za-z0-9_-]{1,80}$/.test(id)||['__proto__','constructor','prototype','group'].includes(id))throw fail(400,'公司标识无效。');
   const b=data.brands[id];if(!b||typeof b.visible!=='boolean'||!Number.isInteger(b.order)||b.order<0||b.order>10000)throw fail(400,'请检查公司显示状态及排序，或刷新后台。');
   const name=text(b.name,80);if(names.has(name.toLocaleLowerCase()))throw fail(400,'公司名称不能重复。');names.add(name.toLocaleLowerCase());
   const entry={name,visible:b.visible,order:b.order,logo:b.logo?image(b.logo,true):'',photos:[],website:link(b.website??content().brands[id]?.website??'',name),isNew:Boolean(b.isNew??content().brands[id]?.isNew)};
   if(entry.visible&&!entry.logo)throw fail(400,name+' 尚未上传 Logo；请先上传或暂时隐藏。');
   for(const lang of langs){if(!entry.visible&&b[lang]==='')entry[lang]='';else{try{entry[lang]=text(b[lang],10000);}catch{throw fail(400,name+' 的三种语言介绍需填写完整；未准备好可先隐藏。');}}}
   if(!Array.isArray(b.photos)||b.photos.length>12)throw fail(400,'每间公司最多保留 12 张照片。');entry.photos=b.photos.map(photo=>image(photo));out.brands[id]=entry;
  }
  const notice=data.announcement??content().announcement;const note=value=>{if(typeof value!=='string'||value.length>200)throw fail(400,'公告文字每种语言最多 200 个字符。');return value.trim();};
  out.announcement={enabled:Boolean(notice?.enabled),company:Object.hasOwn(out.brands,notice?.company)?notice.company:'',ms:note(notice?.ms??''),en:note(notice?.en??''),zh:note(notice?.zh??'')};
  if(out.announcement.enabled&&!langs.some(lang=>out.announcement[lang]))throw fail(400,'开启公告条前，请先填写公告文字。');
  return out;
 }
 function storeContent(data,old,{removed=[],restoreId=null}={}){
  data.revision=old.revision+1;data.updatedAt=new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');try{
   db.prepare('INSERT OR REPLACE INTO history VALUES(?,?,?)').run(old.revision,JSON.stringify(old),data.updatedAt);
   for(const id of removed)db.prepare('INSERT OR REPLACE INTO company_trash VALUES(?,?,?)').run(id,JSON.stringify(old.brands[id]),data.updatedAt);
   if(restoreId)db.prepare('DELETE FROM company_trash WHERE id=?').run(restoreId);
   db.prepare('UPDATE content SET revision=?,json=? WHERE id=1').run(data.revision,JSON.stringify(data));
   db.exec('DELETE FROM history WHERE revision NOT IN (SELECT revision FROM history ORDER BY revision DESC LIMIT 20)');db.exec('COMMIT');
  }catch(e){db.exec('ROLLBACK');throw e;}return data;
 }
 function send(res,status,data){const body=JSON.stringify(data);res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(body);}
 async function handle(req,res,pathname){
  if(pathname.startsWith('/uploads/')){
   if(!['GET','HEAD'].includes(req.method))throw fail(405,'不支持的请求。');
   if(!/^\/uploads\/[a-f0-9]{32}\.(jpg|png|webp)$/.test(pathname))throw fail(404,'图片不存在。');
   const file=path.join(dataDir,pathname.slice(1));if(!fs.existsSync(file))throw fail(404,'图片不存在。');const ext=path.extname(file);const data=fs.readFileSync(file);res.writeHead(200,{'Content-Type':{'.jpg':'image/jpeg','.png':'image/png','.webp':'image/webp'}[ext],'Content-Length':data.length,'Cache-Control':'public, max-age=31536000, immutable'});res.end(req.method==='HEAD'?undefined:data);return true;
  }
  if(!pathname.startsWith('/api/'))return false;
  if(pathname==='/api/content'&&req.method==='GET'){const data=content();data.brands=Object.fromEntries(Object.entries(data.brands).filter(([,b])=>b.visible).sort(([a,x],[b,y])=>x.order-y.order||a.localeCompare(b)));send(res,200,data);return true;}
  if(pathname==='/api/admin/session'&&req.method==='GET'){const s=session(req);send(res,200,{authenticated:Boolean(s),needsSetup:!adminExists(),setupAvailable:Boolean(setupToken),csrf:s?.csrf||null});return true;}
  if((pathname==='/api/admin/setup'||pathname==='/api/admin/login')&&req.method==='POST'){
   origin(req);throttle(req);const input=await json(req);const username=typeof input.username==='string'?input.username.trim():'';const password=typeof input.password==='string'?input.password:'';
   if(pathname.endsWith('setup')){
    if(adminExists())throw fail(409,'管理员已经建立，请直接登录。');
    if(!setupToken||!equal(String(req.headers['x-setup-token']||''),setupToken))throw fail(403,'设置链接无效，请使用管理员首次设置链接。');
    if(!/^[A-Za-z0-9._-]{3,32}$/.test(username)||password.length<8||password.length>12)throw fail(400,'账号需 3–32 个英文字母或数字；密码需 8–12 个字符。');
    const salt=crypto.randomBytes(16).toString('hex');const hash=await scrypt(password,salt,64);if(adminExists())throw fail(409,'管理员已经建立。');db.prepare('INSERT INTO admin VALUES(?,?,?)').run(username,salt,hash.toString('hex'));
   }else{
    if(password.length>128)throw fail(401,'账号或密码不正确。');const user=db.prepare('SELECT * FROM admin WHERE username=?').get(username);const hash=await scrypt(password,user?.salt||'invalid-account',64);if(!user||!crypto.timingSafeEqual(hash,Buffer.from(user.password_hash,'hex')))throw fail(401,'账号或密码不正确。');
   }
   send(res,200,{ok:true,csrf:openSession(res)});return true;
  }
  if(pathname==='/api/admin/logout'&&req.method==='POST'){const s=authorize(req,true);db.prepare('DELETE FROM sessions WHERE hash=?').run(s.hash);res.setHeader('Set-Cookie',`group_session=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureCookies?'; Secure':''}`);send(res,200,{ok:true});return true;}
  if(pathname==='/api/admin/content'&&req.method==='GET'){authorize(req);send(res,200,content());return true;}
  if(pathname==='/api/admin/trash'&&req.method==='GET'){authorize(req);const companies=db.prepare('SELECT id,json,deleted_at FROM company_trash ORDER BY deleted_at DESC,id').all().map(row=>({id:row.id,name:JSON.parse(row.json).name,deletedAt:row.deleted_at}));send(res,200,{companies});return true;}
  if(pathname==='/api/admin/companies/restore'&&req.method==='POST'){
   authorize(req,true);const input=await json(req);const old=content();if(input.revision!==old.revision)throw fail(409,'资料已更新，请重新载入后台后再恢复。');
   if(typeof input.id!=='string')throw fail(400,'公司标识无效。');const record=db.prepare('SELECT json FROM company_trash WHERE id=?').get(input.id);if(!record)throw fail(404,'回收站内没有这间公司。');
   if(Object.hasOwn(old.brands,input.id))throw fail(409,'这间公司已经存在。');const company=JSON.parse(record.json);if(Object.values(old.brands).some(b=>b.name.toLocaleLowerCase()===company.name.toLocaleLowerCase()))throw fail(409,'同名公司已存在，请先修改现有公司的名称再恢复。');
   const draft=JSON.parse(JSON.stringify(old));draft.brands[input.id]={...company,visible:false};const data=valid(draft);storeContent(data,old,{restoreId:input.id});send(res,200,data);return true;
  }
  if(pathname==='/api/admin/content'&&req.method==='PUT'){
   authorize(req,true);const data=valid(await json(req));const old=content();if(data.revision!==old.revision)throw fail(409,'资料已被另一个页面更新。请先导出备份，再重新载入最新资料。');const removed=Object.keys(old.brands).filter(id=>!Object.hasOwn(data.brands,id));storeContent(data,old,{removed});send(res,200,data);return true;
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
module.exports={createCMS,normalizeContent};
