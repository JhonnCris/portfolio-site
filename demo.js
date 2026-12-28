const scenarios={
 'ssk-laundry':['SSK Laundry Hub','#053827','Choose a customer and service.|Change the load count and payment status.|Review the amount and save a sample order.',laundry],
 gymsystem:['WeDumbell','#181818','Select a member and plan.|Submit a payment for review.|Approve it and check membership status.',laundry],
 iskolink:['IskoLink','#224e91','Search by scholarship name or level.|Review eligibility and save a program.|Switch to saved opportunities.',scholarships],
 foodtrack:['FoodTrack','#206144','Pick a food photo for a simulated scan.|Confirm the result and serving size.|Log the meal, then try deleting and restoring it.',food],
 agribuddy:['AgriBuddy','#334535','Slide moisture below 25%.|Raise it to 35% to clear the dry state.|Reach 85% to trigger the buzzer indicator.',sensors],
 dormfinder:['DormFinder','#21574c','Choose a Davao campus.|Adjust radius and rent.|Select a pin or listing to see the estimated walk.',mapView],
 lakbaylink:['LakbayLink','#285782','Filter destinations by category.|Select a map pin or a stop.|Add two stops to review your day.',mapView]
}
const select=(label,items)=>`<label>${label}<select>${items.map(x=>'<option>'+x+'</option>').join('')}</select></label>`
const buttons=items=>items.map(s=>'<button>'+s+'</button>').join('')
let dispose,leaflet
export function mount(box,id){
 dispose?.()
 const root=box.shadowRoot||box.attachShadow({mode:'open'})
 const [title,color,hints,render]=scenarios[id]
 const steps=hints.split('|')
 root.innerHTML=`<link rel="stylesheet" href="/demo.css"><div id="frame" style="--color:${color}"><header><strong>${title}</strong>Sample data</header><nav aria-label="Preview controls">${buttons(['Guide','Reset','Fullscreen'])}</nav><div id="guide" hidden><span></span><button>Next</button></div><div id="body"></div></div><dialog aria-label="${title} fullscreen"></dialog>`
 const q=s=>root.querySelector(s),frame=q('#frame'),dialog=q('dialog'),body=q('#body')
 const [guide,reset,full]=root.querySelectorAll('nav button')
 let step=-1,cleanup
 function tour(n){
  step=n
  q('#guide').hidden=n<0
  q('#guide span').textContent=(n+1)+'/3 · '+steps[n]
  guide.textContent=n<0?'Guide':'End guide'
  q('#guide button').textContent=n===2?'Finish':'Next'
 }
 guide.onclick=()=>tour(step<0?0:-1)
 q('#guide button').onclick=()=>tour(step===2?-1:step+1)
 reset.onclick=()=>{
  cleanup?.()
  tour(-1)
  body.replaceChildren()
  cleanup=render(body,id)
 }
 reset.onclick()
 function close(){
  if(!dialog.open)return
  dialog.close()
  root.insertBefore(frame,dialog)
  full.textContent='Fullscreen'
  full.focus()
 }
 function openPreview(){
  if(dialog.open){history.back();return}
  if(history.state?.preview!==id)history.pushState({preview:id},'','#preview')
  dialog.append(frame)
  full.textContent='Exit fullscreen'
  dialog.showModal()
  full.focus()
 }
 full.onclick=openPreview
 const navigate=()=>history.state?.preview===id&&!dialog.open?openPreview():close()
 dialog.oncancel=e=>{e.preventDefault();history.back()}
 window.addEventListener('popstate',navigate)
 dispose=()=>{cleanup?.();window.removeEventListener('popstate',navigate)}
}
function laundry(el,id){
 const gym=id==='gymsystem'
 const rates=gym?[900,2350]:[180,100,80]
 el.innerHTML=`<h3>${gym?'Membership payment':'Record transaction'}</h3><div class="grid">${select(gym?'Member':'Customer',['Sam D.','Kai R.','Alex M.'])+select(gym?'Plan':'Service',gym?['30 days','90 days']:['Wash, dry & fold','Wash','Dry'])}${gym?'':'<label>Loads<input type="number" value="1" min="1" max="10" required></label>'+select('Payment',['Paid','Unpaid'])}</div><p role="status"></p><button class="primary"></button> <button hidden>Edit</button><ol></ol>`
 const fields=[...el.querySelectorAll('input,select')], [who,service,qty,payment]=fields
 const [go,edit]=el.querySelectorAll('button'),msg=el.querySelector('p')
 let review=false
 function update(){
  const valid=gym||qty.validity.valid
  const amount=rates[service.selectedIndex]*(gym?1:qty.valueAsNumber)
  go.disabled=!valid
  go.textContent=gym?(review?'Approve payment':'Submit for review'):(review?'Save transaction':'Review transaction')
  edit.hidden=!review
  fields.forEach(f=>f.disabled=review)
  msg.textContent=valid?(review?(gym?'Pending approval · ':'Review · '):'')+who.value+' · '+service.value+(gym?'':' × '+qty.value+' · '+payment.value)+' · ₱'+amount:'Enter 1 to 10 whole loads.'
 }
 el.oninput=update
 edit.onclick=()=>{review=false;update()}
 go.onclick=()=>{
  if(review){
   const row=document.createElement('li')
   row.textContent=(gym?'Active · ':'Saved · ')+msg.textContent.split(' · ').slice(1).join(' · ')
   el.querySelector('ol').prepend(row)
   if(gym){go.hidden=true;edit.textContent='New payment';edit.onclick=()=>{go.hidden=false;review=false;update()};msg.textContent='Approved · Membership active';return}
  }
  review=!review;update()
 }
 update()
 return ()=>el.oninput=null
}
function scholarships(el){
 const data=[['City STEM Grant','College','Science or engineering majors with a current enrollment certificate.'],['Community Scholars','Senior high','Grade 11 students with a school endorsement.'],['Learning Fund','College','First-year students with proof of enrollment.']]
 const saved=new Set()
 el.innerHTML='<label>Search scholarships<input type="search"></label>'+select('Level',['All levels','College','Senior high'])+'<label><input type="checkbox"> Saved only</label><div aria-live="polite"></div>'
 const [search,level,only]=el.querySelectorAll('input,select'),list=el.querySelector('div')
 function filter(){
  list.replaceChildren()
  for(const [name,type,rule] of data){
   if(!name.toLowerCase().includes(search.value.trim().toLowerCase())||(level.selectedIndex&&type!==level.value)||(only.checked&&!saved.has(name)))continue
   const item=document.createElement('details')
   item.innerHTML='<summary>'+name+' · '+type+'</summary><p>Eligibility · '+rule+'</p>'+buttons([saved.has(name)?'Remove':'Save'])
   const b=item.querySelector('button')
   b.onclick=()=>{if(saved.has(name))saved.delete(name);else saved.add(name);b.textContent=saved.has(name)?'Remove':'Save';if(only.checked)filter()}
   list.append(item)
  }
  if(!list.children.length)list.textContent='No matches. Clear search or change filters.'
 }
 el.oninput=filter;filter()
 return ()=>el.oninput=null
}
function food(el){
 const dishes=['Chicken adobo','Banana','Cooked rice'], kcal=[240,105,205]
 el.innerHTML='<h3>Daily log</h3><div class="photos">'+dishes.map(s=>'<button><img alt="" src="/assets/'+s.toLowerCase().replace(' ','_')+'.webp">'+s+'</button>').join('')+'</div><p>Simulated scan · choose a photo</p>'+select('Confirm food',dishes)+'<label>Servings<input type="number" min="0.5" max="10" step="0.5" value="1" required></label><button class="primary"></button><ul></ul><strong role="status"></strong>'
 const choice=el.querySelector('select'),qty=el.querySelector('input'),add=el.querySelector('.primary'),log=[]
 let amount
 function update(){
  amount=Math.round(kcal[choice.selectedIndex]*qty.valueAsNumber)
  add.disabled=!qty.validity.valid
  add.textContent=add.disabled?'Use ½ to 10 servings':'Add '+amount+' kcal'
  el.querySelector('strong').textContent='Today · '+log.reduce((s,m)=>s+(m.deleted?0:m.amount),0)+' kcal (sample values)'
 }
 el.querySelectorAll('.photos button').forEach((b,i)=>b.onclick=()=>{choice.selectedIndex=i;el.querySelector('p').textContent='Simulated result · '+dishes[i];update()})
 add.onclick=()=>{
  const meal={amount},li=document.createElement('li'),b=document.createElement('button')
  log.push(meal);li.textContent=choice.value+' × '+qty.value+' · '+amount+' kcal '
  b.textContent='Delete';b.onclick=()=>{meal.deleted=!meal.deleted;b.textContent=meal.deleted?'Restore':'Delete';update()}
  li.append(b);el.querySelector('ul').append(li);update()
 }
 el.oninput=update;update()
 return ()=>el.oninput=null
}
function sensors(el){
 el.innerHTML='<div class="screen" role="status"></div>'+['Soil moisture %','Temperature °C','Humidity %','Light lx'].map((s,i)=>'<label>'+s+'<input type="range" max="'+[100,50,100,20000][i]+'" value="'+[48,29,62,800][i]+'"></label>').join('')+'<p>Green signals very moist soil and activates the buzzer (silent here). Nutrient accuracy is unverified.</p>'
 let mode=1
 function read(){
  const [m,t,h,l]=[...el.querySelectorAll('input')].map(x=>+x.value)
  mode=m<25?0:m>=85?2:mode===0&&m<35?0:mode===2&&m>=75?2:1
  el.firstChild.textContent='SOIL '+m+'% · '+['DRY / RED','MODERATE / YELLOW','MOIST / GREEN'][mode]+'\n'+t+'°C · RH '+h+'% · '+l+' lx\nBUZZER '+(mode===2?'ON':'OFF')
 }
 el.oninput=read;read()
 return ()=>el.oninput=null
}
function mapView(el,id){
 const dorm=id==='dormfinder'
 const origins=[['UM Matina',7.066,125.594],['Ateneo de Davao',7.072,125.613],['USeP Obrero',7.086,125.616]]
 const places=dorm?[['Acacia bedspace',7.064,125.595,2500],['South dorm',7.069,125.6,4500],['River boarding house',7.073,125.61,3200],['East dorm',7.077,125.615,5200],['Garden bedspace',7.085,125.613,2800]]:[['People’s Park',7.071,125.608,'Outdoors','City park and sculptures'],['Museo Dabawenyo',7.062,125.61,'Culture','Local history exhibits'],['San Pedro Cathedral',7.065,125.61,'Culture','Historic city landmark'],['Roxas Night Market',7.072,125.615,'Food','Evening food stalls']]
 el.innerHTML=(dorm?'<div class="grid">'+select('Campus',origins.map(o=>o[0]))+select('Radius',['2 km','1 km','0.5 km','5 km'])+select('Monthly budget',['6000 PHP','4000 PHP','3000 PHP'])+'</div>':select('Category',['All stops','Culture','Food','Outdoors']))+'<p>'+(dorm?'Fictional listings · approximate campus centers':'Start at City Hall · sample day trip')+'</p><div class="map">Loading map…</div><div class="pins"></div><div role="status"></div><ol></ol>'
 const [first,radius,budget]=el.querySelectorAll('select'),canvas=el.querySelector('.map'),list=el.querySelector('.pins'),detail=el.querySelector('[role]'),trip=new Set()
 let map,group,resize,origin,selected
 function show(p){
  selected=p
  const [name,lat,lng,value,about]=p
  const km=distance(p)*1.25
  detail.innerHTML='<h3>'+name+'</h3>'+(dorm?'₱'+value+'/month · ~'+km.toFixed(2)+' km · '+Math.ceil(km*12)+' min walking (estimate, no road routing)':about+' '+buttons([trip.has(name)?'Remove stop':'Add stop']))
  if(!dorm)detail.querySelector('button').onclick=()=>{
   if(trip.has(name))trip.delete(name);else trip.add(name)
   el.querySelector('ol').innerHTML=[...trip].map(x=>'<li>'+x+'</li>').join('')
   show(p)
  }
  map?.panTo([lat,lng])
 }
 function distance(p){return Math.hypot((origin[1]-p[1])*111,(origin[2]-p[2])*110)}
 function filter(){
  origin=dorm?origins[first.selectedIndex]:['City Hall',7.064,125.608]
  const found=places.filter(p=>dorm?distance(p)<=parseFloat(radius.value)&&p[3]<=parseInt(budget.value):!first.selectedIndex||first.value===p[3])
  list.replaceChildren();detail.textContent=found.length?'Select a marker or name.':'No matches. Try a larger radius or budget.'
  group?.clearLayers()
  function pin(p,i){
   if(!map)return
   const icon=L.divIcon({className:i?'pin':'pin start',html:String(i||'S'),iconSize:[28,28]})
   const marker=L.marker([p[1],p[2]],{icon,title:p[0],alt:p[0]}).addTo(group).bindTooltip(p[0])
   marker.getElement().setAttribute('aria-label',(i||'S')+' · '+p[0])
   if(i)marker.on('click',()=>show(p))
  }
  pin(origin,0)
  found.forEach((p,i)=>{pin(p,i+1);const b=document.createElement('button');b.textContent=(i+1)+' · '+p[0];b.onclick=()=>show(p);list.append(b)})
  if(!found.includes(selected))selected=null
  if(map)map.fitBounds([origin,...found].map(p=>[p[1],p[2]]),{padding:[28,28],maxZoom:16,animate:false})
  if(selected)show(selected)
 }
 first.onchange=filter
 if(dorm)radius.onchange=budget.onchange=filter
 filter()
 const css=document.createElement('link')
 css.rel='stylesheet';css.href='/leaflet.css';el.prepend(css)
 leaflet??=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/leaflet.js';s.onload=resolve;s.onerror=reject;document.head.append(s)})
 leaflet.then(()=>{
  if(!canvas.isConnected)return
  canvas.replaceChildren()
  map=L.map(canvas,{scrollWheelZoom:false}).setView([7.07,125.61],14)
  group=L.layerGroup().addTo(map)
  const tiles=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map)
  tiles.once('tileerror',()=>{el.querySelector('p').append(' · Some map tiles unavailable. Use the names below.')})
  resize=new ResizeObserver(()=>map.invalidateSize());resize.observe(canvas)
  filter()
 }).catch(error=>{console.error(error);canvas.textContent='Map unavailable. Choose a location below.'})
 return ()=>{resize?.disconnect();map?.remove()}
}





