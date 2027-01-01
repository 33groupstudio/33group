(() => {
 if(location.protocol==='file:')return;
 let latest=null;
 const initialHero=Object.fromEntries(['ms','en','zh'].map(lang=>[lang,copy[lang].heroDescription]));
 const escape=value=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;').replace(/\n/g,'<br>');
 const originalLanguage=setLanguage,originalProfile=renderBrandProfile;
 copy.ms.emptyCompanies='Maklumat jenama akan dikemas kini.';copy.en.emptyCompanies='Brand information will be updated here.';copy.zh.emptyCompanies='公司资料将陆续更新。';
 copy.ms.visitWebsite='JOIN NOW';copy.en.visitWebsite='JOIN NOW';copy.zh.visitWebsite='JOIN NOW';
 function records(){return Object.entries(latest?.brands||{}).filter(([,b])=>b.visible!==false).sort(([a,x],[b,y])=>x.order-y.order||a.localeCompare(b));}
 function countLabels(){if(!latest)return;const count=records().length;for(const lang of ['ms','en','zh']){
  copy[lang].seven={ms:`${count} JENAMA · 1 KUMPULAN`,en:`${count} BRANDS · 1 GROUP`,zh:`${count} 个品牌 · 一个集团`}[lang];
  copy[lang].collection={ms:`${count} identiti.<br>Satu keluarga 33Group.`,en:`${count} identities.<br>One 33Group family.`,zh:`${count} 个品牌，<br>一个 33Group 大家庭。`}[lang];
 }}
 setLanguage=function(lang){countLabels();originalLanguage(lang);if(!latest)return;renderAnnouncement();const count=records().length;const fact=document.querySelector('.facts strong');if(fact)fact.textContent=String(count).padStart(2,'0');const numeral=document.querySelector('.note-number');if(numeral)numeral.textContent=String(count).padStart(2,'0')+' ↗';const label=document.querySelector('.vision-index');if(label)label.textContent='33 / '+String(count).padStart(2,'0');};
 renderBrandProfile=function(id){
  if(!latest){originalProfile(id);return;}
  const dialog=document.querySelector('#brand-dialog');if(!latest.brands[id])id=dialog.dataset.companyId;
  const company=latest.brands[id];if(!company)return;
  originalProfile(id);document.querySelector('#dialog-title').textContent=company.name;document.querySelector('#dialog-image').src=company.logo;document.querySelector('#dialog-image').alt=company.name;
  document.querySelector('#brand-visit')?.remove();
  if(company.website){const visit=document.createElement('a');visit.id='brand-visit';visit.className='brand-visit';visit.href=company.website;visit.target='_blank';visit.rel='noopener noreferrer';visit.dataset.t='visitWebsite';visit.textContent=copy[document.querySelector('#language').value].visitWebsite;dialog.append(visit);}
  document.querySelector('#brand-gallery')?.remove();const photos=company.photos.filter(url=>url!==company.logo);
  if(photos.length){const gallery=document.createElement('div');gallery.id='brand-gallery';gallery.className='brand-gallery';for(const url of photos){const image=document.createElement('img');image.src=url;image.alt=company.name;image.loading='lazy';gallery.append(image);}dialog.append(gallery);}
 };
 function rebuild(){
  const grid=document.querySelector('#brand-grid');grid.replaceChildren();const strip=document.querySelector('.brand-strip');strip.replaceChildren();
  records().forEach(([id,company],index)=>{
   const stripName=document.createElement('span');stripName.textContent=company.name;strip.append(stripName);
   const card=document.createElement('article');card.className='brand-card';card.dataset.name=id;
   const picture=document.createElement('div');picture.className='brand-image';picture.style.setProperty('--brand-bg','#29271f');const image=document.createElement('img');image.src=company.logo;image.alt=company.name;image.loading='lazy';picture.append(image);
   const info=document.createElement('div');info.className='brand-info';const headingGroup=document.createElement('div');const small=document.createElement('small');const profile=document.createElement('span');profile.dataset.t='brandProfile';small.append(profile,document.createTextNode(' / '+String(index+1).padStart(2,'0')));const heading=document.createElement('h3');heading.textContent=company.name;headingGroup.append(small,heading);const arrow=document.createElement('span');arrow.className='arrow';arrow.setAttribute('aria-hidden','true');arrow.textContent='↗';info.append(headingGroup,arrow);
   const excerpt=document.createElement('p');excerpt.className='brand-excerpt';excerpt.dataset.brand=id;const read=document.createElement('button');read.type='button';read.setAttribute('aria-haspopup','dialog');read.setAttribute('aria-controls','brand-dialog');read.className='card-read';read.dataset.t='readProfile';card.append(picture,info,excerpt,read);if(company.isNew){const badge=document.createElement('span');badge.className='new-badge';badge.textContent='NEW';card.append(badge);}
   read.addEventListener('click',()=>{const dialog=document.querySelector('#brand-dialog');dialog.dataset.companyId=id;renderBrandProfile(id);dialog.showModal();});grid.append(card);
  });
  if(!records().length){const empty=document.createElement('p');empty.dataset.t='emptyCompanies';grid.append(empty);}
  const note=document.createElement('div');note.className='collection-note';const number=document.createElement('span');number.className='note-number';const text=document.createElement('p');text.dataset.t='collection';note.append(number,text);grid.append(note);
 }
 function renderSocial(){const box=document.querySelector('#social-links');if(!box)return;box.replaceChildren();for(const address of latest.socialLinks||[]){const platform=socialPlatforms(address);if(!platform)continue;const item=document.createElement('a');item.href=address;item.target='_blank';item.rel='noopener noreferrer';item.title=platform.name;item.setAttribute('aria-label',platform.name);item.innerHTML=platform.icon;box.append(item);}}
 function renderAnnouncement(){const bar=document.querySelector('#announcement');if(!bar)return;const notice=latest?.announcement;const lang=document.querySelector('#language').value;const text=notice?.enabled?(notice[lang]||notice.ms||notice.en||notice.zh):'';bar.hidden=!text;bar.textContent=text||'';bar.onclick=()=>{const card=records().some(([id])=>id===notice.company)&&document.querySelector('.brand-card[data-name="'+notice.company+'"] .card-read');if(card)card.click();else document.querySelector('#brands').scrollIntoView();};}
 async function refresh(){try{
  const response=await fetch('/api/content',{cache:'no-store',signal:AbortSignal.timeout(15000)});if(!response.ok)throw Error('Content unavailable');const data=await response.json();if(latest&&latest.revision===data.revision)return;latest=data;
  for(const lang of ['ms','en','zh']){for(const [key,text]of Object.entries(data.group[lang])){let value=text.replaceAll('{companyCount}',String(records().length));if(key==='heroDescription'&&text===initialHero[lang])value={ms:'Kenali identiti kumpulan kami dan keluarga jenama 33Group.',en:'Meet our group identity and the 33Group family of brands.',zh:'认识 33Group 集团与我们的品牌大家庭。'}[lang];copy[lang][key]=escape(value);}}
  for(const [id,company]of records())brandProfiles[id]={ms:company.ms,en:company.en,zh:company.zh};
  const dialog=document.querySelector('#brand-dialog');if(dialog.open&&!latest.brands[dialog.dataset.companyId])dialog.close();rebuild();renderSocial();setLanguage(document.querySelector('#language').value);document.body.classList.remove('cms-loading');
 }catch{if(!latest){document.querySelector('#brand-grid').replaceChildren();document.querySelector('.brand-strip').replaceChildren();const message=document.createElement('p');message.textContent='公司资料暂时无法加载，请刷新重试。 / Brand information is temporarily unavailable.';document.querySelector('#brand-grid').append(message);document.body.classList.remove('cms-loading');}}}
 refresh();window.addEventListener('focus',refresh);
})();
