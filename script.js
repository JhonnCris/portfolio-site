const $=s=>document.querySelector(s)
$('#toggle').onclick=e=>{
 const open=$('nav').classList.toggle('open')
 e.currentTarget.setAttribute('aria-expanded',open)
 e.currentTarget.textContent=open?'Close':'Menu'
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('nav.open')){$('#toggle').click();$('#toggle').focus()}})
const box=$('.demo')
let observer
async function loadDemo(id){
 const mod=await import('/demo.js')
 if(box.dataset.id===id)mod.mount(box,id)
}
function showDemo(id){
 box.dataset.id=id
 box.textContent='Loading preview…'
 loadDemo(id).catch(()=>{box.innerHTML='<button>Retry preview</button>';box.firstChild.onclick=()=>showDemo(id)})
}
if(box){
 observer=new IntersectionObserver(entries=>{if(entries.some(x=>x.isIntersecting)){observer.disconnect();showDemo(box.dataset.id)}},{rootMargin:'160px'})
 observer.observe(box)
}
let context
async function projects(){return context??=await fetch('/context.json').then(r=>r.json())}
document.querySelectorAll('.choices button').forEach((b,i)=>b.onclick=()=>{
 observer.disconnect()
 document.querySelectorAll('.choices button').forEach((el,j)=>{el.setAttribute('aria-pressed',i===j);$('#result').children[j].hidden=i!==j})
 if(box.dataset.id!==b.dataset.project||!box.shadowRoot)showDemo(b.dataset.project)
 if(innerWidth<=800)$('#result').scrollIntoView()
})
if($('#filter'))$('#filter').onchange=e=>document.querySelectorAll('article').forEach(el=>el.hidden=!!e.target.value&&!el.dataset.stack.split('|').includes(e.target.value))
const photo=$('#photo')
let moveSlide
document.querySelectorAll('.slides').forEach(deck=>{
 const thumbs=[...deck.querySelectorAll('.reel button')]
 const main=deck.querySelector('.expand img')
 const [prev,next]=deck.querySelectorAll('.slidebar button')
 let current=0
 function show(n){
  current=(n+thumbs.length)%thumbs.length
  const image=thumbs[current].firstChild
  thumbs.forEach((b,i)=>b.setAttribute('aria-pressed',i===current))
  for(const target of [main,$('#photo img')]){
   target.src=image.getAttribute('src')
   target.alt=image.alt
  }
  deck.querySelector('.slidebar span').textContent=(current+1)+' / '+thumbs.length+' · '+image.alt
 }
 thumbs.forEach((b,i)=>b.onclick=()=>show(i))
 prev.onclick=()=>show(current-1)
 next.onclick=()=>show(current+1)
 deck.querySelector('.expand').onclick=()=>{
  moveSlide=delta=>show(current+delta)
  show(current)
  photo.showModal()
 }
 slideEvents(deck,delta=>show(current+delta))
})
function slideEvents(el,move){
 let start
 el.addEventListener('keydown',e=>{
  if(['ArrowRight','ArrowLeft'].includes(e.key)){e.preventDefault();move(e.key==='ArrowRight'?1:-1)}
 })
 el.addEventListener('touchstart',e=>{start=e.touches.length===1?e.touches[0]:null},{passive:true})
 el.addEventListener('touchend',e=>{
  if(!start)return
  const end=e.changedTouches[0],dx=end.clientX-start.clientX
  if(Math.abs(dx)>Math.max(55,Math.abs(end.clientY-start.clientY)))move(dx<0?1:-1)
  start=null
 })
}
slideEvents(photo,n=>moveSlide(n))
const [closePhoto,previousPhoto,nextPhoto]=photo.querySelectorAll('button')
closePhoto.onclick=()=>photo.close()
previousPhoto.onclick=()=>moveSlide(-1)
nextPhoto.onclick=()=>moveSlide(1)
const form=$('form')
if(form){
 const params=new URLSearchParams(location.search)
 const field=form.elements.Project
 if(params.has('project'))projects().then(ps=>{
  const p=ps.find(p=>p.id===params.get('project'))
  if(p&&!field.value)field.value=(params.has('need')?p.need+' ':'')+'I’d like a system similar to '+p.short+'. '
 })
 const send=form.querySelector('.cta'), notice=$('#notice')
 send.disabled=false
 form.oninput=()=>{send.disabled=false;notice.textContent='';$('#draft').hidden=true;field.setCustomValidity('')}
 $("#preview").onclick=e=>{
  if(!form.reportValidity())return
  if(!field.value.trim()){field.setCustomValidity('Describe a task or project.');field.reportValidity();return}
  const value=[...new FormData(form)].filter(([k,v])=>k!=='_honey'&&v.trim()).map(([k,v])=>k+': '+v).join('\n')
  $('#draft textarea').value=value
  $('#draft').hidden=false
  $('#draft p').textContent=''
  if($('#mail')){$('#draft a').hidden=false;$('#draft a').href=$('#mail').href+'?subject=Project%20inquiry&body='+encodeURIComponent(value)}
  $('#draft textarea').focus()
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(send.disabled||form.elements._honey.value)return
  if(!field.value.trim()){notice.textContent='Please enter your project details.';return}
  const {Email,Name,...details}=Object.fromEntries(new FormData(form))
  const controls=[...form.elements]
  controls.forEach(c=>c.disabled=true)
  notice.textContent='Sending your inquiry…'
  let accepted=false
  try{
   const response=await fetch(form.dataset.endpoint,{
    method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},
    body:JSON.stringify({name:Name,email:Email,_subject:'Portfolio project inquiry',...details}),
    signal:AbortSignal.timeout(20000)
   })
   const result=await response.json()
   accepted=response.ok&&String(result.success)==='true'
   if(!accepted)throw Error()
   notice.textContent='Thanks, '+Name.trim()+'. Your inquiry was accepted for delivery. I’ll reply to '+Email+'.'
   form.reset()
   $('#draft').hidden=true
  }catch{
   notice.textContent='Delivery could not be confirmed. Your details are still here. Try again or use Preview draft to send by email.'
  }finally{
   controls.forEach(c=>c.disabled=false)
   send.disabled=accepted
  }
 }
 $('#draft button').onclick=async()=>{
  try{await navigator.clipboard.writeText($('#draft textarea').value);$('#draft p').textContent='Copied. Paste into your message to send.'}
  catch{$('#draft textarea').select();$('#draft p').textContent='Select Copy on your device.'}
 }
}

