import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const base=process.argv[2]||'http://127.0.0.1:4174'
const ids=process.argv.length>3?process.argv.slice(3):'ssk-laundry iskolink lakbaylink dormfinder gymsystem foodtrack agribuddy'.split(' ')
const browser=await chromium.launch({channel:'chrome'})
mkdirSync('previews',{recursive:true})
async function test(width,id){
 const p=await browser.newPage({viewport:{width,height:860},reducedMotion:'reduce'})
 p.setDefaultTimeout(25000)
 const issues=[]
 p.on('pageerror',e=>issues.push(e.message))
 p.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base))issues.push(r.status()+r.url())})
 p.on('console',m=>{if(m.type()==='error'&&m.text().includes('Content Security Policy'))issues.push(m.text().slice(0,120))})
 const demo=p.locator('.demo'),f=demo.frameLocator('iframe'),l=s=>f.locator(s).first(),click=s=>l(s).click()
 const button=name=>f.getByRole('button',{name,exact:true}).first().click()
 const snap=()=>p.screenshot({path:'previews/test-'+id+'-'+width+'.png',timeout:6000})
 try{
 await p.goto(base+'/work/'+id+'/',{waitUntil:'domcontentloaded'})
 await demo.scrollIntoViewIfNeeded()
 await demo.getByText('Fullscreen',{exact:true}).click()
 await l('body').waitFor()
 await p.waitForTimeout(450)
 const overflow=await l('body').evaluate(()=>document.documentElement.scrollWidth-innerWidth)
 if(overflow>1)issues.push('overflow '+overflow)
 if(id==='foodtrack')await l('flutter-view').waitFor({state:'attached',timeout:45000})
 if(width===390||width===1440){
 if(id==='ssk-laundry'){
 const nav=async key=>{if(await l('[data-sidebar-toggle]').isVisible())await click('[data-sidebar-toggle]');await click('[data-screen='+key+']')}
 await nav('customers');await click('[data-do-laundry]')
 await l('[data-service-price]:visible').selectOption({index:1})
 await l('[data-load-kg]:visible').fill('3')
 await l('[data-inline-payment-cash]').fill('150')
 await click('[data-save]')
 await f.getByText(/Choose a configured service/).waitFor()
 await click('[data-plan-machine]');await click('[data-save]')
 await f.getByText(/Order #1.*110/).first().waitFor()
 await nav('queue')
 await click('[data-next-status=processing]')
 await button('Yes, continue')
 await l('[data-close-notice]').click()
 await click('[data-next-status=ready_for_pickup]');await button('Yes, continue')
 await click('[data-close-notice]')
 await click('[data-next-status=claimed]');await button('Yes, continue')
 await click('[data-close-notice]')
 await nav('expenses')
 await l('[data-staff-expense-bill]').selectOption('1')
 await l('[data-staff-expense-date]').fill('2025-02-01')
 await l('[data-staff-expense-amount]').fill('3800');await click('[data-save-staff-expense]')
 await f.getByText(/exceeds the remaining/).waitFor()
 await l('[data-staff-expense-amount]').fill('200');await click('[data-save-staff-expense]')
 await l('[data-staff-expense-bill]').selectOption('1')
 await f.getByText(/3400.00 remaining/).waitFor()
 await nav('sales')
 await l('[data-sale-row]').waitFor();assert.match(await l('[data-sale-row]').innerText(),/Ari Santos[\s\S]*paid[\s\S]*110/)
 }
 if(id==='gymsystem'){
 const nav=async key=>{if(width<901)await click('#adminSidebarToggle');await click('a[href="/admin/'+key+'"]');await l('a[aria-current=page][href="/admin/'+key+'"]').waitFor({state:'attached'});if(width<901)await l('body.mobile-closed').waitFor()}
 assert.match(await l('.dashboard-list-meta strong').innerText(),/1,500.00/)
 await nav('payments');await click('[data-payment-action=approve]');await click('#adminConfirmAccept')
 await l('tbody tr[data-payment-status=Paid]').waitFor()
 await nav('reports')
 await f.locator('tfoot').filter({hasText:'1500.00'}).waitFor()
 await l('[name=period]').selectOption('weekly');await button('Apply dates')
 assert.equal(await f.locator('.record-table tbody tr').count(),7)
 assert.match(await l('tfoot').innerText(),/1500/)
 assert.equal(await f.locator('canvas[role=img]').count(),4)
 if(width===1440||width===390){
 for(const [format,suffix] of [['CSV','.csv'],['Markdown','.md'],['PDF','.pdf']]){
  await l('#reportFormatSelect').selectOption(format)
  const [download]=await Promise.all([p.waitForEvent('download'),button('Download summaries')])
  assert.ok(download.suggestedFilename().endsWith(suffix))
  const chunks=[]
  for await(const chunk of await download.createReadStream())chunks.push(chunk)
  const bytes=Buffer.concat(chunks)
  if(format==='PDF')assert.equal(bytes.subarray(0,5).toString(),'%PDF-')
  else assert.match(bytes.toString(),/1500.00/)
  await download.delete()
 }
 }
 await nav('users');await f.locator('tbody tr').filter({hasText:/Ana Rivera/}).filter({hasText:/Active/}).first().waitFor()
 await nav('inventory');await l('[name=name]').fill('Mat');await l('[name=sku]').fill('MAT-01');await button('Add product')
 assert.equal(await l('.page-header .pill').innerText(),'1 low-stock item(s)')
 await l('[name=name]').fill('Duplicate');await l('[name=sku]').fill('mat-01');await button('Add product')
 await f.getByText(/unique SKU/).waitFor()
 assert.equal(await f.locator('[name=product_id] option').count(),1)
 await l('[name=reason]').fill('Opening delivery')
 await l('[name=quantity]').fill('5');await button('Record movement')
 assert.equal(await l('.page-header .pill').innerText(),'0 low-stock item(s)')
 await f.getByText('Opening delivery').first().waitFor()
 assert.match(await l('[name=product_id] option').textContent(),/5 on hand/)
 await l('[name=type]').selectOption({label:'Stock Out'});await l('[name=quantity]').fill('6');await button('Record movement')
 await f.getByText(/exceeds available/).waitFor()
 await nav('dashboard');await nav('inventory')
 await f.locator('tbody tr').filter({hasText:/Mat/}).filter({hasText:/5/}).first().waitFor()
 }
 if(id==='iskolink'||id==='lakbaylink'){
 const travel=id==='lakbaylink',card=travel?'#explore-results-region article':'.results article'
 const title=travel?'Glasshouse':await l(card+' h3').innerText()
 if(!travel){
  await l('[name=sort]').selectOption('relevance')
  await l('[name=provider]').evaluate(el=>{el.value='Public Health'})
  await l('[name=q]').fill('Erasmus Mundus')
  assert.equal(await f.locator(card+':visible').count(),0)
  await l('[name=provider]').evaluate(el=>{el.value=''})
  await l('[name=q]').fill('Europubhealth+ scholarships')
  await f.locator(card+':visible').filter({hasText:'Europubhealth+'}).first().waitFor()
 }
 await l('[name=q]').fill('xxxnomatch');assert.equal(await f.locator(card+':visible').count(),0)
 await l('[name=q]').fill(title.trim().split(' ')[0])
 await click(card+':visible '+(travel?'h2 a':'footer a'))
 await f.locator('#localDialog section').filter({hasText:travel?'Key details':'Eligibility'}).first().waitFor()
 await f.locator('#localDialog').getByText('Save',{exact:true}).click()
 if(travel){
 await f.locator('#localDialog').getByText('Map view',{exact:true}).click()
 await l('.lakbay-pin').waitFor()
 await l('#place-panel select').selectOption('bondi-bourke-davao-853909')
 await button('Walk')
 await l('#place-panel [role=status]:not(:empty)').waitFor()
 await f.locator('#place-panel').getByText(/km ·/).waitFor()
 await f.locator('#place-panel').getByText('Add to trip').click()
 await button('Remove');await button('Add day');await l('input[placeholder="Custom stop"]').fill('Lunch');await l('input[placeholder="Cost (PHP)"]').fill('10000001')
 assert.equal(await l('input[placeholder="Cost (PHP)"]').evaluate(el=>el.validity.rangeOverflow),true)
 await l('input[placeholder="Cost (PHP)"]').fill('200');await click('.itinerary form button');await f.getByText(/Estimated cost · ₱200/).waitFor()
 }else{
 await button('Track application');await l('.tracker-fields select').selectOption('Submitted');await button('Save changes')
 await f.locator('.applications').getByText('Submitted',{exact:true}).waitFor();await button('Edit');assert.equal(await l('.tracker-fields select').inputValue(),'Submitted');await button('Save changes')
 }
 }
 if(id==='dormfinder'){
 await l('#school').selectOption({index:1});await click('#toggleFilters');await click('#toggleFilters')
 await l('.thumb svg').waitFor({state:'attached'})
 await l('#placePicker').selectOption({index:1});await l('#walkFromMe').waitFor()
 await f.getByText(/Estimated walk/).first().waitFor();await click('#walkFromMe');await f.locator('#walkStatus').filter({hasText:/on foot|unavailable/}).waitFor({timeout:18000})
 await click('#fullDetails')
 await l('#reviewForm [name=stayed]').check()
 await l('#reviewForm textarea').fill('Near campus');await click('#reviewForm button')
 await f.locator('.review').filter({hasText:'Near campus'}).waitFor()
 await l('#reviewForm [name=stayed]').check()
 await l('#reviewForm textarea').fill('Quiet room');await click('#reviewForm button')
 await f.locator('.review').filter({hasText:'Quiet room'}).waitFor()
 assert.equal(await f.locator('.review').count(),1)
 }
 if(id==='agribuddy'){
 const soil=l('input[type=range]')
 await soil.press('Home');await f.getByText('RED LED').waitFor()
 await soil.press('End');await f.getByText('Buzzer ON').waitFor()
 await f.locator('pre').filter({hasText:'MOIST'}).waitFor({state:'attached'})
 }
 if(id==='foodtrack'){
 await l('flutter-view').waitFor({state:'attached',timeout:45000});await p.waitForTimeout(2500)
 const box=await demo.locator('iframe').boundingBox()
 const tap=async(x,y)=>{await p.mouse.click(box.x+x,box.y+(y<0?box.height+y:y));await p.waitForTimeout(600)}
 await tap(box.width*.3,-40);await p.screenshot({path:'previews/catalog-'+width+'.png'});await tap(148,285);await tap(box.width-40,245);await tap(175,-35);await tap(175,-35);await tap(26,28);await tap(box.width*.5,-40)
 }
 }
 await p.waitForTimeout(350)
 await snap()
 await demo.getByText('Reset',{exact:true}).click()
 await l('body').waitFor()
 if(id==='ssk-laundry'){await l('[data-screen=customers]').waitFor({state:'attached'});assert.equal(await f.locator('[data-set-status]').count(),0)}
 if(id==='agribuddy')await f.getByText('YELLOW LED').waitFor()
 if(id==='gymsystem')await f.locator('.dashboard-list-item').filter({hasText:/Ana Rivera.*Pending/}).first().waitFor()
 if(id==='iskolink'||id==='lakbaylink')assert.equal(await l('[name=q]').inputValue(),'')
 if(issues.length)throw Error(issues.join(' '))
 console.log(width,id,'OK')
 }catch(e){console.error(width,id,e.message.slice(0,260),issues.slice(0,3));process.exitCode=1;await snap().catch(()=>{})}
 finally{await p.close()}
}
try{for(const width of (process.env.WIDTHS||'1440 390 360 768 1280 1920').split(' ').map(Number)){
 for(let i=0;i<ids.length;i+=3)await Promise.all(ids.slice(i,i+3).map(id=>test(width,id)))
}}finally{await browser.close()}
