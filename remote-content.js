(() => {
 if(location.protocol==='file:')return;
 let latest=null;
 const escape=value=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;').replace(/\n/g,'<br>');
 const original=renderBrandProfile;
 renderBrandProfile=function(name){
  original(name);
  if(!latest?.brands[name])return;
  const photos=latest.brands[name].photos;
  const record=brands.find(b=>b[0]===name);
  const main=document.querySelector('#dialog-image');main.src=photos[0]||'assets/'+record[1];
  document.querySelector('#brand-gallery')?.remove();
  if(photos.length>1){const gallery=document.createElement('div');gallery.id='brand-gallery';gallery.className='brand-gallery';for(const url of photos.slice(1)){const image=document.createElement('img');image.src=url;image.alt=name;image.loading='lazy';gallery.append(image);}document.querySelector('#brand-dialog').append(gallery);}
 };
 async function refresh(){try{
  const response=await fetch('/api/content',{cache:'no-store'});if(!response.ok)return;const data=await response.json();if(latest&&latest.revision===data.revision)return;latest=data;
  for(const lang of ['ms','en','zh']){for(const [key,text]of Object.entries(data.group[lang]))copy[lang][key]=escape(text);for(const name of Object.keys(brandProfiles))brandProfiles[name][lang]=data.brands[name][lang];}
  for(const [name,file]of brands){const image=document.querySelector(`[data-name="${name}"] img`);if(image)image.src=data.brands[name].photos[0]||'assets/'+file;}
  setLanguage(document.querySelector('#language').value);
 }catch{/* Keep the static introduction if the content service is unavailable. */}}
 refresh();window.addEventListener('focus',refresh);
})();
