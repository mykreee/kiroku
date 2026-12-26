/* Who made a title, what else they made, and "My list". */

/* ---------- My list: everything with a score or a status ---------- */
const mine={t:'',s:'',sort:'score'};
views.mylist=()=>{
  const m=all(),every=rows('lib').filter(([,v])=>v.rating||v.status).map(([k,v])=>({it:m.get(k),v})).filter(x=>x.it);
  const scored=every.filter(x=>x.v.rating);
  const l=every.filter(x=>(!mine.t||x.it.type===mine.t)&&(!mine.s||x.v.status===mine.s));
  const byTitle=(a,b)=>a.it.title.localeCompare(b.it.title,undefined,{numeric:true});
  l.sort(mine.sort==='title'?byTitle:mine.sort==='recent'?(a,b)=>b.v.u-a.v.u:(a,b)=>(b.v.rating||0)-(a.v.rating||0)||byTitle(a,b));
  const pick=(attr,cur,o)=>Object.entries(o).map(([k,v])=>`<button class="${k===cur?'on':''}" data-${attr}="${k}">${v}</button>`).join('');
  return `<h2>My list</h2><p class="note">${every.length} titles, ${scored.length} rated${scored.length?', average '+(scored.reduce((n,x)=>n+x.v.rating,0)/scored.length).toFixed(1)+' of 5':''}</p>
  <div class="row">${pick('lt',mine.t,{'':'All',anime:'Anime',manga:'Manga',movie:'Movies'})}</div>
  <div class="row" style="margin:10px 0">${pick('ls',mine.s,{'':'Any status',now:'In progress',done:'Finished',plan:'Planned',hold:'Paused',drop:'Dropped'})}
  <select id="listsort" aria-label="Sort list">${Object.entries({score:'Highest score',title:'A to Z',recent:'Recently changed'}).map(([k,v])=>`<option value="${k}" ${k===mine.sort?'selected':''}>${v}</option>`).join('')}</select></div>
  ${l.length?`<div class="list">${l.map(({it,v},n)=>`<button class="${it.type}" data-open="${esc(it.key)}"><span class="note">${n+1}</span><span class="thumb" data-art="${esc(it.key)}">${art(it)?`<img alt="" loading="lazy" src="${esc(art(it))}">`:''}</span><span class="what"><strong>${esc(it.title)}</strong><span class="note"><span class="tag">${TYPES[it.type][0]}</span> ${esc(statusNames(it.type)[v.status]||'No status')}</span></span><span class="stars">${v.rating?stars(v.rating):'<span class="note">Not rated</span>'}</span></button>`).join('')}</div>`:'<div class="empty">Rate a title or set its status and it appears here.</div>'}`;
};

/* ---------- credits ---------- */
const credits={};
const json=async(url,opt)=>{const r=await fetch(url,opt);if(!r.ok)throw new Error(r.status);return r.json()};
const api=(host,o)=>json(`https://${host}/w/api.php?`+new URLSearchParams({format:'json',origin:'*',...o}));
/* the Wikidata facts behind a title's Wikipedia page */
async function wikiCredits(it){
  const movie=it.type==='movie',name=it.title.replace(/ \(film\)$/,'');
  const j=await api('en.wikipedia.org',{action:'query',generator:'search',gsrsearch:`${name} ${movie?(it.year||'')+' film':'manga'}`,gsrlimit:5,prop:'pageprops|description'});
  const plain=s=>s.toLowerCase().replace(/ \(.*\)$/,'').replace(/[^a-z0-9]/g,'');
  const page=Object.values(j.query?.pages||{}).sort((a,b)=>a.index-b.index).find(p=>plain(p.title)===plain(name)&&(movie?/film|movie/i:/manga|comic|series/i).test(p.description||''));
  const q=page?.pageprops?.wikibase_item;if(!q)return[];
  const claims=(await api('www.wikidata.org',{action:'wbgetentities',ids:q,props:'claims'})).entities[q].claims;
  const want=movie?{P57:'Director',P58:'Writer',P162:'Producer',P272:'Production company',P750:'Distributor'}:{P50:'Author',P123:'Publisher',P1433:'Magazine'};
  const found=Object.entries(want).map(([p,label])=>[label,(claims[p]||[]).map(c=>c.mainsnak.datavalue?.value?.id).filter(Boolean).slice(0,8)]).filter(x=>x[1].length);
  const ids=[...new Set(found.flatMap(x=>x[1]))].slice(0,50);if(!ids.length)return[];
  const names=(await api('www.wikidata.org',{action:'wbgetentities',ids:ids.join('|'),props:'labels',languages:'en|mul'})).entities;
  return found.map(([label,l])=>({label,who:l.map(id=>({src:'wd',id,name:names[id]?.labels?.en?.value||names[id]?.labels?.mul?.value})).filter(x=>x.name)}));
}
async function loadCredits(it){
  const c=credits[it.key]={loading:true,groups:[],links:[],failed:false};
  const jobs=[];
  if(it.type!=='movie'){
    const by=it.al?'$v:Int':'$v:String',arg=it.al?'id:$v':`search:$v,type:${it.type.toUpperCase()}`;
    jobs.push(anilist(`query(${by}){Media(${arg}){studios{edges{isMain node{id name isAnimationStudio}}} staff(perPage:14,sort:RELEVANCE){edges{role node{id name{full}}}} externalLinks{site url type}}}`,{v:it.al||it.title}).then(({Media:x})=>{
      const studio=f=>x.studios.edges.filter(f).map(e=>({src:'studio',id:e.node.id,name:e.node.name}));
      const staff=x.staff.edges.map(e=>({src:'staff',id:e.node.id,name:e.node.name.full,role:e.role}));
      c.groups.unshift({label:'Animation studio',who:studio(e=>e.isMain||e.node.isAnimationStudio)},{label:'Producers & licensors',who:studio(e=>!e.isMain&&!e.node.isAnimationStudio)},{label:it.type==='manga'?'Story & art':'Staff',who:staff});
      c.links=(x.externalLinks||[]).filter(l=>l.type==='STREAMING'&&/^https:\/\//.test(l.url));
    }));
  }
  if(it.type!=='anime')jobs.push(wikiCredits(it).then(g=>c.groups.push(...g)));
  c.failed=(await Promise.allSettled(jobs)).some(r=>r.status==='rejected');
  c.loading=false;
  if(ui.open===it.key&&!ui.vols&&$('#dlg').open)refreshSheet();
}
let shown=[];
function detailsHTML(it){
  if(!credits[it.key])loadCredits(it);
  const c=credits[it.key];shown=[];
  const body=c.groups.filter(g=>g.who.length).map(g=>`<div class="credit"><span class="note">${esc(g.label)}</span><div class="row">${g.who.map(w=>`<button class="small" data-ent="${shown.push(w)-1}">${esc(w.name)}${w.role?` <span class="note">${esc(w.role)}</span>`:''}</button>`).join('')}</div></div>`).join('');
  return `<h3>Who made it</h3>${body}${c.links.length?`<div class="credit"><span class="note">Streaming on</span><div class="row">${c.links.map(l=>`<a href="${esc(l.url)}" target="_blank" rel="noopener">${esc(l.site)}</a>`).join('')}</div></div>`:''}
  ${c.loading?'<p class="note">Loading details…</p>':c.failed?'<p class="note">Some details did not load. <button class="small" data-recredit="1">Try again</button></p>':body?'<p class="note">From AniList and Wikidata. Some credits may be missing.</p>':'<p class="note">No details found for this title.</p>'}`;
}

/* ---------- everything a studio, person or company worked on ---------- */
let ent=null;
const WORK='id type title{english romaji} startDate{year} coverImage{large color} genres';
const work=(n,role)=>({type:n.type.toLowerCase(),title:n.title.english||n.title.romaji,year:n.startDate?.year||0,al:n.id,img:n.coverImage?.large||'',color:n.coverImage?.color||'',genres:(n.genres||[]).slice(0,3),role});
async function moreWorks(){
  const e=ent;e.busy=true;e.error='';drawEnt();
  try{
    let got=[];
    if(e.src==='studio'){const m=(await anilist(`query($id:Int,$p:Int){Studio(id:$id){media(page:$p,perPage:25,sort:START_DATE_DESC){pageInfo{hasNextPage} nodes{${WORK}}}}}`,{id:e.id,p:e.page})).Studio.media;got=m.nodes.map(n=>work(n));e.next=m.pageInfo.hasNextPage}
    else if(e.src==='staff'){const m=(await anilist(`query($id:Int,$p:Int){Staff(id:$id){staffMedia(page:$p,perPage:25,sort:START_DATE_DESC){pageInfo{hasNextPage} edges{staffRole node{${WORK}}}}}}`,{id:e.id,p:e.page})).Staff.staffMedia;got=m.edges.map(x=>work(x.node,x.staffRole));e.next=m.pageInfo.hasNextPage}
    else{
      if(!/^Q\d+$/.test(e.id))throw new Error('id');
      const manga=['Author','Publisher','Magazine'].includes(e.label);
      const query=`SELECT ?item ?itemLabel (MIN(YEAR(?d)) AS ?year) WHERE { ?item ${manga?'wdt:P50|wdt:P123|wdt:P1433':'wdt:P57|wdt:P58|wdt:P162|wdt:P272|wdt:P750'} wd:${e.id}; wdt:P31/wdt:P279* wd:${manga?'Q21198342':'Q11424'}. ?page schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>. OPTIONAL{?item wdt:P577 ?d} SERVICE wikibase:label{bd:serviceParam wikibase:language "en,mul".} } GROUP BY ?item ?itemLabel ORDER BY DESC(?year) LIMIT 200`;
      const j=await json('https://query.wikidata.org/sparql?'+new URLSearchParams({format:'json',query}));
      got=j.results.bindings.map(b=>({type:manga?'manga':'movie',title:b.itemLabel.value,year:+b.year?.value||0,genres:[]}));e.next=false;
    }
    for(const w of got)if(!e.works.some(x=>x.type===w.type&&x.title===w.title&&x.year===w.year))e.works.push(w);
    e.page++;
  }catch(x){e.error='That list did not load. Wait a minute and try again.'}
  e.busy=false;if(ent===e)drawEnt();
}
function drawEnt(){
  if(!ent||ui.open!==null||!$('#dlg').open)return;
  const have=new Map([...all().values()].map(i=>[i.type+i.title.toLowerCase(),i.key]));
  $('#dlg').innerHTML=`<div class="row" style="justify-content:space-between"><button data-back="1">← Back</button><button data-act="close">Close</button></div>
  <h2>${esc(ent.name)}</h2><p class="note">${ent.works.length} works shown, newest first. Tap one to open it.</p>
  <div class="grid">${ent.works.map((w,n)=>{const u=rec('lib',have.get(w.type+w.title.toLowerCase())||'');return `<button class="card ${w.type}" data-work="${n}"><div class="poster" style="--h:${hash(w.title)%360};--x:0%">${safeImg(w.img)?`<img alt="" loading="lazy" src="${esc(w.img)}">`:''}<b>${esc(w.title)}</b></div><div class="meta"><span class="tag">${esc(w.role||TYPES[w.type][0])}</span><span class="${u?.rating?'stars':''}">${u?.rating?stars(u.rating):esc(w.year||'')}</span></div></button>`}).join('')}</div>
  <p class="note" role="status">${ent.busy?'Loading…':esc(ent.error)}</p>
  ${!ent.busy&&(ent.next||ent.error)?'<p><button data-morew="1">'+(ent.error?'Try again':'Show more')+'</button></p>':''}
  ${!ent.busy&&!ent.error&&!ent.works.length?'<div class="empty">No other works found.</div>':''}`;
}
document.addEventListener('click',ev=>{
  const b=ev.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.lt!==undefined){mine.t=d.lt;render()}
  if(d.ls!==undefined){mine.s=d.ls;render()}
  if(d.recredit){delete credits[ui.open];refreshSheet()}
  if(d.ent!==undefined){const w=shown[d.ent];if(!w)return;
    const label=credits[ui.open]?.groups.find(g=>g.who.includes(w))?.label;
    ent={...w,label,from:ui.open,works:[],page:1,next:false};ui.open=null;ui.edit=null;moreWorks();$('#dlg').scrollTop=0}
  if(d.back&&ent){const from=ent.from;ent=null;open(from)}
  if(d.morew)moreWorks();
  if(d.work!==undefined&&ent){const w=ent.works[d.work];ent=null;const key=addTitle({...w,title:w.title.replace(/ \([^)]*film[^)]*\)$/i,'')});render();open(key)}
});
document.addEventListener('change',ev=>{if(ev.target.id==='listsort'){mine.sort=ev.target.value;render()}});
$('#dlg').addEventListener('close',()=>{ent=null});
