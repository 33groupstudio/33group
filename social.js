// Recognises a social link by its domain and supplies a matching icon.
const socialPlatforms=(()=>{
 const line=body=>`<g fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
 const list=[
  ['TikTok',['tiktok.com'],line('<path d="M14 4v11a4 4 0 1 1-4-4"/><path d="M14 4c.5 3 2.5 4.7 5 5"/>')],
  ['Telegram',['t.me','telegram.me','telegram.org'],'<path fill="currentColor" d="M21.5 3.6 2.8 10.9c-.9.4-.9 1.100.1 1.400l4.7 1.5 1.800 5.6c.2.7.9.8 1.4.3l2.600-2.5 4.9 3.600c.8.5 1.500.2 1.700-.8l3.100-15c.2-1.100-.6-1.800-1.600-1.400ZM9.6 13.4l8.600-5.4c.4-.2.700.1.400.4l-7.100 6.5-.3 3-1.600-4.5Z"/>'],
  ['WhatsApp',['wa.me','whatsapp.com'],line('<path d="M4 20l1.300-4A8.500 8.500 0 1 1 8.500 19Z"/><path d="M9 8.500c-.5 3 3.5 7 6.500 6.500l1-1.500-2.500-1.200-1 1c-1.500-.6-2.500-1.600-3-3l1-1-1-2.300Z"/>')],
  ['Facebook',['facebook.com','fb.com','fb.me'],line('<circle cx="12" cy="12" r="9"/><path d="M12.500 21v-7.500m-2.500 0h5m-2.500 0v-3c0-2 1-2.800 3-2.500"/>')],
  ['Instagram',['instagram.com'],line('<rect x="3.500" y="3.500" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17 7h.01"/>')],
  ['YouTube',['youtube.com','youtu.be'],line('<rect x="2.500" y="5.500" width="19" height="13" rx="4"/><path d="m10 9 5 3-5 3Z"/>')],
  ['X',['x.com','twitter.com'],line('<path d="M4 4l16 16M20 4 4 20"/>')]
 ];
 const other=['Website',[],line('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.500 3 14.500 0 18M12 3c-3 3.500-3 14.500 0 18"/>')];
 return address=>{
  let host;try{host=new URL(address).hostname.toLowerCase();}catch{return null;}
  const [name,,body]=list.find(([,domains])=>domains.some(domain=>host===domain||host.endsWith('.'+domain)))||other;
  return {name,icon:`<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">${body}</svg>`};
 };
})();
