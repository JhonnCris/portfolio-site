const guides={
 'ssk-laundry':['Select a returning customer under Customers, then Do Laundry.','Enter a weight, choose Wash, select Washer #1 and enter cash.','Save, update the order in Active Laundry, then check Sales.'],
 gymsystem:['Approve the pending payment in Payments, then check Reports.','Open Inventory and add a product.','Record a stock movement and check the balance.'],
 iskolink:['Search by program or provider.','Open a scholarship to review benefits, eligibility and documents.','Choose Track application, set a status and save changes.'],
 foodtrack:['Open the food search from the bottom bar.','Select a food and set a serving.','Log it and check the daily totals.'],
 agribuddy:['Move the soil sensor toward dry and wait for readings to settle.','Increase moisture above 35% to clear the dry state.','At 85% the green indicator and silent buzzer turn on.'],
 dormfinder:['Choose a school and distance.','Open Filters to set a rent limit.','Trace a campus walk or open full details to review a place.'],
 lakbaylink:['Search for a destination.','Explore the map or open a place.','Add a stop, then plan another day in My trips.']
}
let dispose
export function mount(box,id){
 dispose?.()
 const root=box.shadowRoot||box.attachShadow({mode:'open'})
 const steps=guides[id]
 const mobile=id==='foodtrack'
 const live={iskolink:'https://iskolink.onrender.com/',lakbaylink:'https://lakbaylink.ddnsfree.com/'}[id]
 root.innerHTML=`<link rel="stylesheet" href="/demo.css"><section><nav aria-label="Preview controls"><button>Guide</button><button>Reset</button><button>Fullscreen</button>${mobile?'':'<select aria-label="Preview width"><option value="100%">Fit</option><option value="390px">Mobile</option><option value="768px">Tablet</option><option value="1280px">Desktop</option></select>'}<a href="/work/${id}/">Case study</a>${live?'<a target="_blank" rel="noopener" href="'+live+'">Live site ↗</a>':''}<a href="/#work">Portfolio</a></nav><aside hidden><span></span><button>Next</button></aside><div class="stage"><div class="canvas"></div></div></section><dialog aria-label="System preview"></dialog>`
 const q=s=>root.querySelector(s),frame=q('section'),dialog=q('dialog'),canvas=q('.canvas')
 const [guide,reset,full]=root.querySelectorAll('nav button')
 let step=-1,timer
 function tour(n){
  step=n
  q('aside').hidden=n<0
  q('span').textContent=(n+1)+'/3 · '+steps[n]
  guide.textContent=n<0?'Guide':'End guide'
  q('aside button').textContent=n===2?'Finish':'Next'
 }
 guide.onclick=()=>tour(step<0?0:-1)
 q('aside button').onclick=()=>tour(step===2?-1:step+1)
 const size=()=>canvas.style.width=mobile?'min(100%,414px)':q('select').value
 size()
 if(!mobile)q('select').onchange=size
 function load(){
  tour(-1)
  const app=document.createElement('iframe')
  app.referrerPolicy='same-origin'
  app.title=id+' interactive preview'
  app.allow="geolocation 'none'; camera 'none'; microphone 'none'; payment 'none'"
  app.src='/apps/'+id+'/'
  clearTimeout(timer)
  const status=document.createElement('div')
  status.role='status'
  status.textContent='Loading preview…'
  const fail=()=>{status.textContent='Preview unavailable. Select Reset to try again.'}
  timer=setTimeout(fail,30000)
  app.onload=()=>{
   if(!app.isConnected)return
   clearTimeout(timer)
   const doc=app.contentDocument
   if(!doc?.body||!doc.URL.includes('/apps/'+id+'/')||/error response|not found/i.test(doc.title))return fail()
   status.remove()
  }
  canvas.replaceChildren(status,app)
 }
 reset.onclick=load
 // Moving a live iframe between DOM parents reloads it. Keep the frame
 // inside the same dialog in both inline and modal mode.
 dialog.append(frame)
 dialog.setAttribute('open','')
 load()
 function switchMode(expanded){
  dialog.close()
  dialog.classList.toggle('expanded',expanded)
  if(expanded)dialog.showModal()
  else dialog.show()
  full.textContent=expanded?'Exit fullscreen':'Fullscreen'
  full.focus({preventScroll:true})
 }
 full.onclick=()=>{
  if(dialog.classList.contains('expanded'))return history.back()
  history.pushState({preview:id},'','#preview')
  switchMode(true)
 }
 dialog.oncancel=e=>{e.preventDefault();history.back()}
 const navigate=()=>switchMode(history.state?.preview===id)
 window.addEventListener('popstate',navigate)
 dispose=()=>{clearTimeout(timer);window.removeEventListener('popstate',navigate);dialog.close();root.replaceChildren()}
}
