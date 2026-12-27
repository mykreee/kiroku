const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.codePointAt(0),16777619);return h>>>0};
const keyOf=(type,title)=>type+'-'+(title.toLowerCase().replace(/[^a-z0-9]+/g,'-').slice(0,60))+'-'+hash(title).toString(36);
const TYPES={anime:['Anime','動'],manga:['Manga','漫'],movie:['Movie','映']};
const KINDS=['lib','diary','chars','books','items','tabs'];
const safeImg=u=>typeof u==='string'&&/^(https:\/\/|data:image\/)/.test(u)?u:'';
const safeColor=c=>/^#[0-9a-f]{6}$/i.test(c)?c:'';
const stars=r=>{r=Math.min(5,Math.max(0,Number(r)||0));return '★'.repeat(Math.floor(r))+(r%1?'½':'')};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const norm=n=>String(n).toLowerCase().replace(/[^a-z0-9 ]/g,'').split(' ').sort().join(' ');

/* name, background, panel, accent, lines, text, faded text, light or dark */
const THEMES={auto:['Match device'],
  midnight:['Midnight','#15102b','#211a40','#ff5c93','#3a3064','#f3efff','#aaa0cf','dark'],
  ocean:['Ocean','#081c2b','#102c40','#38c7ff','#1f4a66','#eaf8ff','#93bbd1','dark'],
  forest:['Forest','#0f1f17','#183024','#7ddf8a','#2c5140','#effbf1','#9fc2ab','dark'],
  crimson:['Crimson','#1d0b0f','#31141b','#ff5a5f','#5a2630','#fff0f0','#cf9ca3','dark'],
  mono:['Black','#000000','#121212','#f2f2f2','#333333','#f5f5f5','#a3a3a3','dark'],
  sakura:['Sakura','#fff0f5','#ffffff','#c2255c','#f3c4d6','#3b1424','#85566a','light'],
  paper:['Paper','#f4f4f1','#ffffff','#2f54c9','#d5d5ce','#1b1d24','#5d606b','light']};
let theme='auto';
function setTheme(k){
  theme=Object.hasOwn(THEMES,k)?k:'auto';
  const s=document.documentElement.style,[,bg,panel,accent,line,fg,dim,mode]=THEMES[theme];
  for(const [n,v] of [['--bg',bg],['--panel',panel],['--anime',accent],['--line',line],['--fg',fg],['--dim',dim],['--manga',mode==='light'?'#8f5f00':'#ffc247'],['--movie',mode==='light'?'#00766b':'#45dccb']])bg?s.setProperty(n,v):s.removeProperty(n);
  s.colorScheme=mode||'';
  document.querySelector('meta[name=theme-color]').content=bg||'#15102b';
}
try{setTheme(localStorage.getItem('kiroku-theme'))}catch(e){}
const BASE=[];
for(const t in TYPES)for(const l of CATALOG[t].trim().split('\n')){const [title,year,creator,genres,chars]=l.split('|');BASE.push({key:keyOf(t,title),type:t,title,year:+year,creator,genres:genres.split(','),chars:chars?chars.split(';'):[]})}

const load=(k,f)=>{try{return JSON.parse(localStorage.getItem(k))||f}catch(e){return f}};
const store=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){$('#status').textContent='This device is out of storage space. Download a backup now.'}};

/* every record carries u (last change) so two devices can merge; deletions stay as {del:1,u} */
function merge(a,b){
  const out={};
  for(const k of KINDS){out[k]={};
    for(const src of [a,b])for(const [id,v] of Object.entries((src&&src[k])||{})){
      if(!/^[a-z0-9_-]{1,120}$/i.test(id)||id==='__proto__'||!v||typeof v!=='object')continue;
      if(!out[k][id]||(v.u||0)>(out[k][id].u||0))out[k][id]=v}}
  return out;
}
let state=merge(load('nightshelf-app',{}),{});
let images=load('nightshelf-img',{});
let cfg=load('nightshelf-sync',{});
const ui={view:'home',find:'',istatus:'',item:null,q:'',type:'',genre:'',sort:'az',status:'',limit:48,open:null,edit:null,vols:null,online:[],busy:false};

const rec=(k,id)=>{const v=state[k][id];return v&&!v.del?v:undefined};
const rows=k=>Object.entries(state[k]).filter(([,v])=>!v.del);
function save(kind,id,val){
  state[kind][id]=val===null?{del:1,u:Date.now()}:{...val,u:Date.now()};
  store('nightshelf-app',state);scheduleSync();
}
function all(){
  const m=new Map(BASE.map(x=>[x.key,x]));
  for(const [k,v] of rows('lib'))if(v.meta&&TYPES[v.meta.type]&&!m.has(k))m.set(k,{...v.meta,key:k,title:String(v.meta.title),genres:v.meta.genres||[],chars:v.meta.chars||[]});
  return m;
}
function patch(key,ch){
  const it=all().get(key),{key:_,...meta}=it;
  save('lib',key,{...(rec('lib',key)||{}),meta,...ch});
}
const statusNames=t=>t==='movie'?{done:'Watched',plan:'Watchlist'}:{now:t==='manga'?'Reading':'Watching',done:'Completed',plan:'Plan to '+(t==='manga'?'read':'watch'),hold:'Paused',drop:'Dropped'};

/* ---------- internet: AniList for anime and manga, Wikipedia for movies ---------- */
async function anilist(query,variables){
  const r=await fetch('https://graphql.anilist.co',{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({query,variables})});
  if(r.status===429)throw new Error('busy');
  const j=await r.json().catch(()=>({}));
  if(!j.data)throw new Error('anilist');
  return j.data;
}
const FIELDS='id title{english romaji} startDate{year} genres coverImage{large color} bannerImage volumes studios(isMain:true){nodes{name}} staff(perPage:1,sort:RELEVANCE){nodes{name{full}}}';
async function wiki(search,limit){
  const p=new URLSearchParams({action:'query',format:'json',origin:'*',generator:'search',gsrsearch:search,gsrlimit:limit,prop:'pageimages|description',piprop:'thumbnail',pithumbsize:500,pilicense:'any'});
  const r=await fetch('https://en.wikipedia.org/w/api.php?'+p);if(!r.ok)throw new Error('wiki');
  const j=await r.json();
  return Object.values(j.query?.pages||{}).sort((a,b)=>a.index-b.index).filter(x=>/film|movie/i.test(x.description||''));
}

/* cover art for what is on screen, fetched gently (AniList limits requests) */
const wanted=new Set();let pumping=false;
function want(it){if(images[it.key]===undefined&&!rec('lib',it.key)?.img){wanted.add(it.key);pump()}}
async function pump(){
  if(pumping)return;pumping=true;
  while(wanted.size){
    const m=all(),list=[...wanted].map(k=>m.get(k)).filter(Boolean);
    const al=list.filter(i=>i.type!=='movie').slice(0,8),mv=list.find(i=>i.type==='movie');
    const batch=al.length?al:mv?[mv]:[];
    if(!batch.length){wanted.clear();break}
    batch.forEach(i=>wanted.delete(i.key));
    try{
      if(al.length){
        const vars={},defs=[],body=al.map((it,n)=>{vars['s'+n]=it.title.replace(/ \(film\)$/,'').replace(/^Monogatari: /,'');defs.push(`$s${n}:String`);return `a${n}:Media(search:$s${n},type:${it.type.toUpperCase()}){coverImage{large color}}`}).join(' ');
        const d=await anilist(`query(${defs.join(',')}){${body}}`,vars);
        al.forEach((it,n)=>{const c=d['a'+n]?.coverImage;images[it.key]={img:c?.large||'',color:c?.color||''}});
      }else{
        const hit=(await wiki(`${mv.title.replace(/ \(film\)$/,'')} ${mv.year||''} film`,5))[0];
        images[mv.key]={img:hit?.thumbnail?.source||''};
      }
      store('nightshelf-img',images);
      for(const it of batch)document.querySelectorAll(`[data-art="${CSS.escape(it.key)}"]`).forEach(el=>{const u=safeImg(images[it.key].img);if(u&&!el.querySelector('img'))el.insertAdjacentHTML('afterbegin',`<img alt="" loading="lazy" src="${esc(u)}">`)});
    }catch(e){if(e.message==='busy'){batch.forEach(i=>wanted.add(i.key));await new Promise(r=>setTimeout(r,60000))}else{wanted.clear();break}}
    await new Promise(r=>setTimeout(r,2500));
  }
  pumping=false;
}
const art=it=>safeImg(rec('lib',it.key)?.cover)||safeImg(rec('lib',it.key)?.img)||safeImg(images[it.key]?.img);
const colorOf=it=>safeColor(rec('books',it.key)?.color)||safeColor(rec('lib',it.key)?.color)||safeColor(images[it.key]?.color)||`hsl(${hash(it.title)%360} 55% 34%)`;

async function searchOnline(){
  const q=ui.q.trim();if(!q){$('#onmsg').textContent='Type a title in the search box first.';return}
  const type=ui.type;ui.busy=true;ui.online=[];$('#onmsg').textContent='Searching the internet…';
  const jobs=[];
  for(const t of ['anime','manga'])if(!ui.type||ui.type===t)jobs.push(anilist(`query($s:String){Page(perPage:20){media(search:$s,type:${t.toUpperCase()},isAdult:false){${FIELDS}}}}`,{s:q}).then(d=>d.Page.media.map(x=>({type:t,title:x.title.english||x.title.romaji,year:x.startDate?.year||0,creator:(t==='anime'?x.studios?.nodes[0]?.name:x.staff?.nodes[0]?.name.full)||'',genres:(x.genres||[]).slice(0,3),al:x.id,img:x.coverImage?.large||'',color:x.coverImage?.color||'',total:x.volumes||0}))));
  if(!ui.type||ui.type==='movie')jobs.push(wiki(q+' film',8).then(l=>l.map(x=>({type:'movie',title:x.title.replace(/ \([^)]*film[^)]*\)$/i,''),year:+(x.description.match(/\b(18|19|20)\d\d\b/)||[0])[0],creator:(x.description.match(/ by (.+)$/)||[])[1]||'',genres:[],img:x.thumbnail?.source||''}))));
  const res=await Promise.allSettled(jobs);
  if(ui.type!==type){ui.busy=false;render();return}
  ui.online=res.flatMap(r=>r.value||[]);ui.busy=false;
  render();
  const failed=res.filter(r=>r.status==='rejected').length;
  $('#onmsg').textContent=failed?'Part of the search did not respond. Wait a minute and try again.':ui.online.length?'':'Nothing found online. You can add it by hand below.';
}
function addTitle(x){
  const dup=[...all().values()].find(i=>i.type===x.type&&i.title.toLowerCase()===x.title.toLowerCase());
  const key=dup?dup.key:keyOf(x.type,x.title);
  if(!dup)save('lib',key,{meta:{type:x.type,title:x.title,year:x.year||0,creator:x.creator||'',genres:x.genres||[],chars:[],al:x.al||0},img:x.img||'',color:x.color||'',total:x.total||0});
  return key;
}

/* extra art when a title is opened */
const extra={};
async function enrich(key){
  const it=all().get(key);if(!it||it.type==='movie'||extra[key])return;
  extra[key]={chars:[]};
  try{
    const by=it.al?'$v:Int':'$v:String',arg=it.al?'id:$v':`search:$v,type:${it.type.toUpperCase()}`;
    const d=await anilist(`query(${by}){Media(${arg}){bannerImage volumes coverImage{large color} relations{edges{relationType node{id type title{english romaji} startDate{year} coverImage{large color} volumes}}} characters(sort:[ROLE,RELEVANCE],perPage:16){nodes{name{full} image{medium}}}}}`,{v:it.al||it.title});
    const x=d.Media;
    extra[key]={banner:x.bannerImage,total:x.volumes||0,related:(x.relations?.edges||[]).filter(r=>['PREQUEL','SEQUEL','PARENT','SIDE_STORY','SPIN_OFF','ALTERNATIVE'].includes(r.relationType)&&r.node.type===it.type.toUpperCase()).map(({relationType,node:n})=>({rel:relationType.toLowerCase().replace('_',' '),type:it.type,title:n.title.english||n.title.romaji,year:n.startDate?.year||0,creator:it.creator||'',genres:it.genres,al:n.id,img:n.coverImage?.large||'',color:n.coverImage?.color||'',total:n.volumes||0})),chars:x.characters.nodes.map(c=>({name:c.name.full,img:c.image?.medium}))};
    images[key]={img:x.coverImage?.large||'',color:x.coverImage?.color||''};store('nightshelf-img',images);
    if(ui.open===key&&$('#dlg').open&&!ui.vols)refreshSheet();
  }catch(e){delete extra[key]}
}

/* ---------- views ---------- */
function poster(it){
  const h=hash(it.title),u=rec('lib',it.key)||{},src=art(it);
  return `<div class="poster ${it.type}" data-art="${esc(it.key)}" style="--h:${h%360};--x:${(h>>9)%90-50}%">${src?`<img alt="" loading="lazy" src="${esc(src)}">`:''}${u.fav?'<span class="heart">♥</span>':''}<b>${esc(it.title)}</b></div>`;
}
function card(it){const u=rec('lib',it.key)||{};return `<button class="card ${it.type}" data-open="${esc(it.key)}" aria-label="${esc(it.title)}">${poster(it)}<div class="meta"><span class="tag">${TYPES[it.type][0]}</span><span class="${u.rating?'stars':''}">${u.rating?stars(u.rating):esc(it.year||'')}</span></div></button>`}
const grid=(l,empty)=>l.length?`<div class="grid">${l.map(card).join('')}</div>`:`<div class="empty">${empty}</div>`;
const chip=(a,v,cur,label)=>`<button class="${v===cur?'on':''}" data-${a}="${v}">${label}</button>`;
function entries(filter,max){
  const m=all();
  return rows('diary').filter(([,e])=>!filter||e.key===filter).sort((a,b)=>(b[1].date+b[1].at).localeCompare(a[1].date+a[1].at)).slice(0,max).map(([id,e])=>{
    const it=m.get(e.key)||{title:e.title,type:e.type};
    return `<article class="entry ${esc(it.type)}"><div class="row"><strong>${esc(it.title)}</strong><span class="tag">${esc(e.part)}</span><span class="note">${esc(e.date)}</span><span class="stars">${stars(e.rating)}</span></div><p>${esc(e.text)}</p><div class="row" style="margin-top:8px"><button data-edit="${esc(id)}">Edit</button><button data-del="${esc(id)}">Delete</button></div></article>`}).join('');
}
let installEvent=null;
const views={
catalog(){
  const genres=[...new Set([...all().values()].filter(i=>i.type===ui.type).flatMap(i=>i.genres))].sort();
  return `<div class="row" style="margin-top:18px"><input id="q" type="search" placeholder="Search title, creator or character" aria-label="Search" value="${esc(ui.q)}" style="flex:1;min-width:200px"><button class="primary" data-act="online" ${ui.busy?'disabled':''}>Search the internet</button></div>
  <div class="row" style="margin:12px 0">
  <select id="genre" aria-label="Genre"><option value="">All genres</option>${genres.map(g=>`<option ${g===ui.genre?'selected':''}>${esc(g)}</option>`).join('')}</select>
  <select id="sort" aria-label="Sort">${Object.entries({az:'A to Z',new:'Newest',old:'Oldest'}).map(([k,v])=>`<option value="${k}" ${k===ui.sort?'selected':''}>${v}</option>`).join('')}</select></div>
  <p class="note" id="onmsg" role="status"></p>
  ${ui.online.length?`<h2>From the internet</h2><div class="grid">${ui.online.map((x,n)=>`<button class="card ${x.type}" data-add="${n}"><div class="poster" style="--h:${hash(x.title)%360};--x:0%">${safeImg(x.img)?`<img alt="" src="${esc(x.img)}">`:''}<b>${esc(x.title)}</b></div><div class="meta"><span class="tag">${TYPES[x.type][0]} · add</span><span>${esc(x.year||'')}</span></div></button>`).join('')}</div><h2>In your catalog</h2>`:''}
  <div id="results">${results()}</div>
  <h2>Add by hand</h2><form id="add" class="row"><input name="title" required placeholder="Title" aria-label="Title"><input type="hidden" name="type" value="${ui.type}"><button>Add title</button></form>`;
},
books(){
  const m=all(),mine=rows('books').map(([k,b])=>({k,b,it:m.get(k)||{key:k,type:'manga',title:String(b.title)}})).sort((a,b)=>a.it.title.localeCompare(b.it.title));
  const slots=mine.map(({k,b,it})=>{const src=art(it),c=colorOf(it);
    return `<div class="slot"><button class="cover" style="--s:${c}" data-series="${esc(k)}" data-art="${esc(k)}" aria-label="${esc(it.title)}, manage volumes">${src?`<img alt="" src="${esc(src)}">`:esc(it.title)}</button></div>`+
    copiesOf(b).map(({v,lang,main})=>{const pic=main?safeImg(b.spines?.[v]):'',tag=LANG[lang]?`<em>${LANG[lang]}</em>`:'';return `<div class="slot"><button class="spine${pic?' real':''}" style="--s:${c}" data-series="${esc(k)}" aria-label="${esc(it.title)} volume ${v} ${esc(lang||'')}">${tag}${pic?`<img alt="" src="${esc(pic)}">`:`<span>${esc(it.title)}</span><strong>${v}</strong>`}</button></div>`}).join('')}).join('');
  return `<h2>Manga bookshelf</h2>${spentHTML()}<form id="addseries" class="row" style="margin-bottom:14px"><input name="t" list="mangalist" required placeholder="Series you own" aria-label="Series you own" style="flex:1;min-width:200px"><datalist id="mangalist">${[...m.values()].filter(i=>i.type==='manga').map(i=>`<option value="${esc(i.title)}">`).join('')}</datalist><button class="primary">Add to shelf</button></form>
  <div class="bookcase">${slots}</div>${mine.length?'':'<p class="note">Your shelves are empty. Add a series above, then tap the volume numbers you own.</p>'}`;
},
diary(){return `<h2>Journal</h2>${entries()||'<div class="empty">No entries yet.<p><button class="primary" data-view="anime">Pick a title</button></p></div>'}`},
favorites(){
  const m=all(),f=t=>rows('lib').filter(([,v])=>v.fav).map(([k])=>m.get(k)).filter(i=>i&&i.type===t),chars=rows('chars');
  return Object.keys(TYPES).map(t=>`<h2>Favorite ${t==='movie'?'movies':t}</h2>${grid(f(t),'None yet.')}`).join('')+
  `<h2>Favorite characters</h2>${chars.length?`<div class="chars">${chars.map(([,c])=>`<button data-open="${esc(c.key)}">${safeImg(c.img)?`<img alt="" src="${esc(c.img)}">`:'<span class="face">♥</span>'}<span>${esc(c.name)}</span><span class="note">${esc(c.title)}</span></button>`).join('')}</div>`:'<div class="empty">Open a title and tap a character to favorite them.</div>'}`;
},
settings(){return `<h2>Sync between devices</h2>
  <p class="note">Your shelf is saved on this device. To share it between your computer and phone, connect a private GitHub repository. The steps are in the README. The token stays on this device.</p>
  <form id="sync" style="display:grid;gap:10px;max-width:460px"><label>Private data repository<input name="repo" required placeholder="yourname/kiroku-data" value="${esc(cfg.repo)}" autocapitalize="off"></label><label>Access token<input type="password" name="token" required value="${esc(cfg.token)}" autocomplete="off"></label><div class="row"><button class="primary">Save and sync</button><button type="button" data-act="disconnect">Disconnect</button></div></form>
  <p class="note" id="syncmsg" role="status">${esc(syncMessage)}</p>
  <h2>Theme color</h2><div class="swatches">${Object.entries(THEMES).map(([k,[name,bg,,accent]])=>`<button class="${k===theme?'on':''}" data-theme-pick="${k}" aria-pressed="${k===theme}">${bg?`<i style="background:linear-gradient(135deg,${bg} 50%,${accent} 50%)"></i>`:'<i style="background:linear-gradient(135deg,#eeebfa 50%,#15102b 50%)"></i>'}${name}</button>`).join('')}</div>
  <h2>Backup</h2><div class="row"><button data-act="export">Download backup</button><label>Restore or import a backup<input type="file" id="imp" accept=".json,application/json"></label></div>
  <h2>Install</h2>${installEvent?'<button class="primary" data-act="install">Install as an app</button>':'<p class="note">Use your browser’s Install or Add to Home Screen option. The README has the steps.</p>'}`}
};
function results(){
  const q=ui.q.trim().toLowerCase();
  const l=[...all().values()].filter(i=>(!ui.type||i.type===ui.type)&&(!ui.genre||i.genres.includes(ui.genre))&&(!q||[i.title,i.creator,...i.chars].join(' ').toLowerCase().includes(q)));
  l.sort(ui.sort==='az'?(a,b)=>a.title.localeCompare(b.title,undefined,{numeric:true}):ui.sort==='new'?(a,b)=>b.year-a.year:(a,b)=>a.year-b.year);
  return `<p class="note">${l.length} titles</p>${grid(l.slice(0,ui.limit),'Not in your catalog. Try “Search the internet”.')}${l.length>ui.limit?'<p><button data-act="more">Show more</button></p>':''}`;
}
for(const t in TYPES)views[t]=views.catalog;
/* each media type is its own tab: switching clears the last tab's search */
function enterTab(){
  if(ui.view==='catalog')ui.view='anime';
  if(TYPES[ui.view]&&ui.type!==ui.view){ui.type=ui.view;ui.q='';ui.genre='';ui.online=[];ui.limit=48}
}
function wantVisible(){const m=all();document.querySelectorAll('[data-art]').forEach(el=>{const it=m.get(el.dataset.art);if(it&&!el.querySelector('img'))want(it)})}
function render(){
  enterTab();
  if(!views[ui.view]&&!SECTIONS[ui.view]&&!tabs()[ui.view])ui.view='home';
  renderNav();
  $('#main').innerHTML=views[ui.view]?views[ui.view]():ui.view==='home'?homeView():SECTIONS[ui.view]?sectionView(ui.view):collectionView(ui.view);wantVisible();
}

function sheet(){
  const it=all().get(ui.open);if(!it)return;
  if(ui.vols)return volumeSheet(it);
  const u=rec('lib',it.key)||{},e=ui.edit?rec('diary',ui.edit):null,x=extra[it.key]||{chars:[]};
  const pics=new Map(x.chars.map(c=>[norm(c.name),c]));
  const names=new Map();for(const n of [...it.chars,...(u.extra||[]),...x.chars.map(c=>c.name)])if(!names.has(norm(n)))names.set(norm(n),n);
  const rate=(id,v)=>`<select id="${id}"><option value="0">No rating</option>${[5,4.5,4,3.5,3,2.5,2,1.5,1,.5].map(r=>`<option value="${r}" ${r===v?'selected':''}>${stars(r)}</option>`).join('')}</select>`;
  $('#dlg').innerHTML=`<div class="row" style="justify-content:flex-end"><button data-act="close">Close</button></div>
  ${safeImg(x.banner)?`<img class="banner" alt="" src="${esc(x.banner)}">`:''}
  <div class="top ${it.type}">${poster(it)}<div><span class="tag">${TYPES[it.type][0]}</span><h2 style="margin:4px 0">${esc(it.title)}</h2><p class="note">${esc([it.year||'',it.creator,it.genres.join(', ')].filter(Boolean).join(' · '))}</p>
  <div class="row"><button class="${u.fav?'on':''}" data-act="fav">${u.fav?'♥ Favorite':'♡ Favorite'}</button>
  <label>Status<select id="st"><option value="">Not set</option>${Object.entries(statusNames(it.type)).map(([k,v])=>`<option value="${k}" ${u.status===k?'selected':''}>${v}</option>`).join('')}</select></label><label>My rating${rate('rt',u.rating)}</label>
  ${it.type==='manga'?`<button data-series="${esc(it.key)}">📚 Volumes I own (${rec('books',it.key)?.owned?.length||0})</button>`:''}</div>
  <label style="margin-top:12px">Use your own cover<input type="file" id="cover" accept="image/*"></label></div></div>
  ${x.related?.length?`<h3>Seasons, parts &amp; related</h3><p class="note">Each one gets its own rating and journal.</p><div class="row">${x.related.map((r,n)=>`<button data-rel="${n}">${esc(r.title)} <span class="note">${esc(r.rel)} ${esc(r.year||'')}</span></button>`).join('')}</div>`:''}
  <h3>My overall review</h3><textarea id="rv" aria-label="Overall review">${esc(u.review)}</textarea><button data-act="review">Save review</button> <span class="note" id="rvmsg"></span>
  ${detailsHTML(it)}
  <h3>Characters</h3><div class="chars">${[...names].map(([k,n])=>{const on=rec('chars',keyOf('c',it.key+n)),img=safeImg(pics.get(k)?.img);return `<button class="${on?'on':''}" data-char="${esc(n)}" aria-pressed="${!!on}">${img?`<img alt="" src="${esc(img)}">`:''}<span>${on?'♥':'♡'} ${esc(n)}</span></button>`}).join('')}</div>
  <form id="addchar" class="row" style="margin-top:8px"><input name="n" id="charName" required placeholder="Add a character" aria-label="Character name"><button>Add as favorite</button></form>
  <h3>${e?'Edit entry':'New diary entry'}</h3>
  <form id="entry"><div class="row"><label>${it.type==='movie'?'Note':'Episode or chapter'}<input id="part" placeholder="${it.type==='anime'?'Episode 5':it.type==='manga'?'Chapter 12':'Rewatch, a scene…'}" value="${esc(e?.part)}"></label><label>Date<input type="date" id="date" value="${esc(e?.date||'')}"></label><label>Rating${rate('ert',e?.rating)}</label></div>
  <textarea id="text" required placeholder="What did you think?" aria-label="Entry" style="margin:8px 0">${esc(e?.text)}</textarea><button class="primary">${e?'Save changes':'Add to diary'}</button></form>
  <div style="margin-top:16px">${entries(it.key)}</div>`;
}
/* every physical copy on the shelf: the main run, then extra copies and other editions */
function copiesOf(b){return [...(b.owned||[]).map(v=>({v:Number(v),lang:b.lang,main:true})),...(b.dupes||[]).map(d=>({v:Number(d.v),lang:d.lang,main:false}))].sort((a,z)=>a.v-z.v||z.main-a.main)}
function volumeSheet(it){
  const b=rec('books',it.key)||{owned:[]},owned=new Set(b.owned.map(Number));
  const total=Math.min(300,Math.max(Number(b.total)||rec('lib',it.key)?.total||extra[it.key]?.total||20,...owned));
  $('#dlg').innerHTML=`<div class="row" style="justify-content:space-between"><h2 style="margin:0">${esc(it.title)}</h2><button data-act="close">Close</button></div>
  <label style="max-width:220px">Language of this set<select id="blang">${SELECTS.Language.filter(o=>o!=='Both').map(o=>`<option value="${o}" ${o===(b.lang||'')?'selected':''}>${o||'Not set'}</option>`).join('')}</select></label>
  <div class="row" style="margin-top:10px"><label>Spine color<input type="color" id="bcolor" value="${safeColor(colorOf(it))||'#7a3b5e'}" style="width:90px;height:40px;padding:3px"></label><button data-act="autocolor">Use automatic color</button></div>
  <p class="note">Tap the volumes you own. You have ${owned.size} of ${total}.</p>
  <form id="range" class="row"><label>From volume<input name="a" type="number" min="1" max="300" required style="width:110px"></label><label>To volume<input name="z" type="number" min="1" max="300" required style="width:110px"></label><button>Add range</button><label>Volumes in the series<input id="total" type="number" min="1" max="300" value="${total}" style="width:110px"></label></form>
  <div class="vols">${Array.from({length:total},(_,i)=>i+1).map(v=>`<button class="${owned.has(v)?'on':''}" data-vol="${v}" aria-pressed="${owned.has(v)}">${v}</button>`).join('')}</div>
  <h3>Duplicates &amp; other editions</h3><p class="note">A second copy, or the same volume in another language.</p>
  <form id="dupe" class="row"><label>From volume<input name="a" type="number" min="1" max="300" required style="width:110px"></label><label>to (optional)<input name="z" type="number" min="1" max="300" style="width:110px"></label><label>Language<select name="lang"><option>English</option><option>Japanese</option><option>Other</option></select></label><button>Add copies</button></form>
  <div class="row" style="margin-top:8px">${(b.dupes||[]).map((d,n)=>`<button class="small" data-undupe="${n}" aria-label="Remove extra copy of volume ${Number(d.v)}">vol. ${Number(d.v)} ${esc(d.lang)} ✕</button>`).join('')}</div>
  <h3>What I paid</h3><p class="note">Total for this series: <strong>${esc(totals((b.buys||[]).map(x=>[x.cur,x.price])))}</strong></p>
  ${(b.buys||[]).map((x,n)=>`<div class="entry manga"><div class="row"><strong>${esc(x.what)}</strong><span>${esc(money(x.cur,x.price))}</span><span class="note">${esc(x.note)}</span><input type="date" data-buydate="${n}" value="${esc(x.date)}" aria-label="Date bought"><button data-unbuy="${n}">Delete</button></div></div>`).join('')}
  <form id="buy" class="row"><label>Bought as<select name="what"><option>Box set</option><option>Single volume</option><option>Several volumes</option><option>Used set</option><option>Other</option></select></label><label>Language<select name="lang"><option value="">Not set</option><option>English</option><option>Japanese</option><option>Other</option></select></label><label>Price<input name="price" type="number" min="0" step="any" required style="width:120px"></label><label>Currency<select name="cur">${currencyOptions()}</select></label><label>Date<input name="date" type="date"></label><label>Note<input name="note" maxlength="80" placeholder="Shop, edition…"></label><label>Includes volume<input name="a" type="number" min="1" max="300" style="width:100px"></label><label>to<input name="z" type="number" min="1" max="300" style="width:100px"></label><button class="primary">Add purchase</button></form>
  <h3>Show your real spines</h3>
  <p class="note">Line the volumes up in order, take one straight-on photo, and crop it tightly to just the spines. Say which volumes are in it and it gets sliced into one spine each.</p>
  <form id="spines" class="row"><label>First volume<input name="a" type="number" min="1" max="300" required style="width:110px"></label><label>Last volume<input name="z" type="number" min="1" max="300" required style="width:110px"></label><label>Cropped photo<input name="f" type="file" accept="image/*" required></label><button class="primary">Put on shelf</button></form>
  <p class="note" id="spinemsg" role="status"></p>
  ${Object.keys(b.spines||{}).length?'<p><button data-act="nospines">Remove spine photos</button></p>':''}
  <p><button data-act="unshelve">Remove this series from the shelf</button></p>`;
}
function setBook(key,ch){
  const it=all().get(key);
  save('books',key,{title:it.title,owned:[],color:safeColor(images[key]?.color),...(rec('books',key)||{}),...ch});
  if(!rec('lib',key))patch(key,{});
}
function refreshSheet(skip=[]){
  const keep={};for(const id of ['rv','part','date','text','ert','charName']){const el=$('#'+id);if(el&&!skip.includes(id))keep[id]=el.value}
  const top=$('#dlg').scrollTop;sheet();
  for(const id in keep){const el=$('#'+id);if(el)el.value=keep[id]}
  $('#dlg').scrollTop=top;wantVisible();
}
function open(key,{edit=null,vols=false}={}){
  if(!all().get(key))return;
  ui.item=null;ui.open=key;ui.edit=edit;ui.vols=vols;sheet();if(!$('#dlg').open)$('#dlg').showModal();$('#dlg').scrollTop=0;
  if(edit)$('#entry').scrollIntoView();wantVisible();enrich(key).then(()=>{if(ui.vols&&ui.open===key&&$('#dlg').open)sheet()});
}

/* ---------- sync through a private GitHub repository ---------- */
let syncMessage='',syncTimer=0,syncing=null;
function say(t){syncMessage=t;const el=$('#syncmsg');if(el)el.textContent=t}
const gh=(path,opt={})=>fetch('https://api.github.com/repos/'+cfg.repo+path,{cache:'no-store',...opt,headers:{Authorization:'Bearer '+cfg.token,Accept:'application/vnd.github+json',...opt.headers}});
const b64=s=>{const b=new TextEncoder().encode(s);let out='';for(let i=0;i<b.length;i+=32768)out+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(out)};
const unb64=s=>new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g,'')),c=>c.charCodeAt(0)));
const same=(a,b)=>KINDS.every(k=>{const x=a[k]||{},y=b[k]||{};return Object.keys(x).length===Object.keys(y).length&&Object.keys(x).every(i=>y[i]&&y[i].u===x[i].u)});
function scheduleSync(){if(!cfg.token)return;clearTimeout(syncTimer);syncTimer=setTimeout(sync,4000)}
function sync(){
  if(!cfg.token)return;
  if(syncing){scheduleSync();return syncing}
  return syncing=runSync().catch(e=>say('Sync failed: '+(e instanceof TypeError?'no connection. Changes are kept on this device.':e.message))).finally(()=>syncing=null);
}
async function runSync(retry=true){
  say('Syncing…');
  const info=await gh('');
  if(info.status===401)throw new Error('GitHub rejected the token. It may have expired.');
  if(!info.ok)throw new Error('that repository was not found, or the token cannot open it.');
  if(!(await info.json()).private)throw new Error('that repository is public. Use a private one so your diary stays private.');
  const r=await gh('/contents/nightshelf.json');
  let remote={},sha;
  if(r.ok){const f=await r.json();sha=f.sha;
    let text=f.content?unb64(f.content):'';
    if(!text){const raw=await gh('/contents/nightshelf.json',{headers:{Accept:'application/vnd.github.raw+json'}});if(!raw.ok)throw new Error('could not read the saved file.');text=await raw.text()}
    remote=JSON.parse(text)}
  else if(r.status!==404)throw new Error('GitHub answered '+r.status+'.');
  const before=state;state=merge(state,remote);store('nightshelf-app',state);
  if(!same(before,state)){render();if($('#dlg').open&&!ui.edit&&!ui.item)refreshSheet()}
  if(!sha||!same(state,remote)){
    const put=await gh('/contents/nightshelf.json',{method:'PUT',body:JSON.stringify({message:'Update shelf',content:b64(JSON.stringify(state)),sha})});
    if((put.status===409||put.status===422)&&retry)return runSync(false);
    if(!put.ok)throw new Error(put.status===403?'the token needs Contents read and write permission.':'GitHub answered '+put.status+'.');
  }
  say('Synced at '+new Date().toLocaleTimeString()+'.');$('#status').textContent='';
}

/* ---------- events ---------- */
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('button');if(!b)return;const d=b.dataset,a=d.act;
  if(d.view){ui.view=d.view;history.replaceState(null,'','#'+d.view);render();return}
  if(d.themePick){setTheme(d.themePick);try{localStorage.setItem('kiroku-theme',theme)}catch(e){}render();return}
  if(d.rel!==undefined){const r=extra[ui.open]?.related?.[d.rel];if(r){const key=addTitle(r);render();open(key)}return}
  if(d.series){if(!all().get(d.series)){return}open(d.series,{vols:true});return}
  if(d.open){open(d.open);return}
  if(d.add!==undefined){const key=addTitle(ui.online[d.add]);ui.online=[];render();open(key);return}
  if(d.type!==undefined){ui.type=d.type;ui.limit=48;ui.online=[];render();return}
  if(d.status!==undefined){ui.status=d.status;render();return}
  if(d.edit){const e=rec('diary',d.edit);if(e)e.key.startsWith('item-')?openItem(e.key,d.edit):open(e.key,{edit:d.edit});return}
  if(d.del){if(!d.sure){d.sure=1;b.textContent='Press again to delete';return}
    save('diary',d.del,null);if(ui.edit===d.del)ui.edit=null;render();if($('#dlg').open)ui.item?itemSheet():refreshSheet();return}
  if(d.undupe!==undefined){const dupes=[...(rec('books',ui.open)?.dupes||[])];dupes.splice(+d.undupe,1);setBook(ui.open,{dupes});refreshSheet();render();return}
  if(d.unbuy!==undefined){if(!d.sure){d.sure=1;b.textContent='Press again to delete';return}const buys=[...(rec('books',ui.open)?.buys||[])];buys.splice(+d.unbuy,1);setBook(ui.open,{buys});refreshSheet();render();return}
  if(d.vol){const owned=new Set((rec('books',ui.open)?.owned||[]).map(Number)),v=+d.vol;owned.has(v)?owned.delete(v):owned.add(v);setBook(ui.open,{owned:[...owned]});refreshSheet();render();return}
  if(d.char!==undefined){const it=all().get(ui.open),id=keyOf('c',it.key+d.char),pic=(extra[it.key]?.chars||[]).find(c=>norm(c.name)===norm(d.char));
    save('chars',id,rec('chars',id)?null:{name:d.char,key:it.key,title:it.title,type:it.type,img:pic?.img||''});if(!rec('lib',it.key))patch(it.key,{});refreshSheet();render();return}
  if(a==='close')$('#dlg').close();
  if(a==='more'){ui.limit+=48;$('#results').innerHTML=results();wantVisible()}
  if(a==='online')searchOnline();
  if(a==='fav'){patch(ui.open,{fav:!rec('lib',ui.open)?.fav});refreshSheet();render()}
  if(a==='review'){patch(ui.open,{review:$('#rv').value});$('#rvmsg').textContent='Saved';render()}
  if(a==='nospines'){setBook(ui.open,{spines:{}});refreshSheet();render()}
  if(a==='autocolor'){setBook(ui.open,{color:''});refreshSheet();render()}
  if(a==='unshelve'){if(!d.sure){d.sure=1;b.textContent='Press again to remove';return}save('books',ui.open,null);$('#dlg').close();render()}
  if(a==='disconnect'){cfg={};store('nightshelf-sync',cfg);syncMessage='Disconnected. Your shelf is still on this device.';render()}
  if(a==='install'&&installEvent){installEvent.prompt();installEvent=null;render()}
  if(a==='export'){const u=URL.createObjectURL(new Blob([JSON.stringify(state)],{type:'application/json'})),l=document.createElement('a');l.href=u;l.download='kiroku-backup.json';l.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
});
document.addEventListener('submit',ev=>{
  ev.preventDefault();const f=ev.target,el=f.elements;
  if(f.id==='add'){const t=el.title.value.trim();if(!t)return;const key=addTitle({type:el.type.value,title:t});render();open(key)}
  if(f.id==='addseries'){const t=el.t.value.trim();if(!t)return;const key=addTitle({type:'manga',title:t});if(!rec('books',key))setBook(key,{});render();open(key,{vols:true})}
  if(f.id==='range'){let a=+el.a.value,z=+el.z.value;if(a>z)[a,z]=[z,a];const owned=new Set((rec('books',ui.open)?.owned||[]).map(Number));for(let v=Math.max(1,a);v<=Math.min(300,z);v++)owned.add(v);setBook(ui.open,{owned:[...owned]});refreshSheet();render()}
  if(f.id==='dupe'){let first=+el.a.value,last=+el.z.value||first;if(first>last)[first,last]=[last,first];
    const dupes=[...(rec('books',ui.open)?.dupes||[])];for(let v=Math.max(1,first);v<=Math.min(300,last);v++)dupes.push({v,lang:el.lang.value});
    setBook(ui.open,{dupes});refreshSheet();render()}
  if(f.id==='buy'){const b=rec('books',ui.open),owned=new Set((b?.owned||[]).map(Number));
    let first=+el.a.value,last=+el.z.value||first;first=first||last;if(first>last)[first,last]=[last,first];
    const other=b?.lang&&el.lang.value&&el.lang.value!==b.lang,dupes=[...(b?.dupes||[])];
    if(first)for(let v=Math.max(1,first);v<=Math.min(300,last);v++)other?dupes.push({v,lang:el.lang.value}):owned.add(v);
    if(other)setBook(ui.open,{dupes});
    else if(!b?.lang&&el.lang.value)setBook(ui.open,{lang:el.lang.value});
    try{localStorage.setItem('kiroku-currency',el.cur.value)}catch(e){}
    setBook(ui.open,{owned:[...owned],buys:[...(rec('books',ui.open)?.buys||[]),{lang:el.lang.value,what:el.what.value,price:+el.price.value,cur:el.cur.value,date:el.date.value,note:[el.note.value.trim(),first?(first===last?'vol. '+first:'vols. '+first+'–'+last):''].filter(Boolean).join(', ')}]});refreshSheet();render()}
  if(f.id==='spines'){const key=ui.open,first=+el.a.value,last=+el.z.value,n=last-first+1;
    if(n<1||n>60){$('#spinemsg').textContent='Choose 1 to 60 volumes, first to last.';return}
    slice(el.f.files[0],n).then(cuts=>{if(ui.open!==key||!ui.vols)return;const b=rec('books',key),spines={...(b?.spines||{})},owned=new Set((b?.owned||[]).map(Number));
      cuts.forEach((c,i)=>{spines[first+i]=c;owned.add(first+i)});setBook(key,{spines,owned:[...owned]});sheet();render();$('#spinemsg').textContent=n+' spines added.'}).catch(()=>$('#spinemsg').textContent='That image could not be read.')}
  if(f.id==='sync'){cfg={repo:el.repo.value.trim().replace(/^https:\/\/github\.com\//,'').replace(/\/$/,''),token:el.token.value.trim()};if(!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo)){say('Write the repository as yourname/kiroku-data.');return}store('nightshelf-sync',cfg);sync()}
  if(f.id==='addchar'){const it=all().get(ui.open),n=el.n.value.trim().slice(0,60);if(!n)return;
    patch(it.key,{extra:[...new Set([...(rec('lib',it.key)?.extra||[]),n])]});
    save('chars',keyOf('c',it.key+n),{name:n,key:it.key,title:it.title,type:it.type});refreshSheet(['charName']);render()}
  if(f.id==='entry'){const it=all().get(ui.open),text=$('#text').value.trim();if(!text)return;
    const old=ui.edit&&rec('diary',ui.edit),id=ui.edit||Date.now().toString(36)+Math.random().toString(36).slice(2,6);
    save('diary',id,{key:it.key,title:it.title,type:it.type,part:$('#part').value.trim(),date:$('#date').value||today(),rating:+$('#ert').value,text,at:old?old.at:new Date().toISOString()});
    if(!rec('lib',it.key))patch(it.key,{});ui.edit=null;refreshSheet(['part','date','text','ert']);render()}
});
document.addEventListener('input',ev=>{if(ev.target.id==='q'){ui.q=ev.target.value;ui.limit=48;$('#results').innerHTML=results();wantVisible()}});
document.addEventListener('keydown',ev=>{if(ev.target.id==='q'&&ev.key==='Enter')searchOnline()});
/* cut a photo of a row of books into n equal strips, left to right */
function slice(file,n){return new Promise((ok,no)=>{const i=new Image();i.onload=()=>{const w=i.width/n,h=336,out=Math.max(16,Math.min(120,Math.round(h*w/i.height)));
  ok(Array.from({length:n},(_,k)=>{const c=document.createElement('canvas');c.width=out;c.height=h;c.getContext('2d').drawImage(i,k*w,0,w,i.height,0,0,out,h);return c.toDataURL('image/jpeg',.8)}));URL.revokeObjectURL(i.src)};i.onerror=no;i.src=URL.createObjectURL(file)})}
function shrink(file){return new Promise((ok,no)=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas'),k=Math.min(1,300/i.width);c.width=i.width*k;c.height=i.height*k;c.getContext('2d').drawImage(i,0,0,c.width,c.height);URL.revokeObjectURL(i.src);ok(c.toDataURL('image/jpeg',.8))};i.onerror=no;i.src=URL.createObjectURL(file)})}
document.addEventListener('change',async ev=>{
  const t=ev.target;
  if(t.id==='genre'||t.id==='sort'){ui[t.id]=t.value;$('#results').innerHTML=results();wantVisible()}
  if(t.id==='st'){patch(ui.open,{status:t.value});render()}
  if(t.id==='rt'){patch(ui.open,{rating:+t.value});render()}
  if(t.id==='blang'){setBook(ui.open,{lang:t.value});refreshSheet();render()}
  if(t.id==='bcolor'){setBook(ui.open,{color:t.value});refreshSheet();render()}
  if(t.id==='total'){setBook(ui.open,{total:Math.min(300,Math.max(1,+t.value||1))});refreshSheet()}
  if(t.id==='cover'&&t.files[0]){const key=ui.open;try{patch(key,{cover:await shrink(t.files[0])});refreshSheet();render()}catch(e){$('#status').textContent='That image could not be read.'}}
  if(t.id==='imp'&&t.files[0]){try{const j=JSON.parse(await t.files[0].text());if(!j.lib&&!j.diary&&!j.items)throw 0;
    for(const k of KINDS)for(const v of Object.values(j[k]||{}))if(v&&!v.u)v.u=Date.now();
    state=merge(state,j);store('nightshelf-app',state);scheduleSync();render();$('#status').textContent='Backup imported.'}catch(e){$('#status').textContent='That file is not a Kiroku backup.'}}
});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;if(ui.view==='settings')render()});
document.addEventListener('visibilitychange',()=>{if(cfg.token&&(document.visibilityState==='visible'||syncTimer))sync()});
window.addEventListener('online',()=>sync());
if(location.hash)ui.view=location.hash.slice(1);
addEventListener('DOMContentLoaded',()=>{render();sync()});
if('serviceWorker' in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js');
