(()=>{
const now=()=>new Date().toISOString()
const customers=['Ari Santos','Jo Rivera','Kai Lim'].map((name,i)=>({id:i+1,name,contact_number:'0900000000'+i}))
const services=['Wash','Wash, dry & fold','Dry'].map((name,i)=>({id:i+1,name,base_price:[100,180,80][i],requires_washer:i!==2,requires_dryer:i!==0}))
const machines=['washer','dryer'].map((type,i)=>({id:i+1,type,name:i?'Dryer #1':'Washer #1',size:'giant',status:'available'}))
const machine_rates=[{size:'giant',kind:'wash',minutes:0,capacity_kg:8,price:75},{size:'giant',kind:'dry',minutes:40,price:80}]
const inventory=['Detergent','Laundry bag'].map((name,i)=>({id:i+1,name,unit_price:i?10:15,quantity_on_hand:30,unit:'pc',category:{name:'Supplies'}}))
const baskets=['A01','A02','B01'].map((code,i)=>({id:i+1,code,status:'available'}))
const attendance_today={clock_in:now()}
const orders=[],expenses=[]
const today=()=>new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Manila'})
const statements=['Electricity','Water'].map((name,i)=>({id:i+1,name,period_month:today().slice(0,7),balance:i?1200:3600}))
function fail(message){throw new window.sskUI.ApiError(message,422,{message,errors:{}})}
function plan(lines){return lines.map(l=>({machine_id:+l.machine_id,machine:machines.find(m=>m.id===+l.machine_id),planned_usage_count:l.uses||1,usage_count:l.minutes?1:0}))}
window.sskApi=async function api(path,opts={}){
 const [,key,action]=path.replace('/ajax/staff/','').split('/')
 const type=path.split('/')[3]
 const b=JSON.parse(opts.body||'{}')
 if(type==='bootstrap')return structuredClone({user:{id:1,name:"Front Desk"},markup_percent:10,customers,services,machines,machine_rates,inventory,detergents:[inventory[0]],snacks:[inventory[1]],baskets,available_baskets:baskets.filter(x=>x.status==='available'),attendance_today,attendance_recent:[attendance_today],active_laundry:orders.filter(o=>!['claimed','cancelled'].includes(o.status))})
 if(type==='history')return {orders:orders.filter(o=>o.status==='claimed')}
 if(type==='bill-payment-options')return {statements:structuredClone(statements.filter(x=>x.balance>0))}
 if(type==='expenses'||type==='bill-statements'&&action==='payments'){
 if(!b.paid_on||b.paid_on>today())fail('Payment date must be today or earlier.')
 const cents=Math.round(b.amount*100)
 if(!Number.isFinite(cents)||cents<1||cents>1e9)fail('Enter a valid payment amount.')
 if(b.reference_no?.length>80)fail('Use at most 80 characters for the reference.')
 if(expenses.some(x=>x.client_token===b.client_token))fail('Payment already recorded.')
 if(type==='bill-statements'){
 const bill=statements.find(x=>x.id===+key)
 if(!bill||cents>Math.round(bill.balance*100))fail('Payment exceeds the remaining balance.')
 bill.balance=(Math.round(bill.balance*100)-cents)/100
 document.querySelector('[data-staff-bill-balance]').textContent=bill.name+' · ₱'+bill.balance.toFixed(2)+' remaining.'
 b.description=bill.name
 }else if(!b.description?.trim()||b.description.length>160)fail('Enter an expense description.')
 expenses.unshift({...b,amount:cents/100})
 return {message:'Payment recorded.'}
 }
 if(type==='attendance'){
 if(key==='clock-out')attendance_today.clock_out=now()
 else{attendance_today.clock_in=now();delete attendance_today.clock_out}
 return {attendance:attendance_today}
 }
 if(type==='customers'){
 const c=key?customers.find(c=>c.id===+key):{id:customers.length+1}
 if(!key){
 if(!b.first_name?.trim()||!b.last_name?.trim()||!b.contact_number?.trim())fail('Enter a first name, last name and phone number.')
 b.name=[b.first_name,b.middle_name,b.last_name].filter(Boolean).join(' ')
 if(customers.some(x=>x.name.toLowerCase()===b.name.toLowerCase()&&x.contact_number===b.contact_number))fail('Choose the existing customer instead.')
 }
 if(!key)customers.push(c)
 Object.assign(c,b)
 return {customer:c}
 }
 if(type==='transactions'&&!key){
 if(b.operation_id&&orders.some(x=>x.operation_id===b.operation_id))fail('Order already recorded.')
 const service=services.find(x=>x.id===b.service_id)
 const self=b.transaction_type==='self_service'
 const amount=self?b.machines.reduce((s,m)=>s+(+m.machine_id===1?75:80),0):service?.base_price||0
 let total=amount
 for(const item of b.items){
 const stock=inventory[item.inventory_item_id-1]
 if(!stock||item.quantity>stock.quantity_on_hand)fail('Insufficient stock.')
 total+=item.quantity*stock.unit_price
 }
 total+=Math.round(total*10)/100
 if(total!==Number(b.total_amount)||total<=0)fail('Check the service and item prices.')
 if(!b.pay_later&&b.cash_tendered<total)fail('Cash is short.')
 const basket=baskets.find(x=>x.code===b.basket_code)
 if(basket&&basket.status!=='available')fail('Basket is already in use.')
 let customer=customers.find(x=>x.id===b.customer_id)
 if(!customer&&b.customer_name){customer={id:customers.length+1,name:b.customer_name};customers.push(customer)}
 const status=self||!service?'claimed':'pending'
 if(basket&&status==='pending')basket.status='in_use'
 for(const item of b.items)inventory[item.inventory_item_id-1].quantity_on_hand-=item.quantity
 const tx={...b,id:orders.length+1,created_at:now(),status,customer,service,basket_tag:basket,payment_status:b.pay_later?'unpaid':'paid',paid_at:b.pay_later?null:now(),requires_washer_snapshot:service?.requires_washer,requires_dryer_snapshot:service?.requires_dryer,machine_usages:plan(b.machines),change_given:b.pay_later?0:b.cash_tendered-total}
 orders.unshift(tx)
 return {transaction:tx,change_given:tx.change_given}
 }
 if(type==='transactions'&&['status','machines','cancel'].includes(action)){
 const tx=orders.find(o=>o.id===+key)
 if(!tx||['claimed','cancelled'].includes(tx.status))fail('This order is closed.')
 if(action==='machines')tx.machine_usages=plan(b.machine_uses)
 if(action==='cancel'){
 if(!b.reason?.trim())fail('Give a reason.')
 tx.status='cancelled'
 for(const item of tx.items)inventory[item.inventory_item_id-1].quantity_on_hand+=item.quantity
 }
 if(action==='status'){
 const steps=['pending','processing','ready_for_pickup','claimed']
 if(!steps.includes(b.status)||Math.abs(steps.indexOf(tx.status)-steps.indexOf(b.status))!==1)fail('Invalid status change.')
 if(b.status==='ready_for_pickup'){
 for(const t of ['washer','dryer'])if(tx['requires_'+t+'_snapshot']&&!tx.machine_usages.some(m=>m.machine.type===t))fail('Select the actual '+t+' first.')
 tx.machine_usages.forEach(m=>m.usage_count=m.planned_usage_count)
 }
 if(b.status==='claimed'&&tx.payment_status==='unpaid'){
 if(!(b.cash_tendered>=tx.total_amount))fail('Cash is short.')
 Object.assign(tx,{payment_status:'paid',paid_at:now(),cash_tendered:b.cash_tendered,change_given:b.cash_tendered-tx.total_amount})
 }
 tx.status=b.status
 }
 if(['claimed','cancelled'].includes(tx.status)&&tx.basket_tag)tx.basket_tag.status='available'
 return {transaction:tx,change_given:tx.change_given}
 }
 fail('This operation is unavailable in the public preview.')
}
document.addEventListener('submit',e=>{if(e.target.method==='post'){e.preventDefault();window.sskUI.toast('Use Reset to restart the staff session.')}},true)


})()
