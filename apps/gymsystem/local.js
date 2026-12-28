// Synthetic staff session. The preview host owns state across document changes.
const $=selector=>document.querySelector(selector)
const day=d=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Manila'}).format(d)
const today=day(new Date())
const state=window.frameElement?.gymState||{
 users:[{id:1,full_name:'Front Desk',email:'desk@example.invalid',role:'Admin',status:'Active'},
 {id:2,full_name:'Ana Rivera',email:'ana@example.invalid',role:'Member',status:'Inactive'}],
 payments:[{payment_id:1,transaction_id:'GYM-0001',member:'Ana Rivera',amount:'1500.00',type:'Membership',payment_method:'Cash',status:'Pending',createdAt:Date.now(),date:today,requested_membership_type:'Basic',can_approve:true}],
 products:[],movements:[],nextId:3
}
if(window.frameElement)window.frameElement.gymState=state
else location.replace('/work/gymsystem/')
const {users,payments,products,movements}=state
const payment=payments[0]
function notify(text){
 let box=$('#localNotice')
 if(!box){
  box=document.createElement('div');box.id='localNotice';box.role='status'
  box.style.cssText='position:fixed;z-index:9999;bottom:24px;left:5%;max-width:90%;padding:16px;background:#132342;color:white;border-radius:8px'
  document.body.append(box)
 }
 box.textContent=text
 clearTimeout(notify.timer);notify.timer=setTimeout(()=>box.remove(),3500)
}
const unavailable=()=>notify('This action is unavailable in the public preview.')
function reply(data,status=200){return Response.json(data,{status})}
const error=message=>reply({message},422)
const list=data=>({data,total:data.length,from:data.length?1:0,to:data.length,current_page:1,last_page:1})
function matches(row,q,keys){
 return keys.every(k=>!q.get(k)||q.get(k)==='All'||q.get(k)===row[k==='method'?'payment_method':k])&&Object.values(row).join(' ').toLowerCase().includes((q.get('search')||'').toLowerCase())
}
function activate(){
 const member=users.find(x=>x.id===2)
 const start=new Date(today+'T12:00Z'),end=new Date(start)
 end.setUTCMonth(start.getUTCMonth()+1,1)
 const last=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth()+1,0)).getUTCDate()
 end.setUTCDate(Math.min(start.getUTCDate(),last)-1)
 member.status='Active';member.membership_type='Basic';member.join_date=today;member.expiry_date=day(end)
}
window.fetch=async(path,options={})=>{
 const url=new URL(path,location.href),q=url.searchParams
 const [,,area,key,action]=url.pathname.split('/')
 const b=JSON.parse(options.body||'{}')
 if(area==='payments'){
  if(key==='data')return reply({payments:list(payments.filter(x=>matches(x,q,['status','method']))),methods:['Cash'],stats:{total_revenue:payment.status==='Paid'?1500:0,pending_count:+payment.can_approve,pending_total:payment.can_approve?1500:0,failed_count:+(payment.status==='Failed')}})
  if(!payment.can_approve||key!=='1'||!['approve','reject'].includes(action))return error('Only pending payments can be reviewed.')
  payment.can_approve=false
  payment.status=action==='approve'?'Paid':'Failed'
  if(action==='approve')activate()
  return reply({message:action==='approve'?'Payment approved.':'Payment rejected.'})
 }
 if(area==='users'){
  if(key==='suggestions')return reply({suggestions:users.map(u=>({value:u.full_name}))})
  if(key==='data')return reply({users:list(users.filter(x=>matches(x,q,['role','status']))),stats:Object.fromEntries(['Active','Inactive','Suspended'].map(k=>[k.toLowerCase(),users.filter(x=>x.status===k).length]))})
  const user=users.find(u=>u.id===+key)
  if(!options.method||options.method==='GET')return reply({user})
  if(user&&user.id<=2)return error('This account is reserved for the payment walkthrough.')
  if(options.method==='DELETE'){users.splice(users.indexOf(user),1);return reply({message:'Account archived.'})}
  if(action==='status'){user.status=b.status;return reply({message:'Status updated.'})}
  if(b.role!=='Member')return error('Only member registration is enabled here.')
  if(users.some(u=>u!==user&&u.email.toLowerCase()===b.email.toLowerCase()))return error('This email is already registered.')
  if(b.expiry_date&&b.join_date&&b.expiry_date<b.join_date)return error('Expiry must follow the join date.')
  delete b.password;delete b.password_confirmation
  if(user)Object.assign(user,b)
  else users.push({...b,id:state.nextId++})
  return reply({message:user?'User updated.':'User created.'})
 }
 return error('Unavailable in this preview.')
}
window.AdminNotifications={add:()=>{},confirm:({title,message,confirmText})=>new Promise(resolve=>{
 const modal=$('#adminConfirmModal')
 $('#adminConfirmTitle').textContent=title;$('#adminConfirmMessage').textContent=message
 modal.classList.add('show')
 function finish(v){modal.classList.remove('show');resolve(v)}
 $('#adminConfirmAccept').textContent=confirmText||'Confirm'
 $('#adminConfirmAccept').onclick=()=>finish(true)
 $('#adminConfirmCancel').onclick=()=>finish(false)
 $('#adminConfirmCancel').focus()
})}
const pages=['dashboard','users','payments','inventory','classes','reports']
document.addEventListener('click',e=>{
 const a=e.target.closest('a')
 if(!a||a.hasAttribute('download'))return
 e.preventDefault()
 const key=a.getAttribute('href').split('/')[2]
 if(pages.includes(key))location.replace(key==='dashboard'?'index.html':key+'.html')
 else unavailable()
})
const values=document.querySelectorAll('.summary-value')
if($('.dashboard-split')){
 values[0].textContent=users.length
 values[2].textContent=payment.status==='Paid'?'PHP 1,500.00':'PHP 0.00'
 $('.page-description').textContent=new Intl.DateTimeFormat('en-US',{dateStyle:'full',timeZone:'Asia/Manila'}).format(new Date())+' · Manila time'
 if(payment.status==='Paid')values[2].parentElement.querySelector('small').textContent='+100% versus last month'
 $('.quick-action-card strong').textContent=+payment.can_approve
 const item=$('.dashboard-list-item')
 const details=document.createElement('div'),meta=document.createElement('div')
 meta.className='dashboard-list-meta'
 function field(parent,tag,value){
  const node=document.createElement(tag)
  node.textContent=value
  parent.append(node)
 }
 field(details,'strong',payment.member)
 field(details,'p',payment.payment_method+' | '+payment.status)
 field(meta,'strong','PHP '+Number(payment.amount).toLocaleString('en-PH',{minimumFractionDigits:2}))
 field(meta,'span',new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',month:'short',day:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}).format(payment.createdAt))
 item.replaceChildren(details,meta)
}
function inventory(){
 const select=$('[name=product_id]')
 const low=products.filter(p=>p.qty<=Number(p.reorder_level)).length
 const badge=$('.page-header .pill')
 badge.textContent=low+' low-stock item(s)'
 badge.className='pill '+(low?'inactive':'active')
 const sorted=[...products].sort((a,b)=>a.name.localeCompare(b.name))
 select.replaceChildren(...sorted.map(p=>new Option(p.name+' ('+p.qty+' on hand)',products.indexOf(p))))
 const search=$('[name=search]').value.toLowerCase(),type=$('[name=movement]').value
 const [items,logs]=document.querySelectorAll('tbody')
 function rows(body,data){
  body.replaceChildren()
  for(const cells of data){
   const tr=body.insertRow()
   for(const value of cells){
    const cell=tr.insertCell()
    if(typeof value==='object'&&value){
     const name=document.createElement('strong'),sku=document.createElement('span')
     name.textContent=value.name
     sku.textContent=value.sku||'No SKU'
     cell.append(name,document.createElement('br'),sku)
    }else cell.textContent=value
   }
  }
  if(!data.length){const td=body.insertRow().insertCell();td.colSpan=body===items?5:7;td.textContent=body===items?'No products yet.':'No matching movements.';if(body===items)td.className='table-empty'}
 }
 const match=p=>(p.name+' '+p.sku).toLowerCase().includes(search)
 rows(items,sorted.filter(match).map(p=>[p,'—',p.qty,p.reorder_level,'PHP '+Number(p.sale_price).toLocaleString('en-PH',{minimumFractionDigits:2,maximumFractionDigits:2})]))
 rows(logs,movements.filter(m=>match(m.product)&&(!type||type===m.type)).map(m=>[m.time,m.product.name,m.type,m.quantity,m.after,[m.reference_number,m.reason].filter(Boolean).join(' '),'Front Desk']))
}
if($('[name=product_id]'))inventory()
document.addEventListener('submit',e=>{
 e.preventDefault()
 const f=e.target,d=Object.fromEntries(new FormData(f))
 if(f.id==='userForm'||f.elements.namedItem('period'))return
 if(f.dataset.inventory==='products'){
 d.name=d.name.trim();d.sku=d.sku.trim()
 if(d.name.length>150||d.sku.length>100||d.category.length>100||Number(d.reorder_level)>4294967295||[d.cost_price,d.sale_price].some(v=>Number(v)>9999999999.99||!/^[0-9]+(?:\.[0-9]{1,2})?$/.test(v)))return notify('Check the product details, prices and reorder level.')
 if(!d.name||products.some(p=>d.sku&&p.sku.toLowerCase()===d.sku.toLowerCase()))return notify('Enter a product name and a unique SKU.')
 products.push({...d,qty:0});f.reset();notify('Product added. Use a stock movement to set its opening quantity.')
 }else if(f.dataset.inventory==='movements'){
 const p=products[d.product_id],n=Number(d.quantity)
 if(!p||d.reference_number.length>100||d.reason.length>255||n>4294967295||!Number.isInteger(n)||n<(d.type==='Adjustment'?0:1))return notify('Check the product and quantity.')
 const after=d.type==='Adjustment'?n:p.qty+(d.type==='Stock Out'?-n:n)
 if(after<0||after>4294967295)return notify('Stock movement exceeds available inventory or storage limits.')
 p.qty=after;movements.unshift({...d,product:p,after,time:day(new Date())+' '+new Date().toLocaleTimeString('en-GB',{timeZone:'Asia/Manila'})});f.reset();notify('Stock movement recorded.')
 }else if(!$('[name=product_id]'))return unavailable()
 inventory()
})
for(const b of document.querySelectorAll('button'))if(b.id.startsWith('adminNotification')||b.closest('.admin-topbar')&&b.id!=='adminSidebarToggle')b.onclick=unavailable

