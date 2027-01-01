const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createServer}=require('./server.cjs');
test('admin setup, authentication, upload, publication, conflicts, and persistence',async()=>{
 const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'33group-cms-'));
 let server,base,cookie='',csrf='';
 async function start(){server=createServer({dataDir,setupToken:'test-setup-token',secureCookies:false});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port;}
 async function request(url,{method='GET',data,headers={},raw}={}){return fetch(base+url,{method,headers:{Origin:base,...(cookie?{Cookie:cookie}:{}),...(csrf?{'X-CSRF-Token':csrf}:{}),...(data?{'Content-Type':'application/json'}:{}),...headers},body:raw|| (data?JSON.stringify(data):undefined)});}
 try{
  await start();
  assert.equal((await request('/admin')).status,200);
  assert.equal((await request('/api/admin/content')).status,401);
  let response=await request('/api/admin/setup',{method:'POST',data:{username:'admin',password:'Test1234'},headers:{'X-Setup-Token':'wrong'}});assert.equal(response.status,403);
  for(const password of ['1234567','1234567890123'])assert.equal((await request('/api/admin/setup',{method:'POST',data:{username:'admin',password},headers:{'X-Setup-Token':'test-setup-token'}})).status,400);
  response=await request('/api/admin/setup',{method:'POST',data:{username:'admin',password:'Test1234'},headers:{'X-Setup-Token':'test-setup-token'}});assert.equal(response.status,200);cookie=response.headers.get('set-cookie').split(';')[0];csrf=(await response.json()).csrf;
  assert.ok(response.headers.get('set-cookie').includes('HttpOnly'));
  assert.equal((await request('/api/admin/session')).status,200);
  assert.equal((await request('/api/admin/setup',{method:'POST',data:{username:'admin',password:'Test1234'},headers:{'X-Setup-Token':'test-setup-token'}})).status,409);
  const data=await (await request('/api/admin/content')).json();
  assert.equal((await request('/api/admin/content',{method:'PUT',data,headers:{'X-CSRF-Token':'wrong'}})).status,403);
  assert.equal((await request('/api/admin/content',{method:'PUT',data,headers:{Origin:'https://evil.example'}})).status,403);
  assert.equal((await request('/api/admin/upload',{method:'POST',headers:{'Content-Type':'image/svg+xml'},raw:Buffer.from('<svg onload="alert(1)"></svg>')})).status,415);
  response=await request('/api/admin/upload',{method:'POST',headers:{'Content-Type':'image/png'},raw:fs.readFileSync(path.join(__dirname,'assets/group.png'))});assert.equal(response.status,201);const photo=(await response.json()).url;
  data.brands.OREN33.photos=[photo];data.brands.OREN33.zh='更新后的品牌介绍 <script>test</script>';data.group.en.heroTitle='Updated group profile';
  response=await request('/api/admin/content',{method:'PUT',data});assert.equal(response.status,200);const saved=await response.json();assert.equal(saved.revision,1);
  assert.equal((await request('/api/admin/content',{method:'PUT',data})).status,409);
  const invalid=structuredClone(saved);invalid.brands.OREN33.zh='';assert.equal((await request('/api/admin/content',{method:'PUT',data:invalid})).status,400);
  invalid.brands.OREN33.zh='text';invalid.brands.OREN33.photos=['/uploads/../../cms.cjs'];assert.equal((await request('/api/admin/content',{method:'PUT',data:invalid})).status,400);
  assert.equal((await request(photo)).status,200);
  const publicContent=await (await request('/api/content')).json();assert.equal(publicContent.brands.OREN33.zh,data.brands.OREN33.zh);
  await new Promise(resolve=>server.close(resolve));await start();
  assert.equal((await (await request('/api/content')).json()).revision,1);
  assert.equal((await request(photo)).status,200);
  assert.equal((await (await request('/api/admin/session')).json()).authenticated,true);
  assert.equal((await request('/api/admin/logout',{method:'POST',data:{}})).status,200);
  assert.equal((await request('/api/admin/content')).status,401);
  cookie='';csrf='';
  assert.equal((await request('/api/admin/login',{method:'POST',data:{username:'admin',password:'wrong'}})).status,401);
  response=await request('/api/admin/login',{method:'POST',data:{username:'admin',password:'Test1234'}});assert.equal(response.status,200);
  const client=fs.readFileSync('remote-content.js','utf8');assert.ok(client.includes('escape(text)'));assert.ok(!fs.existsSync(path.join(__dirname,'uploads')));
 }finally{if(server?.listening)await new Promise(resolve=>server.close(resolve));fs.rmSync(dataDir,{recursive:true,force:true});}
});
