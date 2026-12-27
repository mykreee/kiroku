/* Everything that is not anime, manga or film: one generic "tab" of items, described by data.
   [section, label, fields, statuses, notes label, online search hint or null] */
const SECTIONS={home:'Home',media:'Media',collection:'Collection',places:'Places',food:'Food',social:'Social',work:'Academics/Work',settings:'Settings'};
const MEDIA_VIEWS={anime:'Anime',manga:'Manga',movie:'Movies',mylist:'My list',games:'Games',diary:'Journal',favorites:'Favorites'};
const CURRENCIES=['¥','$','€','£','₩','₱'];
const SELECTS={Language:['','English','Japanese','Both','Other'],'Book type':['','Art book','Character book','Magazine','Light novel','Other']};
const COLLECT=['figures','extras'];
const LANG={English:'EN',Japanese:'JP',Other:'other'};
const BUILTIN={
  figures:['collection','Figures',['Series or character','Copies','Price paid','Currency','Where I bought it','Date bought'],['Owned','Preordered','Wishlist'],'Notes',''],
  extras:['collection','Art books & magazines',['Book type','Series or character','Issue or edition','Language','Copies','Price paid','Currency','Where I bought it','Date bought'],['Owned','Preordered','Wishlist'],'Notes',''],
  games:['media','Games',['Platform','Year'],['Playing','Finished','Backlog','Dropped'],'What I think of it','video game'],
  cities:['places','Cities & countries',['Country or region','When I went'],['Been there','Want to go'],'Memories',''],
  spots:['places','Spots',['Where it is','Kind of place','When I went'],['Been there','Want to go'],'Memories',''],
  dishes:['food','Dishes',['Where I had it','Cuisine'],['Tried','Want to try'],'How it tasted','food'],
  drinks:['food','Drinks',['Where I had it','Kind of drink'],['Tried','Want to try'],'How it tasted','drink'],
  friends:['social','Friends',['How we met','Birthday','Things they like'],['Close','Friend','Lost touch'],'About them',null],
  family:['social','Family',['Relation','Birthday','Things they like'],[],'About them',null],
  classes:['work','Classes',['Teacher','Term','Grade'],['Taking','Finished','Planned'],'Notes on the class',null],
  projects:['work','Projects',['Due date','For'],['Doing','Done','Planned'],'Notes',null],
  jobs:['work','Jobs',['Role','From','To'],['Current','Past','Applying'],'Notes',null]
};
function tabs(){
  const t={...BUILTIN};
  for(const [id,v] of rows('tabs'))if(SECTIONS[v.sec]&&!['home','settings'].includes(v.sec))t[id]=[v.sec,String(v.label),['Details'],[],'Notes',''];
  return t;
}
const sectionOf=view=>SECTIONS[view]?view:MEDIA_VIEWS[view]?'media':view==='books'?'collection':tabs()[view]?.[0]||'home';
function goto(view){ui.view=view;ui.find='';history.replaceState(null,'','#'+view);render()}

const lastCurrency=()=>{try{return localStorage.getItem('kiroku-currency')||'¥'}catch(e){return '¥'}};
const currencyOptions=v=>CURRENCIES.map(s=>`<option ${s===(v||lastCurrency())?'selected':''}>${s}</option>`).join('');
const money=(cur,n)=>(CURRENCIES.includes(cur)?cur:'¥')+Number(n||0).toLocaleString(undefined,{maximumFractionDigits:2});
/* totals are kept apart by currency; wishlisted figures are not money spent */
function totals(list){const t={};for(const [cur,n] of list)if(+n)t[cur||'¥']=(t[cur||'¥']||0)+ +n;return Object.entries(t).map(([c,n])=>money(c,n)).join(' + ')||'nothing yet'}
const mangaSpend=()=>rows('books').flatMap(([,b])=>(b.buys||[]).map(x=>[x.cur,x.price]));
const figureSpend=()=>rows('items').filter(([,x])=>COLLECT.includes(x.tab)&&x.status!=='Wishlist').map(([,x])=>[x.f?.Currency,x.f?.['Price paid']]);
const spentHTML=()=>`<p class="note">Spent on manga: <strong>${esc(totals(mangaSpend()))}</strong> · Figures &amp; books: <strong>${esc(totals(figureSpend()))}</strong> · Total: <strong>${esc(totals([...mangaSpend(),...figureSpend()]))}</strong></p><p><button data-rc="show">🧾 Print receipt</button></p>`;
function itemCard([id,x]){
  const t=tabs()[x.tab],src=safeImg(x.img);
  return `<button class="card other" data-item="${esc(id)}" aria-label="${esc(x.name)}"><div class="poster" style="--h:${hash(String(x.name))%360};--x:-10%;aspect-ratio:1">${src?`<img alt="" src="${esc(src)}">`:''}${x.fav?'<span class="heart">♥</span>':''}<b>${esc(x.name)}</b></div><div class="meta"><span>${esc(x.status||t?.[1]||'')}${x.f?.Language?' · '+esc(x.f.Language):''}${+x.f?.Copies>1?' · ×'+esc(x.f.Copies):''}${x.f?.['Price paid']?' · '+esc(money(x.f.Currency,x.f['Price paid'])):''}</span><span class="stars">${stars(x.rating)}</span></div></button>`;
}
const itemGrid=(l,empty)=>l.length?`<div class="grid">${l.map(itemCard).join('')}</div>`:`<div class="empty">${empty}</div>`;

function collectionView(tab){
  const [,label,,statuses]=tabs()[tab],q=(ui.find||'').toLowerCase();
  const l=rows('items').filter(([,x])=>x.tab===tab&&(!ui.istatus||x.status===ui.istatus)&&JSON.stringify([x.name,x.f,x.notes]).toLowerCase().includes(q)).sort((a,b)=>String(a[1].name).localeCompare(String(b[1].name)));
  return `<h2>${esc(label)}</h2>
  ${COLLECT.includes(tab)?spentHTML():''}
  <form id="iadd" class="row"><input name="n" required placeholder="Add new: type a name" aria-label="Name" style="flex:1;min-width:180px"><button class="primary">Add</button></form>
  <div class="row" style="margin:12px 0 18px"><input id="find" type="search" placeholder="Search this tab" aria-label="Search this tab" value="${esc(ui.find)}">${statuses.length?['',...statuses].map(s=>`<button class="${s===(ui.istatus||'')?'on':''}" data-istatus="${esc(s)}">${esc(s||'All')}</button>`).join(''):''}</div>
  <div id="ilist">${itemGrid(l,'Nothing here yet.')}</div>
  ${BUILTIN[tab]?'':'<p><button data-cact="deltab">Delete this tab</button></p>'}`;
}
function sectionView(sec){
  return `<h2>${esc(SECTIONS[sec])}</h2><div class="tiles">${Object.entries(tabs()).filter(([,t])=>t[0]===sec).map(([id,t])=>`<button data-view="${esc(id)}"><b>${rows('items').filter(([,x])=>x.tab===id).length}</b>${esc(t[1])}</button>`).join('')}</div>`;
}
function homeView(){
  const t=tabs(),favs=rows('items').filter(([,x])=>x.fav&&t[x.tab]),m=all();
  const media=rows('lib').filter(([,v])=>v.fav).map(([k])=>m.get(k)).filter(Boolean);
  const count=s=>s==='media'?rows('lib').length+rows('items').filter(([,x])=>t[x.tab]?.[0]==='media').length:rows('items').filter(([,x])=>t[x.tab]?.[0]===s).length+(s==='collection'?rows('books').reduce((n,[,b])=>n+(b.owned?.length||0)+(b.dupes?.length||0),0):0);
  return `<div class="tiles">${['media','collection','places','food','social','work'].map(s=>`<button data-sec="${s}"><b>${count(s)}</b>${SECTIONS[s]}</button>`).join('')}</div>
  <h2>Favorites</h2>${media.length||favs.length?`<div class="grid">${media.map(card).join('')}${favs.map(itemCard).join('')}</div>`:'<div class="empty">Press ♥ on anything and it shows up here.</div>'}
  <h2>Latest journal entries</h2>${entries(null,5)||'<div class="empty">Open anything and write about it.</div>'}`;
}
function renderNav(){
  const sec=sectionOf(ui.view);
  $('#nav').innerHTML=Object.entries(SECTIONS).map(([k,v])=>`<button class="${k===sec?'on':''}" data-sec="${k}">${v}</button>`).join('');
  const own=Object.entries(tabs()).filter(([,t])=>t[0]===sec).map(([id,t])=>[id,t[1]]);
  const sub=sec==='media'?Object.entries(MEDIA_VIEWS):sec==='collection'?[['books','Manga bookshelf'],...own]:['home','settings'].includes(sec)?[]:own;
  if(sec==='media')for(const [id,t] of Object.entries(tabs()))if(t[0]==='media'&&!MEDIA_VIEWS[id])sub.push([id,t[1]]);
  $('#sub').innerHTML=sub.map(([k,v])=>`<button class="${k===ui.view?'on':''}" data-view="${esc(k)}">${esc(v)}</button>`).join('')+(sub.length?'<button data-cact="newtab">+ New tab</button>':'');
  $('#sub').hidden=!sub.length;
}

function itemSheet(){
  const x=rec('items',ui.item),t=x&&tabs()[x.tab];if(!t){$('#dlg').close();return}
  const [, label,fields,statuses,noteLabel,hint]=t,e=ui.edit?rec('diary',ui.edit):null,src=safeImg(x.img);
  $('#dlg').innerHTML=`<div class="row" style="justify-content:space-between"><span class="note">${esc(label)}</span><button data-act="close">Close</button></div>
  ${src?`<img class="photo" alt="" src="${esc(src)}">`:''}
  <form id="isave" style="display:grid;gap:10px;margin-top:10px"><label>Name<input id="f-name" required value="${esc(x.name)}"></label>
  <div class="row">${fields.map((f,i)=>SELECTS[f]?`<label>${f}<select id="f-${i}">${SELECTS[f].map(o=>`<option value="${o}" ${o===(x.f?.[f]||'')?'selected':''}>${o||'Not set'}</option>`).join('')}</select></label>`:f==='Currency'?`<label>Currency<select id="f-${i}">${currencyOptions(x.f?.[f])}</select></label>`:`<label>${esc(f)}<input id="f-${i}" ${f==='Price paid'?'type="number" min="0" step="any" placeholder="all copies together"':f==='Copies'?'type="number" min="1" step="1" placeholder="1"':f==='Date bought'?'type="date"':''} value="${esc(x.f?.[f])}"></label>`).join('')}
  ${statuses.length?`<label>Status<select id="f-status"><option value="">Not set</option>${statuses.map(s=>`<option ${s===x.status?'selected':''}>${esc(s)}</option>`).join('')}</select></label>`:''}
  <label>Rating<select id="f-rating"><option value="0">No rating</option>${[5,4.5,4,3.5,3,2.5,2,1.5,1,.5].map(r=>`<option value="${r}" ${r===x.rating?'selected':''}>${stars(r)}</option>`).join('')}</select></label></div>
  <label>${esc(noteLabel)}<textarea id="f-notes">${esc(x.notes)}</textarea></label>
  <div class="row"><button class="primary">Save</button><button type="button" data-cact="ifav">${x.fav?'♥ Favorite':'♡ Favorite'}</button>${hint===null?'':'<button type="button" data-cact="pic">Find a picture online</button>'}<span class="note" id="imsg" role="status"></span></div>
  <label>Add your own photo<input type="file" id="iphoto" accept="image/*"></label></form>
  <h3>${e?'Edit entry':'New journal entry'}</h3>
  <form id="ientry"><div class="row"><label>Title<input id="ipart" value="${esc(e?.part)}"></label><label>Date<input type="date" id="idate" value="${esc(e?.date||'')}"></label></div>
  <textarea id="itext" required placeholder="What happened?" aria-label="Entry" style="margin:8px 0">${esc(e?.text)}</textarea><button class="primary">${e?'Save changes':'Add to journal'}</button></form>
  <div style="margin-top:16px">${entries(ui.item)}</div><p><button data-cact="idel">Delete ${esc(x.name)}</button></p>`;
}
/* keep whatever is typed in the form when saving or redrawing */
function typed(){
  const x=rec('items',ui.item),[,,fields]=tabs()[x.tab];
  return {...x,name:$('#f-name').value.trim()||x.name,f:Object.fromEntries(fields.map((f,i)=>[f,$('#f-'+i).value])),status:$('#f-status')?.value||'',rating:+$('#f-rating').value,notes:$('#f-notes').value};
}
function putItem(ch,msg){
  const keep=['ipart','idate','itext'].map(i=>[i,$('#'+i)?.value]),top=$('#dlg').scrollTop;
  save('items',ui.item,{...typed(),...ch});itemSheet();render();
  for(const [i,v] of keep)$('#'+i).value=v;
  $('#dlg').scrollTop=top;if(msg)$('#imsg').textContent=msg;
}
function openItem(id,edit=null){
  if(!rec('items',id))return;
  ui.item=id;ui.open=null;ui.edit=edit;itemSheet();if(!$('#dlg').open)$('#dlg').showModal();$('#dlg').scrollTop=0;if(edit)$('#ientry').scrollIntoView();
}
async function findPicture(){
  const id=ui.item,x=typed(),hint=tabs()[x.tab][5];$('#imsg').textContent='Searching…';
  try{
    const p=new URLSearchParams({action:'query',format:'json',origin:'*',generator:'search',gsrsearch:x.name+' '+hint,gsrlimit:5,prop:'pageimages|description',piprop:'thumbnail',pithumbsize:600,pilicense:'any'});
    const j=await(await fetch('https://en.wikipedia.org/w/api.php?'+p)).json();
    const hit=Object.values(j.query?.pages||{}).sort((a,b)=>a.index-b.index).find(y=>y.thumbnail);
    if(ui.item!==id||!$('#dlg').open)return;
    if(!hit){$('#imsg').textContent='No picture found. Try a fuller name, or add your own photo.';return}
    putItem({img:hit.thumbnail.source},'Picture from the Wikipedia page “'+hit.title+'”.');
  }catch(e){if($('#imsg'))$('#imsg').textContent='Could not reach Wikipedia. Try again later.'}
}
const rid=p=>p+Date.now().toString(36)+Math.random().toString(36).slice(2,6);
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b)return;const d=b.dataset,a=d.cact;
  if(d.sec){ui.istatus='';goto(d.sec==='media'?'anime':d.sec==='collection'?'books':d.sec);return}
  if(d.view){ui.istatus='';ui.find='';render();return}
  if(d.item){openItem(d.item);return}
  if(d.istatus!==undefined){ui.istatus=d.istatus;render();return}
  if(a==='ifav')putItem({fav:!rec('items',ui.item).fav});
  if(a==='pic')findPicture();
  if(a==='idel'){if(!d.sure){d.sure=1;b.textContent='Press again to delete';return}
    for(const [i,e] of rows('diary'))if(e.key===ui.item)save('diary',i,null);
    save('items',ui.item,null);$('#dlg').close();render()}
  if(a==='newtab'){const sec=sectionOf(ui.view);
    $('#dlg').innerHTML=`<h2>New tab in ${esc(SECTIONS[sec])}</h2><form id="tabform" class="row" data-s="${sec}" style="margin-top:12px"><input name="n" required maxlength="30" placeholder="Concerts, plants, sneakers…" aria-label="Tab name"><button class="primary">Create tab</button><button type="button" data-act="close">Cancel</button></form>`;$('#dlg').showModal()}
  if(a==='deltab'){
    if(rows('items').some(([,x])=>x.tab===ui.view)){b.textContent='Delete the items in this tab first';return}
    const sec=sectionOf(ui.view);save('tabs',ui.view,null);goto(sec==='media'?'anime':sec==='collection'?'books':sec)}
});
document.addEventListener('submit',ev=>{
  const f=ev.target;ev.preventDefault();
  if(f.id==='tabform'){const n=f.elements.n.value.trim();if(!n)return;const id=rid('tab-');save('tabs',id,{sec:f.dataset.s,label:n});$('#dlg').close();goto(id)}
  if(f.id==='iadd'){const n=f.elements.n.value.trim();if(!n)return;const id=rid('item-');save('items',id,{tab:ui.view,name:n,f:{},status:ui.istatus||'',rating:0,notes:''});render();openItem(id)}
  if(f.id==='isave')putItem({},'Saved');
  if(f.id==='ientry'){const text=$('#itext').value.trim();if(!text)return;const old=ui.edit&&rec('diary',ui.edit);
    save('diary',ui.edit||rid(''),{key:ui.item,title:typed().name,type:'other',part:$('#ipart').value.trim(),date:$('#idate').value||today(),rating:0,text,at:old?old.at:new Date().toISOString()});
    ui.edit=null;for(const i of ['ipart','idate','itext'])$('#'+i).value='';putItem({})}
});
document.addEventListener('input',ev=>{if(ev.target.id==='find'){ui.find=ev.target.value;const d=document.createElement('div');d.innerHTML=collectionView(ui.view);$('#ilist').innerHTML=d.querySelector('#ilist').innerHTML}});
document.addEventListener('change',async ev=>{const t=ev.target;if(t.id==='iphoto'&&t.files[0]){const id=ui.item;try{const img=await shrink(t.files[0]);if(ui.item===id)putItem({img})}catch(e){$('#imsg').textContent='That image could not be read.'}}});
$('#dlg').addEventListener('close',()=>{ui.item=null;ui.edit=null});
addEventListener('hashchange',()=>{const v=location.hash.slice(1);if(views[v]||tabs()[v]||SECTIONS[v]){ui.view=v;render()}});
