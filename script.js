const $=s=>document.querySelector(s)
$('#toggle').onclick=e=>{
 const open=$('nav').classList.toggle('open')
 e.currentTarget.setAttribute('aria-expanded',open)
 e.currentTarget.textContent=open?'Close':'Menu'
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('nav.open')){$('#toggle').click();$('#toggle').focus()}})
if($('#pay')){
 let count=2
 const steps=[...document.querySelectorAll('.step button')]
 function update(){
  $('output').value=count
  $('.total strong').textContent='₱'+count*180
  steps[0].disabled=count===1
  steps[1].disabled=count===9
 }
 steps.forEach((b,i)=>b.onclick=()=>{count+=i?1:-1;update()})
 $('#pay').onclick=e=>{
  const paid=e.target.textContent.startsWith('Record')
  if(paid)steps.forEach(b=>b.disabled=true)
  else{count=2;update()}
  $('.total').firstChild.textContent=paid?'Paid':'Total due'
  e.target.textContent=paid?'Payment recorded · Reset':'Record sample payment →'
 }
}
const box=$('.demo')
let observer
async function loadDemo(id){
 const mod=await import('/demo.js')
 if(box.dataset.id===id)mod.mount(box,id)
}
function showDemo(id){
 box.dataset.id=id
 box.textContent='Loading sample…'
 loadDemo(id).catch(()=>{box.innerHTML='<button>Retry preview</button>';box.firstChild.onclick=()=>showDemo(id)})
}
if(box){
 observer=new IntersectionObserver(entries=>{if(entries.some(x=>x.isIntersecting)){observer.disconnect();showDemo(box.dataset.id)}},{rootMargin:'160px'})
 observer.observe(box)
}
let context
async function projects(){return context??=await fetch('/context.json').then(r=>r.json())}
document.querySelectorAll('.choices button').forEach((b,i)=>b.onclick=async()=>{
 const data=await projects()
 observer.disconnect()
 document.querySelectorAll('.choices button').forEach((el,j)=>{el.setAttribute('aria-pressed',i===j);$('#result').children[j].hidden=i!==j})
 showDemo(data[i].id)
 if(innerWidth<=800)$('#result').scrollIntoView()
})
if($('#filter'))$('#filter').onchange=e=>document.querySelectorAll('article').forEach(el=>el.hidden=!!e.target.value&&!el.dataset.stack.split('|').includes(e.target.value))
const photo=$('#photo')
document.querySelectorAll('.gallery button').forEach(b=>b.onclick=()=>{
 $('#photo img').src=b.firstChild.src
 $('#photo img').alt=b.firstChild.alt
 photo.showModal()
})
$('#photo button').onclick=()=>photo.close()
const form=$('form')
if(form){
 const params=new URLSearchParams(location.search)
 const field=form.elements.Project
 if(params.has('project'))projects().then(ps=>{
  const p=ps.find(p=>p.id===params.get('project'))
  if(p&&!field.value)field.value=(params.has('need')?p.need+' ':'')+'I’d like a system similar to '+p.short+'. '
 })
 form.oninput=()=>{$('#draft').hidden=true;field.setCustomValidity('')}
 form.onsubmit=e=>{
  e.preventDefault()
  if(!field.value.trim()){field.setCustomValidity('Describe a task or project.');field.reportValidity();return}
  const value=[...new FormData(form)].filter(([,v])=>v.trim()).map(([k,v])=>k+': '+v).join('\n')
  $('#draft textarea').value=value
  $('#draft').hidden=false
  $('#draft p').textContent=''
  if($('#mail')){$('#draft a').hidden=false;$('#draft a').href=$('#mail').href+'?subject=Project%20inquiry&body='+encodeURIComponent(value)}
  $('#draft textarea').focus()
 }
 $('#draft button').onclick=async()=>{
  try{await navigator.clipboard.writeText($('#draft textarea').value);$('#draft p').textContent='Copied. Paste into your message to send.'}
  catch{$('#draft textarea').select();$('#draft p').textContent='Select Copy on your device.'}
 }
}
