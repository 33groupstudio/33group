const test=require('node:test');
const assert=require('node:assert/strict');
const {createServer}=require('./server.cjs');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
test('production preview serves the website, excludes local editing, and limits public files',async()=>{
  const dataDir=fs.mkdtempSync(path.join(os.tmpdir(),'33group-server-'));
  const server=createServer({dataDir});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try{
    const base=`http://127.0.0.1:${server.address().port}`;
    const page=await fetch(base);assert.equal(page.status,200);const html=await page.text();
    assert.ok(html.includes('brand-profiles.js'));assert.ok(!html.includes('src="editor.js"'));assert.ok(!html.includes('src="file-save.js"'));assert.ok(!html.includes('href="editor.css"'));
    for(const url of ['/health','/assets/group.png','/assets/oren.jpeg','/app.js','/site-content.js'])assert.equal((await fetch(base+url)).status,200,url);
    for(const url of ['/editor.js','/file-save.js','/site-content.backup.js','/server.cjs','/package.json','/.env','/assets/../server.cjs'])assert.equal((await fetch(base+url)).status,404,url);
    assert.equal((await fetch(base,{method:'POST'})).status,405);
    const head=await fetch(base,{method:'HEAD'});assert.equal(head.status,200);assert.equal(await head.text(),'');
  }finally{await new Promise(resolve=>server.close(resolve));fs.rmSync(dataDir,{recursive:true,force:true});}
});
