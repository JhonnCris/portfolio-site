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
 modal.className=''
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
 const sections=catalogDetails[slug]||{}
 const x={card,title,slug,body,date,price,i,sections,searchable:(body+' '+Object.values(sections).flat().map(row=>row[1]).join(' ')).toLowerCase()}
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
const days=[trip]
function addToTrip(x){
 if(days.length===1){
  if(!days[0].includes(x)&&days[0].length<30)days[0].push(x)
  else if(!days[0].includes(x))return say('Day 1 is full. Add another day in My trips.')
  return showTrip()
 }
 openPanel('Add '+x.title+' to a day')
 days.forEach((items,i)=>{
  const present=items.includes(x)
  const choice=element(modal,'button','Day '+(i+1)+(present?' · Already added':items.length>=30?' · Full':''),()=>{items.push(x);showTrip()})
  choice.disabled=present||items.length>=30
 })
}
function showTrip(){
 openPanel('My trips')
 modal.className='itinerary'
 const total=element(modal,'p','')
 let cost=0
 days.forEach((items,index)=>{
  const day=element(modal,'section','')
  day.className='rounded-xl border border-border-subtle bg-canvas p-4'
  const head=element(day,'h3','Day '+(index+1))
  head.className='font-serif text-base font-medium text-ink'
  if(days.length>1)element(day,'button','Remove day',()=>{days.splice(index,1);showTrip()})
  if(!items.length)element(day,'p','Add a destination or a custom stop.')
  items.forEach((x,i)=>{
   const row=element(day,'div','')
   row.className='stop'
   cost+=x.price||0
   element(row,'strong',(i+1)+'. '+x.title+(x.price?' · ₱'+x.price.toLocaleString('en-PH'):''))
   if(x.slug)element(row,'button','Map',()=>{modal.close();openMap(x)})
   for(const delta of [-1,1]){
    const next=i+delta
    if(items[next])element(row,'button',delta===1?'Move down':'Move up',()=>{
     items.splice(i,1);items.splice(next,0,x);showTrip()
    })
   }
   element(row,'button','Remove',()=>{items.splice(i,1);showTrip()})
  })
  if(items.length>=30){element(day,'p','30 stops · Day full');return}
  const pick=element(day,'select','')
  pick.setAttribute('aria-label','Add destination to day '+(index+1))
  pick.add(new Option('Add destination…',''))
  entries.filter(x=>!items.includes(x)).forEach(x=>pick.add(new Option(x.title,x.slug)))
  pick.onchange=()=>{if(pick.value){items.push(entries.find(x=>x.slug===pick.value));showTrip()}}
  const form=element(day,'form','')
  const title=element(form,'input',''),price=element(form,'input','')
  title.placeholder='Custom stop';title.required=true;title.maxLength=160
  price.placeholder='Cost (PHP)';price.type='number';price.step='.01';price.min=0;price.max=10000000
  for(const input of [title,price])input.setAttribute('aria-label',input.placeholder)
  element(form,'button','Add stop').type='submit'
  form.onsubmit=e=>{e.preventDefault();if(!title.value.trim())return say('Enter a stop name.');items.push({title:title.value.trim(),price:Number(price.value)});showTrip()}
 })
 total.textContent='Estimated cost · ₱'+cost.toLocaleString('en-PH',{maximumFractionDigits:2})+' excluding unpriced stops'
 if(days.length<30)element(modal,'button','Add day',()=>{days.push([]);showTrip();modal.scrollTop=modal.scrollHeight})
}
const states=['Interested','Preparing requirements','Submitted','Under review','Accepted','Rejected','Withdrawn']
function planner(){
 openPanel('Application tracker')
 modal.className='planner stack'
 element(modal,'p','Updates here never submit an application.').className='muted'
 const bar=element(modal,'div','')
 bar.className='tracker-filter'
 const term=element(bar,'input','')
 term.placeholder='Search scholarships';term.setAttribute('aria-label','Search tracker')
 const filter=element(bar,'select',''),sort=element(bar,'select','')
 filter.setAttribute('aria-label','Application status');sort.setAttribute('aria-label','Sort tracker')
 filter.add(new Option('All statuses',''))
 for(const state of states)filter.add(new Option(state,state))
 for(const key of ['Last updated','Deadline','Scholarship','Status','Application date'])sort.add(new Option(key,key))
 const box=element(modal,'div','')
 box.style.overflow='auto'
 function render(){
  box.replaceChildren()
  const rows=[...tracker].reverse().filter(([x,t])=>(!filter.value||t.status===filter.value)&&x.title.toLowerCase().includes(term.value.toLowerCase().trim()))
  const value=([x,t])=>({'Deadline':x.date,'Scholarship':x.title,'Status':t.status,'Application date':t.date}[sort.value]||'')
  rows.sort((a,b)=>value(a).localeCompare(value(b)))
  if(!rows.length)return element(box,'p',tracker.size?'No records match these filters.':'Open a scholarship and select Track application.')
  const table=element(box,'table','')
  table.className='applications'
  const columns=['Scholarship','Deadline','Applied','Status','Notes','Actions']
  const head=table.createTHead().insertRow()
  for(const column of columns)element(head,'th',column)
  const tbody=table.createTBody()
  for(const [x,t] of rows){
   const row=tbody.insertRow()
   const name=element(row,'th',x.title)
   name.scope='row'
   const values=[x.date==='9999'?'Not set':x.date,t.date||'Not set',t.status,t.notes||'—','']
   values.forEach((v,i)=>{const cell=row.insertCell();cell.dataset.col=columns[i+1];cell.textContent=v})
   const actions=row.lastElementChild
   element(actions,'button','Edit',()=>track(x))
   element(actions,'button','Remove',()=>{tracker.delete(x);render()})
  }
 }
 term.oninput=filter.onchange=sort.onchange=render
 render()
}

function track(x){
 openPanel(x.title)
 const form=element(modal,'form','')
 form.className='tracker-fields'
 const data=tracker.get(x)||{}
 const date=element(element(form,'label','Application date'),'input','')
 date.type='date';date.max=new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Manila'});date.value=data.date||''
 const status=element(element(form,'label','Application status'),'select','')
 for(const t of states)status.add(new Option(t,t))
 status.value=data.status||'Interested'
 const notes=element(element(form,'label','Personal notes'),'textarea','')
 notes.maxLength=2000;notes.value=data.notes||''
 element(form,'button','Save changes').type='submit'
 form.onsubmit=e=>{e.preventDefault();tracker.delete(x);tracker.set(x,{date:date.value,status:status.value,notes:notes.value});planner()}
}
function details(x){
 openPanel(x.title)
 const image=x.card.querySelector('img')
 if(image)modal.append(image.cloneNode())
 const actions=element(modal,'div','')
 actions.className='detail-actions'
 element(actions,'button',saved.has(x)?'Remove from saved':'Save',()=>{bookmark(x);details(x)})
 if(travel){
 element(actions,'button','Add to trip',()=>addToTrip(x))
 element(actions,'button','Map view',()=>{modal.close();openMap(x)})
 }else element(actions,'button','Track application',()=>track(x))
 for(const [heading,items] of Object.entries(x.sections)){
 const block=element(modal,'section','')
 element(block,'h3',heading)
 for(const [tag,value] of items)element(block,tag==='DT'?'strong':'p',value)
 }
}
const suggestions=element(document.body,'datalist','')
suggestions.id='suggestions'
query.setAttribute('list','suggestions')
entries.forEach(x=>suggestions.append(new Option(x.title)))
let visible=entries
function search(){
 const phrase=query.value.toLowerCase().trim()
 const terms=phrase.split(/\s+/)
 const group={}
 all('input[type=checkbox]:checked').forEach(c=>(group[c.name]??=[]).push(c.parentElement.textContent.trim().toLowerCase()))
 visible=entries.filter(x=>{
 const text=x.searchable
 if(travel&&!terms.every(t=>text.includes(t)))return false
 if(travel){
 const cat=$('#filter-cat'),area=$('#filter-area'),amount=+$('#filter-budget').value
 const features=(x.sections['Facilities & amenities']||[]).map(row=>row[1])
 if(!all('[name="amenities[]"]:checked').every(c=>features.includes(({wifi:'Wi-Fi',pool:'Swimming pool',parking:'Parking',accessible:'Accessible'})[c.value]+'\nAvailable')))return false
 return (!cat.value||text.includes(cat.selectedOptions[0].textContent.toLowerCase()))&&(!area.value||text.includes(area.selectedOptions[0].textContent.toLowerCase()))&&(!amount||x.price&&x.price<amount)
 }
 const by=$('[name=by]').value
 const provider=x.card.querySelector('p.muted')?.textContent.trim().toLowerCase()||''
 const cycle=x.sections.Program?.[0]?.[1].split('·').slice(1).join(' ').trim().toLowerCase()||''
 const fields=[x.title,provider,...['IskoLink summary','Eligibility'].flatMap(k=>(x.sections[k]||[]).map(row=>row[1]))]
 const alias=phrase.match(/^(.+?)\s+scholarships?$/)
 if(!fields.join(' ').toLowerCase().includes(phrase)&&!(alias&&provider.includes(alias[1])))return false
 if(!provider.includes($('[name=provider]').value.trim().toLowerCase())||!cycle.includes($('[name=cycle]').value.trim().toLowerCase()))return false
 return (!by||x.date<=by)&&Object.values(group).every(values=>values.some(v=>text.includes(v)))
 })
 entries.forEach(x=>x.card.hidden=!visible.includes(x))
 if(travel)$('h1 + span').textContent=visible.length+' destinations'
 else{
 $('.results h2').textContent='Search results ('+visible.length+')'
 const sort=$('[name=sort]').value
 const titleMatch=x=>Number(x.title.toLowerCase().includes(phrase))
 visible.sort((a,b)=>sort==='deadline'?a.date.localeCompare(b.date):sort==='relevance'?titleMatch(b)-titleMatch(a)||a.i-b.i:a.i-b.i)
 for(const x of visible)x.card.parentElement.append(x.card)
 }
}
query.oninput=search
if(travel)for(const c of all('#contextual-filters select,#contextual-filters input'))c.onchange=search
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
 a.onclick=e=>{e.preventDefault();text==='Saved'?library(saved,text):planner()}
 }
 $('[name=sort]').onchange=search
 const filters=$('#filters'),panel=$('#filter-panel'),anchor=panel.parentElement
 $('.filter-toggle').onclick=()=>{filters.append(panel);filters.showModal()}
 filters.onclose=()=>anchor.prepend(panel)
 for(const b of all('#filter-panel button[type=button]'))b.onclick=()=>filters.close()
 for(const option of all('[name=sort] option'))if(!['','deadline','relevance'].includes(option.value))option.disabled=true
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
 for(const c of all('#filter-vibe')){c.disabled=true;c.title='Unavailable in this preview'}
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
 element(panel,'button','Add to trip',()=>addToTrip(x))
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
