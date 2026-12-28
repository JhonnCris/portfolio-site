import {chromium} from 'playwright'
import {AxeBuilder} from '@axe-core/playwright'
import assert from 'node:assert/strict'
import {mkdirSync} from 'node:fs'
const base=process.argv[2]||'http://127.0.0.1:4173'
mkdirSync('previews',{recursive:true})
const browser=await chromium.launch({channel:'chrome'})
try{
for(const width of [1440,375]){
const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',permissions:['clipboard-read','clipboard-write']})
const page=await context.newPage()
page.setDefaultTimeout(5500)
const loc=s=>page.locator(s), click=s=>loc(s).first().click(),btn=name=>page.getByRole('button',{name,exact:true}).first().click()
page.on('pageerror',e=>console.error('ERROR',e.message))
page.on('response',r=>{if(r.status()>=400&&r.url().startsWith(base))console.error(r.status(),r.url())})
async function go(path){
 const r=await page.goto(base+path,{waitUntil:'domcontentloaded'})
 assert(r.ok(),path)
 await page.evaluate(()=>document.fonts.ready)
}
async function check(path){
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)
 if(overflow>0)console.error('overflow',width,path,overflow)
 const errors=(await new AxeBuilder({page}).analyze()).violations
 if(errors.length)console.log(path,errors.map(x=>[x.id,x.nodes[0].target.join(' ')]))
}
await go('/')
await page.screenshot({path:'previews/'+(width>800?'desktop':'mobile')+'.png'})
await btn('Next image');await btn('Previous image')
if(width<800){await btn('Menu');await page.keyboard.press('Escape')}
await check('/')
for(let i=0;i<7;i++){await click('[data-index="'+i+'"]');await loc('.demo header').waitFor()}
await go('/work/')
const paths=await loc('article h2 a').evaluateAll(els=>els.map(e=>e.pathname))
assert.equal(paths.length,7)
for(const t of await loc('#filter option').allTextContents()){await loc('#filter').selectOption({label:t});assert(await loc('article:visible').count()>0);if(t==='Flutter')assert.equal(await loc('article:visible').count(),1)}
await check('work')
for(const [i,path] of paths.entries()){
 await go(path)
 const demo=loc('.demo')
 await demo.scrollIntoViewIfNeeded()
 await btn('Guide');await btn('Next');await btn('Next');await btn('Finish')
 await btn('Fullscreen');await page.goBack();await page.getByRole('button',{name:'Fullscreen'}).waitFor()
 await page.goForward();await btn('Exit fullscreen');await page.getByRole('button',{name:'Fullscreen'}).waitFor()
 const body=demo.locator('#body')
 const expect=async s=>assert((await body.innerText()).includes(s),path+' '+s)
 if(i===0){await click('.primary');await click('.primary');await expect('Saved')}
 if(i===1){await loc('input[type=search]').fill('xyz');await expect('No matches');await loc('input[type=search]').fill('city');await click('summary');await btn('Save');await click('input[type=checkbox]');await expect('City STEM')}
 if(i===2||i===3){
 await loc('.pin').first().waitFor()
 if(i===3){await body.locator('select').first().selectOption({index:1});await body.locator('select').nth(1).selectOption({index:1});await body.locator('select').last().selectOption({index:1})}
 await click('.pins button')
 if(i===2){await btn('Add stop');await expect('Remove stop')}else await expect('min walking')
 }
 if(i===4){await click('.primary');await btn('Approve payment');await expect('active')}
 if(i===5){await btn('Banana');await loc('input[type=number]').fill('2');await click('.primary');await expect('210 kcal');await btn('Delete');await expect('Today · 0');await btn('Restore')}
 if(i===6){await loc('input').first().press('End');await expect('BUZZER ON')}
 await btn('Reset');assert.equal(await body.locator('li').count(),0)
 if(i===2||i===3)await loc(".pin").first().waitFor()
 await check(path)
 await demo.screenshot({path:'previews/'+width+'-'+i+'.png'})
 const initial=await loc('.expand img').getAttribute('src')
 await btn('Next image')
 assert.notEqual(await loc('.expand img').getAttribute('src'),initial)
 await click('.gallery button');await page.keyboard.press('ArrowLeft')
 assert.equal(await loc('#photo img').getAttribute('src'),initial)
 await page.keyboard.press('Escape')
 console.log(width,path,'OK')
}
for(const path of ['/about/','/expertise/','/privacy/','/contact/?project=iskolink&need=1']){await go(path);await check(path)}
await click('form button');assert(await loc('input:invalid').count())
await loc('[name=Name]').fill('QA');await loc('[name=Email]').fill('qa@example.org')
await loc('textarea').first().evaluate(e=>{if(!e.value.includes('IskoLink'))throw Error('context')})
await btn('Preview draft');await btn('Copy draft');assert((await page.evaluate(()=>navigator.clipboard.readText())).includes('IskoLink'))
let sends=0
await page.route('https://formsubmit.co/**',route=>{
 assert.equal(route.request().postDataJSON().email,'qa@example.org')
 return route.fulfill({json:{success:++sends===2?'true':'false'}})
})
await click('form button')
await page.getByText(/Delivery could not/).waitFor()
assert.equal(await loc('[name=Name]').inputValue(),'QA')
await click('form button')
await page.getByText(/accepted for delivery/).waitFor()
assert(await loc('form .cta').isDisabled())
console.log('contact OK',width)
await page.route('https://tile.openstreetmap.org/**',r=>r.abort())
await go('/work/dormfinder/');await loc('.demo').scrollIntoViewIfNeeded();await click('.pins button');await loc('text=Some map tiles unavailable').first().waitFor();assert((await loc('.demo #body').innerText()).includes('min walking'))
await page.close()
}
}finally{await browser.close()}




