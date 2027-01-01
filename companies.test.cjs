const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {createServer}=require('./server.cjs');
const {normalizeContent}=require('./cms.cjs');
test('legacy content gains metadata without losing translations and photos',()=>{
 const old=structuredClone(require('./content-defaults.json'));for(const lang of ['ms','en','zh'])delete old.group[lang].readProfile;old.brands.OREN33.ms='Owner edited text';old.brands.OREN33.photos=['/uploads/example.jpg'];const migrated=normalizeContent(old);assert.equal(migrated.group.zh.readProfile,'了解品牌');
 assert.equal(migrated.schemaVersion,2);assert.equal(migrated.brands.OREN33.ms,'Owner edited text');assert.equal(migrated.brands.OREN33.logo,'/uploads/example.jpg');assert.equal(migrated.brands.OREN33.visible,true);assert.equal(Object.keys(migrated.brands).length,7);assert.equal(old.schemaVersion,undefined);
});
test('companies can be added, hidden, renamed, sorted and persisted with separate logos and photos',async()=>{
 const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'33group-companies-'));let server,base,cookie='',csrf='';
 async function start(){server=createServer({dataDir,setupToken:'test-owner-token',secureCookies:false});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));base='http://127.0.0.1:'+server.address().port;}
 async function request(url,{method='GET',data,raw,headers={}}={}){return fetch(base+url,{method,headers:{Origin:base,...(cookie?{Cookie:cookie}:{}),...(csrf?{'X-CSRF-Token':csrf}:{}),...(data?{'Content-Type':'application/json'}:{}),...headers},body:raw||(data?JSON.stringify(data):undefined)});}
 async function get(){return (await request('/api/admin/content')).json();}
 async function put(data){const response=await request('/api/admin/content',{method:'PUT',data});assert.equal(response.status,200,await response.clone().text());return response.json();}
 try{
  await start();let response=await request('/api/admin/setup',{method:'POST',headers:{'X-Setup-Token':'test-owner-token'},data:{username:'owner',password:'Testing123'}});cookie=response.headers.get('set-cookie').split(';')[0];csrf=(await response.json()).csrf;
  let data=await get();assert.equal(data.schemaVersion,2);assert.equal(data.brands.OREN33.name,'OREN33');
  assert.equal(data.group.zh.readProfile,'了解品牌');
  Object.assign(data.group.ms,{readProfile:'Maklumat Jenama'});data.group.en.readProfile='Brand Details';data.group.en.footerText='All Rights Reserved.';data.group.zh.readProfile='品牌详情';data=await put(data);assert.equal((await (await request('/api/content')).json()).group.zh.readProfile,'品牌详情');
  const emptyLabel=structuredClone(data);emptyLabel.group.zh.readProfile='';assert.equal((await request('/api/admin/content',{method:'PUT',data:emptyLabel})).status,400);
  const longLabel=structuredClone(data);longLabel.group.en.readProfile='a'.repeat(81);assert.equal((await request('/api/admin/content',{method:'PUT',data:longLabel})).status,400);
  const legacyLabels=structuredClone(data);for(const lang of ['ms','en','zh'])delete legacyLabels.group[lang].readProfile;data=await put(legacyLabels);assert.equal(data.group.en.readProfile,'Brand Details');
  const oldClient=structuredClone(data);delete oldClient.schemaVersion;assert.equal((await request('/api/admin/content',{method:'PUT',data:oldClient})).status,400);
  data.brands.company_new={name:'New Company',logo:'',photos:[],ms:'',en:'',zh:'',order:5,visible:false};data=await put(data);
  let publicData=await (await request('/api/content')).json();assert.equal(Object.keys(publicData.brands).length,7);assert.ok(!publicData.brands.company_new);assert.equal((await get()).brands.company_new.visible,false);
  const incomplete=structuredClone(data);incomplete.brands.company_new.visible=true;assert.equal((await request('/api/admin/content',{method:'PUT',data:incomplete})).status,400);
  response=await request('/api/admin/upload',{method:'POST',raw:fs.readFileSync(path.join(__dirname,'assets/group.png')),headers:{'Content-Type':'image/png'}});assert.equal(response.status,201);const photo=(await response.json()).url;
  Object.assign(data.brands.company_new,{name:'新公司 & New',logo:photo,photos:[photo],ms:'Pengenalan syarikat',en:'Company introduction',zh:'新公司介绍',visible:true});data.brands.OREN33.visible=false;data=await put(data);
  publicData=await (await request('/api/content')).json();assert.equal(Object.keys(publicData.brands)[0],'company_new');assert.equal(publicData.brands.company_new.logo,photo);assert.equal(publicData.brands.company_new.photos[0],photo);assert.ok(!publicData.brands.OREN33);
  for(const bad of ['javascript:alert(1)','www.example.com','https://','https://a b.com']){const wrong=structuredClone(data);wrong.brands.company_new.website=bad;assert.equal((await request('/api/admin/content',{method:'PUT',data:wrong})).status,400,bad);}
  data.brands.company_new.website='https://example.com/shop';data=await put(data);assert.equal((await (await request('/api/content')).json()).brands.company_new.website,'https://example.com/shop');
  const oldPage=structuredClone(data);delete oldPage.brands.company_new.website;data=await put(oldPage);assert.equal(data.brands.company_new.website,'https://example.com/shop');
  const duplicate=structuredClone(data);duplicate.brands.company_new.name='REDONE55';assert.equal((await request('/api/admin/content',{method:'PUT',data:duplicate})).status,400);
  const missing=structuredClone(data);delete missing.brands.REDONE55;assert.equal((await request('/api/admin/content',{method:'PUT',data:missing})).status,409);
  const external=structuredClone(data);external.brands.company_new.logo='https://other.example/logo.png';assert.equal((await request('/api/admin/content',{method:'PUT',data:external})).status,400);
  data.brands.company_new.order=999;data.brands.OREN33.visible=true;data=await put(data);publicData=await (await request('/api/content')).json();assert.equal(Object.keys(publicData.brands).at(-1),'company_new');assert.equal(Object.keys(publicData.brands).length,8);
  await new Promise(resolve=>server.close(resolve));await start();const reloaded=await get();assert.equal(reloaded.group.ms.readProfile,'Maklumat Jenama');assert.equal(reloaded.group.en.footerText,'All Rights Reserved.');assert.equal(reloaded.group.en.readProfile,'Brand Details');assert.equal(reloaded.group.zh.readProfile,'品牌详情');assert.equal(reloaded.brands.company_new.name,'新公司 & New');assert.equal(reloaded.brands.company_new.logo,photo);assert.equal(reloaded.brands.OREN33.visible,true);
  const beforeDelete=structuredClone(data);const deletion=structuredClone(data);delete deletion.brands.company_new;deletion.deletionConfirmations={company_new:'Wrong name'};assert.equal((await request('/api/admin/content',{method:'PUT',data:deletion})).status,409);
  deletion.deletionConfirmations.company_new='新公司 & New';data=await put(deletion);assert.ok(!(await get()).brands.company_new);assert.ok(!(await (await request('/api/content')).json()).brands.company_new);
  assert.equal((await request('/api/admin/trash',{headers:{Cookie:''}})).status,401);
  let trash=await (await request('/api/admin/trash')).json();assert.equal(trash.companies.length,1);assert.equal(trash.companies[0].id,'company_new');assert.equal(trash.companies[0].name,'新公司 & New');
  assert.equal((await request('/api/admin/companies/restore',{method:'POST',data:{id:'company_new',revision:beforeDelete.revision}})).status,409);
  assert.equal((await request('/api/admin/companies/restore',{method:'POST',data:{id:'company_new',revision:data.revision},headers:{'X-CSRF-Token':'wrong'}})).status,403);
  await new Promise(resolve=>server.close(resolve));await start();assert.equal((await (await request('/api/admin/trash')).json()).companies.length,1);
  response=await request('/api/admin/companies/restore',{method:'POST',data:{id:'company_new',revision:data.revision}});assert.equal(response.status,200);data=await response.json();assert.equal(data.brands.company_new.visible,false);assert.equal(data.brands.company_new.logo,photo);assert.equal(data.brands.company_new.zh,'新公司介绍');assert.equal(data.brands.company_new.order,999);assert.equal((await (await request('/api/admin/trash')).json()).companies.length,0);assert.ok(!(await (await request('/api/content')).json()).brands.company_new);
  assert.equal((await request('/api/admin/companies/restore',{method:'POST',data:{id:'company_new',revision:data.revision}})).status,404);
  data.brands.company_new.visible=true;data=await put(data);assert.equal(Object.keys((await (await request('/api/content')).json()).brands).length,8);
  for(const company of Object.values(data.brands))company.visible=false;await put(data);publicData=await (await request('/api/content')).json();assert.equal(Object.keys(publicData.brands).length,0);assert.equal(Object.keys((await get()).brands).length,8);
 }finally{if(server?.listening)await new Promise(resolve=>server.close(resolve));fs.rmSync(dataDir,{recursive:true,force:true});}
});
