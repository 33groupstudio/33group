const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
test('public company cards, counts, renamed dialog and visibility follow CMS content',async()=>{
 const all=[];
 function element(tag='div'){const el={tag,dataset:{},children:[],textContent:'',className:'',open:false,style:{setProperty(){}},setAttribute(){},append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children},addEventListener(event,handler){this[event]=handler},showModal(){this.open=true},close(){this.open=false},remove(){for(const parent of all)parent.children=parent.children.filter(child=>child!==this)}};all.push(el);return el;}
 const map=new Map(['#brand-grid','.brand-strip','.facts strong','.vision-index','#brand-dialog','#dialog-title','#dialog-image','#language','#social-links','#announcement'].map(key=>[key,element()]));map.get('#language').value='ms';
 const document={body:{classList:{remove(){}}},createElement:element,createTextNode:text=>({textContent:text}),querySelector(selector){if(map.has(selector))return map.get(selector);if(selector==='.note-number')return all.findLast(el=>el.className==='note-number');if(selector==='#brand-visit')return all.findLast(el=>el.id==='brand-visit');if(selector==='#brand-gallery')return all.findLast(el=>el.id==='brand-gallery');return null;}};
 let data={revision:1,group:{ms:{heroDescription:'Intro',readProfile:'Maklumat Jenama'},en:{heroDescription:'Intro',readProfile:'Brand Details'},zh:{heroDescription:'Intro',readProfile:'品牌 <详情>'}},brands:{new_id:{name:'New <Company>',ms:'Malay',en:'English',zh:'华文',visible:true,order:5,logo:'/uploads/logo.png',photos:['/uploads/photo.png']},hidden_id:{name:'Hidden',visible:false,order:1}}};
 const window={addEventListener(name,fn){this[name]=fn}};
 const context=vm.createContext({URL,document,window,location:{protocol:'https:'},AbortSignal,fetch:async()=>({ok:true,json:async()=>data}),copy:{ms:{heroDescription:'Intro'},en:{heroDescription:'Intro'},zh:{heroDescription:'Intro'}},brandProfiles:{},setLanguage(){},renderBrandProfile(){}});
 data.announcement={enabled:true,company:'new_id',ms:'',en:'Open now',zh:'',};data.brands.new_id.isNew=true;data.socialLinks=['https://www.tiktok.com/@a','https://t.me/b','https://example.com/'];vm.runInContext(fs.readFileSync('social.js','utf8'),context);vm.runInContext(fs.readFileSync('remote-content.js','utf8'),context);await new Promise(resolve=>setImmediate(resolve));
 assert.equal(vm.runInContext('copy.ms.readProfile',context),'Maklumat Jenama');assert.equal(vm.runInContext('copy.en.readProfile',context),'Brand Details');assert.equal(vm.runInContext('copy.zh.readProfile',context),'品牌 &lt;详情&gt;');
 let cards=map.get('#brand-grid').children.filter(el=>el.className==='brand-card');assert.equal(cards.length,1);assert.equal(cards[0].dataset.name,'new_id');assert.equal(map.get('.brand-strip').children[0].textContent,'New <Company>');assert.equal(map.get('.facts strong').textContent,'01');
 assert.equal(map.get('#social-links').children.map(el=>el.title).join(),'TikTok,Telegram,Website');
 assert.equal(map.get('#announcement').textContent,'Open now');assert.ok(cards[0].children.some(el=>el.className==='new-badge'));
 const action=cards[0].children.find(el=>el.className==='card-read');assert.equal(action.tag,'button');action.click();assert.equal(map.get('#dialog-title').textContent,'New <Company>');assert.equal(map.get('#dialog-image').src,'/uploads/logo.png');assert.ok(map.get('#brand-dialog').open);
 vm.runInContext("setLanguage('zh')",context);assert.equal(map.get('#dialog-title').textContent,'New <Company>');
 data={...data,revision:2,brands:{new_id:{...data.brands.new_id,website:'https://example.com/'}}};await window.focus();
 const linked=map.get('#brand-grid').children.find(el=>el.className==='brand-card').children.find(el=>el.className==='card-read');assert.equal(linked.tag,'button');linked.click();
 const visit=map.get('#brand-dialog').children.find(el=>el.id==='brand-visit');assert.equal(visit.tag,'a');assert.equal(visit.href,'https://example.com/');assert.equal(visit.target,'_blank');
 data={...data,revision:3,brands:{}};await window.focus();assert.equal(map.get('#brand-dialog').open,false);cards=map.get('#brand-grid').children.filter(el=>el.className==='brand-card');assert.equal(cards.length,0);assert.equal(map.get('.facts strong').textContent,'00');assert.equal(map.get('.brand-strip').children.length,0);
});
