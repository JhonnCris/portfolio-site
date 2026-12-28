// Adapt the original public catalog markup to a tab-local collection.
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const travel=!!$('#explore-results-region'),query=$('[name=q]'),saved=new Set(),tracker=new Map(),trip=[],compare=new Set()
const nav=travel?$('#mobile-menu'):$('.account')
const modal=document.createElement('dialog'),notice=document.createElement('div')
modal.id='localDialog';notice.id='localNotice';notice.hidden=true;notice.role='status'
document.body.append(modal,notice)
function say(text='This action is unavailable in the public preview.'){
 const host=document.querySelector('dialog[open]')||document.body
 host.append(notice);notice.textContent=text;notice.hidden=false
 clearTimeout(say.timer);say.timer=setTimeout(()=>notice.hidden=true,3500)
}
function element(parent,tag,text,handler){
 const el=document.createElement(tag);el.textContent=text
 if(handler){el.type='button';el.onclick=handler}
 parent.append(el);return el
}
function openPanel(title){
 modal.replaceChildren()
 element(modal,'button','Close',()=>modal.close())
 element(modal,'h2',title)
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
const entries=all(travel?'#explore-results-region article':'.results article').map((card,i)=>{
 const title=card.querySelector(travel?'h2':'h3').innerText.trim()
 const a=card.querySelector(travel?'h2 a':'footer a')
 const slug=a.pathname.split('/').pop()
 const body=card.textContent.replace(/\s+/g,' ').trim()
 const date=body.match(/\d{4}-\d\d-\d\d/)?.[0]||'9999'
 const price=Number(body.match(/₱([0-9,]+)/)?.[1]?.replaceAll(',','')||0)
 const x={card,title,slug,body,date,price,i}
 a.onclick=e=>{e.preventDefault();details(x)}
 if(travel){
 const save=card.querySelector('[aria-label^="Save"]')
 if(save){x.save=save;save.onclick=()=>bookmark(x)}
 const toggle=[...card.querySelectorAll('button')].find(b=>b.innerText.includes('Compare'))
 if(toggle)toggle.onclick=()=>{
 if(compare.has(x))compare.delete(x)
 else if(compare.size<3)compare.add(x)
 else return say('Compare up to three places.')
 toggle.lastElementChild.textContent=compare.has(x)?'Remove':'Compare'
 if(compare.size>1){openPanel('Compare places');for(const p of compare){element(modal,'h3',p.title);element(modal,'p',p.body.split('Find reviews')[0]);element(modal,'p',p.price?'From ₱'+p.price:'Ask the establishment')}}
 }
 }else{
 x.save=element(card.querySelector('footer'),'button','Save',()=>bookmark(x));x.save.className='btn secondary'
 }
 return x
})
function bookmark(x){
 if(saved.has(x))saved.delete(x);else saved.add(x)
 const on=saved.has(x)
 if(travel){x.save?.setAttribute('aria-pressed',String(on));x.save?.querySelector('i')?.classList.toggle('ph-fill',on)}
 else x.save.textContent=on?'Saved':'Save'
 say(on?'Saved':'Removed from saved')
}
function library(items,title){
 openPanel(title)
 if(!items.size)element(modal,'p','No saved entries yet.')
 for(const x of items)element(modal,'button',x.title+(tracker.has(x)?' · '+tracker.get(x).status:''),()=>details(x))
}
function showTrip(){
 openPanel('My trips')
 element(modal,'h3','Day 1')
 if(!trip.length)element(modal,'p','Add places from Explore to plan your day.')
 trip.forEach((x,i)=>{
 element(modal,'p',(i+1)+'. '+x.title)
 if(i)element(modal,'button','Move up',()=>{trip.splice(i,1);trip.splice(i-1,0,x);showTrip()})
 element(modal,'button','Remove',()=>{trip.splice(i,1);showTrip()})
 })
}
function track(x){
 openPanel(x.title)
 const form=element(modal,'form','')
 form.className='tracker-fields'
 const data=tracker.get(x)||{}
 const date=element(element(form,'label','Application date'),'input','')
 date.type='date';date.max=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Manila'});date.value=data.date||''
 const status=element(element(form,'label','Application status'),'select','')
 for(const t of ['Interested','Preparing requirements','Submitted','Under review','Accepted','Rejected','Withdrawn'])status.add(new Option(t,t))
 status.value=data.status||'Interested'
 const notes=element(element(form,'label','Personal notes'),'textarea','')
 notes.maxLength=2000;notes.value=data.notes||''
 element(form,'button','Save changes').type='submit'
 form.onsubmit=e=>{e.preventDefault();tracker.set(x,{date:date.value,status:status.value,notes:notes.value});library(new Set(tracker.keys()),'Application tracker')}
}
function details(x){
 openPanel(x.title)
 const image=x.card.querySelector('img')
 if(image)modal.append(image.cloneNode())
 for(const p of x.card.querySelectorAll('p,small'))element(modal,'p',p.textContent.trim())
 element(modal,'button',saved.has(x)?'Remove from saved':'Save',()=>{bookmark(x);details(x)})
 if(travel){
 element(modal,'button','Add to trip',()=>{if(!trip.includes(x))trip.push(x);showTrip()})
 element(modal,'button','Map view',()=>{modal.close();openMap(x)})
 }else element(modal,'button','Track application',()=>track(x))
}
const suggestions=element(document.body,'datalist','')
suggestions.id='suggestions'
query.setAttribute('list','suggestions')
entries.forEach(x=>suggestions.append(new Option(x.title)))
let visible=entries
function search(){
 const terms=query.value.toLowerCase().trim().split(/\s+/)
 const group={}
 all('input[type=checkbox]:checked').forEach(c=>(group[c.name]??=[]).push(c.parentElement.textContent.trim().toLowerCase()))
 visible=entries.filter(x=>{
 const text=x.body.toLowerCase()
 if(!terms.every(t=>text.includes(t)))return false
 if(travel){
 const cat=$('#filter-cat'),area=$('#filter-area'),amount=+$('#filter-budget').value
 return (!cat.value||text.includes(cat.selectedOptions[0].textContent.toLowerCase()))&&(!area.value||text.includes(area.selectedOptions[0].textContent.toLowerCase()))&&(!amount||x.price&&x.price<amount)
 }
 const by=$('[name=by]').value
 if(!['provider','cycle'].every(k=>text.includes($('[name='+k+']').value.trim().toLowerCase())))return false
 return (!by||x.date<=by)&&Object.values(group).every(values=>values.some(v=>text.includes(v)))
 })
 entries.forEach(x=>x.card.hidden=!visible.includes(x))
 if(travel)$('h1 + span').textContent=visible.length+' destinations'
 else{
 $('.results h2').textContent='Search results ('+visible.length+')'
 const sort=$('[name=sort]').value
 visible.sort((a,b)=>sort==='deadline'?a.date.localeCompare(b.date):a.i-b.i)
 for(const x of visible)x.card.parentElement.append(x.card)
 }
}
query.oninput=search
document.addEventListener('submit',e=>{
 e.preventDefault()
 if(e.target.closest('#localDialog'))return
 if(travel)$('#contextual-filters').style.display='none'
 else $('#filters').close()
 search()
})
for(const a of all('a')){
 if(a.onclick||a.getAttribute('href')?.startsWith('#'))continue
 a.onclick=e=>{
 e.preventDefault()
 const path=a.pathname
 if(path==='/my-trips')return showTrip()
 if(path==='/saved')return library(saved,'Saved')
 if(path==='/'||path==='/explore'||path==='/search'){
 query.value=''
 all('form').forEach(f=>f.reset())
 const status=new URL(a.href).searchParams.get('status[]')
 if(status)for(const c of all('[name="status[]"]'))c.checked=c.value===status
 search();scrollTo(0,0);return
 }
 say()
 }
}
if(!travel){
 nav.replaceChildren()
 for(const text of ['Saved','Tracker']){
 const a=element(nav,'a',text);a.href='#'
 a.onclick=e=>{e.preventDefault();library(text==='Saved'?saved:new Set(tracker.keys()),text)}
 }
 $('[name=sort]').onchange=search
 const filters=$('#filters'),panel=$('#filter-panel'),anchor=panel.parentElement
 $('.filter-toggle').onclick=()=>{filters.append(panel);filters.showModal()}
 filters.onclose=()=>anchor.prepend(panel)
 for(const b of all('#filter-panel button[type=button]'))b.onclick=()=>filters.close()
 for(const option of all('[name=sort] option'))if(!['','deadline'].includes(option.value))option.disabled=true
}else{
 $('#currency-language-popover')?.remove()
 $('#place-previews')?.remove()
 const filters=$('#contextual-filters')
 filters.style.display='none'
 $('[aria-controls=contextual-filters]').onclick=()=>filters.style.display=filters.style.display==='none'?'block':'none'
 for(const b of all('#contextual-filters button[type=button]'))b.onclick=()=>{filters.reset();search();filters.style.display='none'}
 $('[aria-label="Clear search"]').onclick=()=>{query.value='';search()}
 $('[aria-haspopup=dialog]').onclick=()=>openMap()
 const menu=$('[aria-controls=mobile-menu]')||$('header button.grid')
 if(menu)menu.onclick=()=>nav.style.display=nav.style.display==='grid'?'none':'grid'
 for(const n of all('header nav')){const a=element(n,'a','Saved');a.href='#';a.onclick=e=>{e.preventDefault();library(saved,'Saved')}}
 for(const c of all('[name="amenities[]"],#filter-vibe')){c.disabled=true;c.title='Unavailable in this preview'}
}
for(const b of all('button[type=button]'))if(!b.onclick&&!b.closest('#destination-map'))b.onclick=()=>say()
search()
let map,layer,routeWorker,sequence=0
function openMap(chosen){
 const dialog=$('#destination-map')
 if(!dialog.open)dialog.showModal()
 const canvas=dialog.querySelector('[role=region]'),panel=dialog.querySelector('section:nth-of-type(2)')
 dialog.querySelector('button').onclick=()=>dialog.close()
 if(!map){
 canvas.nextElementSibling.remove()
 map=L.map(canvas).setView([7.07,125.62],12)
 L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(map)
 layer=L.layerGroup().addTo(map)
 }
 const category=dialog.querySelector('select'),picker=dialog.querySelectorAll('select')[1]
 category.innerHTML=$('#filter-cat').innerHTML
 category.value=$('#filter-cat').value
 category.onchange=()=>{$('#filter-cat').value=category.value;search();openMap()}
 picker.length=1
 panel.replaceChildren()
 layer.clearLayers()
 sequence++
 function select(x){
 sequence++;picker.value=x.slug
 if(map.route)map.removeLayer(map.route)
 panel.replaceChildren()
 element(panel,'h2',x.title)
 element(panel,'p',x.card.querySelectorAll('p')[1]?.textContent||'')
 element(panel,'button','View details',()=>details(x))
 element(panel,'button','Add to trip',()=>{if(!trip.includes(x))trip.push(x);showTrip()})
 const start=element(panel,'select','');start.setAttribute('aria-label','Starting point')
 entries.filter(y=>y!==x).forEach(y=>start.add(new Option(y.title,y.slug)))
 const status=element(panel,'p','');status.role='status'
 for(const mode of ['walking','driving'])element(panel,'button',mode==='walking'?'Walk':'Drive',()=>{
 const id=++sequence
 if(map.route)map.removeLayer(map.route)
 status.textContent='Finding route…'
 routeWorker??=new Worker('route-worker.js',{type:'module'})
 routeWorker.onerror=()=>status.textContent='Route unavailable.'
 routeWorker.onmessage=({data})=>{
 if(id!==sequence||data.id!==id)return
 const r=data.result
 if(data.error){status.textContent='Road network unavailable.';return}
 if(!r){status.textContent='No route available for this pair.';return}
 if(map.route)map.removeLayer(map.route)
 map.route=L.polyline(r.path,{color:'#235e4c'}).addTo(map)
 map.fitBounds(map.route.getBounds())
 status.textContent=(r.meters/1000).toFixed(1)+' km · '+Math.ceil(r.seconds/60)+' min · OpenStreetMap '+r.date
 }
 routeWorker.postMessage({origin:coords[start.value],destination:coords[x.slug],mode,asset:'roads.bin',id})
 })
 map.panTo(coords[x.slug])
 }
 if(map.route)map.removeLayer(map.route)
 for(const x of visible){
 picker.add(new Option(x.title,x.slug))
 L.marker(coords[x.slug],{title:x.title,icon:L.divIcon({className:'lakbay-pin',html:'●',iconSize:[34,34],iconAnchor:[17,17]})}).addTo(layer).on('click',()=>select(x))
 }
 picker.onchange=()=>picker.value?select(entries.find(x=>x.slug===picker.value)):openMap()
 map.invalidateSize()
 if(visible.length)map.fitBounds(visible.map(x=>coords[x.slug]),{maxZoom:15})
 element(panel,'p',visible.length?'Select a place':'No matches')
 if(chosen)select(chosen)
}
