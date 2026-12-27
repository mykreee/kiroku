/* A shop-style receipt of everything bought for the collection. */
let receiptSort='date';
function bought(){
  const m=all(),out=[];
  for(const [k,b] of rows('books')){const series=m.get(k)?.title||String(b.title);
    for(const x of b.buys||[])out.push({name:series,detail:[x.what,x.lang,x.note].filter(Boolean).join(', '),series,date:x.date||'',price:+x.price||0,cur:x.cur})}
  for(const [,x] of rows('items'))if(COLLECT.includes(x.tab)&&x.status!=='Wishlist')
    out.push({name:String(x.name),detail:[x.tab==='figures'?'Figure':x.f?.['Book type']||'Book',x.f?.['Issue or edition'],x.f?.Language,+x.f?.Copies>1?'×'+x.f.Copies:'',x.status==='Preordered'?'preorder':''].filter(Boolean).join(', '),series:x.f?.['Series or character']||'No series',date:x.f?.['Date bought']||'',price:x.f?.['Price paid']?+x.f['Price paid']:null,cur:x.f?.Currency});
  return out;
}
/* the receipt as a list of rows: [left, right, style] */
function receiptRows(){
  const abc=(a,b)=>a.localeCompare(b,undefined,{numeric:true});
  const by={date:(a,b)=>(a.date||'9999').localeCompare(b.date||'9999')||abc(a.name,b.name),series:(a,b)=>abc(a.series,b.series)||(a.date||'9999').localeCompare(b.date||'9999'),name:(a,b)=>abc(a.name,b.name)};
  const list=bought().sort(by[receiptSort]),out=[];
  const sum=l=>totals(l.map(x=>[x.cur,x.price]));
  list.forEach((x,i)=>{
    if(receiptSort==='series'&&x.series!==list[i-1]?.series)out.push([x.series.toUpperCase(),'','head']);
    out.push([x.name,x.price===null?'no price':money(x.cur,x.price),'item']);
    out.push([(x.date||'no date')+' · '+x.detail,'','small']);
    if(receiptSort==='series'&&x.series!==list[i+1]?.series)out.push(['Subtotal',sum(list.filter(y=>y.series===x.series)),'sub']);
  });
  return {list,out,total:sum(list)};
}
function receiptHTML(){
  const {list,out,total}=receiptRows();
  return `<div class="receipt"><h2>KIROKU</h2><p>Collection receipt<br>${today()}</p><hr>
  ${out.map(([l,r,s])=>`<div class="line ${s}"><span>${esc(l)}</span><span>${esc(r)}</span></div>`).join('')||'<p>No purchases yet.</p>'}
  <hr><div class="line"><span>Purchases</span><span>${list.length}</span></div><div class="line total"><span>TOTAL</span><span>${esc(total)}</span></div><hr><p>Thank you for collecting</p></div>`;
}
function showReceipt(){
  ui.open=null;ui.item=null;
  $('#dlg').innerHTML=`<div class="row" style="justify-content:space-between"><label>Sort by<select id="rsort">${Object.entries({date:'Date bought',series:'Series',name:'Alphabetical'}).map(([k,v])=>`<option value="${k}" ${k===receiptSort?'selected':''}>${v}</option>`).join('')}</select></label><button data-act="close">Close</button></div>
  ${receiptHTML()}<div class="row" style="justify-content:center"><button class="primary" data-rc="print">Print</button><button data-rc="image">Save as picture</button></div><p class="note" id="rcmsg" role="status"></p>`;
  if(!$('#dlg').open)$('#dlg').showModal();$('#dlg').scrollTop=0;
}
function receiptImage(){
  const {list,out,total}=receiptRows(),c=document.createElement('canvas'),g=c.getContext('2d'),W=640,P=32;
  const lines=[['KIROKU','','title'],['Collection receipt · '+today(),'','center'],['','','rule'],...out,['','','rule'],['Purchases',String(list.length),'item'],['TOTAL',total,'total'],['','','rule'],['Thank you for collecting','','center']];
  const size={title:40,total:28,small:17,head:21},font=s=>`${['title','total','head'].includes(s)?'bold ':''}${size[s]||21}px "Courier New",monospace`;
  c.width=W;c.height=Math.min(16000,lines.reduce((n,l)=>n+(size[l[2]]||21)+14,P*2));
  g.fillStyle='#fffdf7';g.fillRect(0,0,W,c.height);g.fillStyle='#161616';g.textBaseline='top';
  const fit=(t,max)=>{if(g.measureText(t).width<=max)return t;while(t&&g.measureText(t+'…').width>max)t=t.slice(0,-1);return t+'…'};
  let y=P;
  for(const [l,r,s] of lines){g.font=font(s);
    if(s==='rule')for(let x=P;x<W-P;x+=14)g.fillRect(x,y+10,8,2);
    else if(s==='title'||s==='center'){g.textAlign='center';g.fillText(l,W/2,y)}
    else{g.textAlign='right';const right=fit(r,W-P*2-120);g.fillText(right,W-P,y);g.textAlign='left';g.fillText(fit(l,W-P*2-(right?g.measureText(right).width+20:0)),P,y)}
    y+=(size[s]||21)+14}
  c.toBlob(async blob=>{
    const file=new File([blob],'kiroku-receipt.png',{type:'image/png'});
    try{
      if(navigator.canShare?.({files:[file]})&&/iPhone|iPad|Android/i.test(navigator.userAgent))await navigator.share({files:[file]});
      else{const u=URL.createObjectURL(blob),a=document.createElement('a');a.href=u;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)}
    }catch(e){if(e.name!=='AbortError'&&$('#rcmsg'))$('#rcmsg').textContent='The picture could not be saved. Try again.'}
  });
}
document.addEventListener('click',ev=>{
  const a=ev.target.closest('button')?.dataset.rc;if(!a)return;
  if(a==='show')showReceipt();
  if(a==='print'){$('#print').innerHTML=receiptHTML();window.print()}
  if(a==='image')receiptImage();
});
document.addEventListener('change',ev=>{
  const t=ev.target;
  if(t.id==='rsort'){receiptSort=t.value;showReceipt()}
  if(t.dataset.buydate!==undefined){const buys=[...(rec('books',ui.open)?.buys||[])],n=+t.dataset.buydate;buys[n]={...buys[n],date:t.value};setBook(ui.open,{buys})}
});
