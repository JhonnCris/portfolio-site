const oled=document.querySelector('canvas').getContext('2d')
const inputs=['Soil moisture (%)','Temperature (°C)','Humidity (%)','Light (lx)','N (raw)','P (raw)','K (raw)'].map((name,i)=>{
 const box=document.createElement('div')
 box.innerHTML='<label>'+name+' <output></output><input type="range" min="'+[0,-40,0,0,0,0,0][i]+'" max="'+[100,80,100,65535,65535,65535,65535][i]+'" value="'+[48,29,62,820,21,8,33][i]+'"></label>'
 if([1,3,4].includes(i))box.insertAdjacentHTML('beforeend','<label><input type="checkbox" checked> '+({1:'DHT22',3:'BH1750',4:'RS485'}[i])+' connected</label>')
 document.querySelector('#controls').append(box)
 const range=box.querySelector('input')
 range.oninput=()=>box.querySelector('output').value=range.value
 range.oninput()
 return range
})
const online=i=>inputs[i].parentElement.parentElement.querySelector('[type=checkbox]').checked
const value=i=>inputs[i].valueAsNumber
let filtered,condition,soil,temperature,humidity,light,nutrients=[],started=performance.now()
function senseSoil(){
 const adc=Math.round(2392-value(0)*17.12)
 const samples=Array.from({length:20},(_,i)=>adc+(i%2?1:-1)*(i>>1)).sort((a,b)=>a-b)
 const raw=Math.floor(samples.slice(4,16).reduce((a,b)=>a+b,0)/12)
 const moisture=Math.max(0,Math.min(100,(2392-raw)/1712*100))
 filtered=filtered===undefined?moisture:.6*moisture+.4*filtered
 soil=Math.round(filtered)
 if(condition==='DRY'){if(soil>=35)condition='MODERATE'}
 else if(condition==='MOIST'){if(soil<75)condition='MODERATE'}
 else condition=soil<25?'DRY':soil>=85?'MOIST':'MODERATE'
 const color={DRY:'RED',MODERATE:'YELLOW',MOIST:'GREEN'}[condition]
 document.querySelector('i').style.setProperty('--lamp',color==='GREEN'?'lime':color)
 document.querySelector('#led').value=color+' LED'
 document.querySelector('#buzzer').value='Buzzer '+(condition==='MOIST'?'ON':'OFF')
}
function environment(){
 temperature=online(1)?value(1).toFixed(1)+' C':'N/A'
 humidity=online(1)?value(2).toFixed(1)+'%':'N/A'
 light=online(3)?value(3).toFixed(1)+' lx':'N/A'
}
function probe(){nutrients=[4,5,6].map(i=>online(4)?value(i):'N/A')}
// Classic Adafruit GFX ASCII columns 32–126. See Adafruit-LICENSE.txt.
const glyphs=[0,0,0,0,0,0,0,95,0,0,0,7,0,7,0,20,127,20,127,20,36,42,127,42,18,35,19,8,100,98,54,73,86,32,80,0,8,7,3,0,0,28,34,65,0,0,65,34,28,0,42,28,127,28,42,8,8,62,8,8,0,128,112,48,0,8,8,8,8,8,0,0,96,96,0,32,16,8,4,2,62,81,73,69,62,0,66,127,64,0,114,73,73,73,70,33,65,73,77,51,24,20,18,127,16,39,69,69,69,57,60,74,73,73,49,65,33,17,9,7,54,73,73,73,54,70,73,73,41,30,0,0,20,0,0,0,64,52,0,0,0,8,20,34,65,20,20,20,20,20,0,65,34,20,8,2,1,89,9,6,62,65,93,89,78,124,18,17,18,124,127,73,73,73,54,62,65,65,65,34,127,65,65,65,62,127,73,73,73,65,127,9,9,9,1,62,65,65,81,115,127,8,8,8,127,0,65,127,65,0,32,64,65,63,1,127,8,20,34,65,127,64,64,64,64,127,2,28,2,127,127,4,8,16,127,62,65,65,65,62,127,9,9,9,6,62,65,81,33,94,127,9,25,41,70,38,73,73,73,50,3,1,127,1,3,63,64,64,64,63,31,32,64,32,31,63,64,56,64,63,99,20,8,20,99,3,4,120,4,3,97,89,73,77,67,0,127,65,65,65,2,4,8,16,32,0,65,65,65,127,4,2,1,2,4,64,64,64,64,64,0,3,7,8,0,32,84,84,120,64,127,40,68,68,56,56,68,68,68,40,56,68,68,40,127,56,84,84,84,24,0,8,126,9,2,24,164,164,156,120,127,8,4,4,120,0,68,125,64,0,32,64,64,61,0,127,16,40,68,0,0,65,127,64,0,124,4,120,4,120,124,8,4,4,120,56,68,68,68,56,252,24,36,36,24,24,36,36,24,252,124,8,4,4,8,72,84,84,84,36,4,4,63,68,36,60,64,64,32,124,28,32,64,32,28,60,64,48,64,60,68,40,16,40,68,76,144,144,144,124,68,100,84,76,68,0,8,54,65,0,0,0,119,0,0,0,65,54,8,0,2,1,2,4,2]
function printLine(line,x,y,scale=1){
 for(const c of line){
  const start=(c.charCodeAt(0)-32)*5
  for(let i=0;i<5;i++)for(let j=0;j<8;j++){
   if(glyphs[start+i]&(1<<j))oled.fillRect(x+i*scale,y+j*scale,scale,scale)
  }
  x+=6*scale
 }
}
oled.fillStyle='white'
for(const [center,n] of [[32,9],[96,9],[64,19]])for(let x=-n;x<=n;x++){
 const y=n===9?8+Math.floor(x*x/15):38-Math.floor(x*x/30)
 oled.fillRect(center+x,y-1,1,3);oled.fillRect(center+x-1,y,3,1)
}
printLine('AgriBuddy',10,48,2)
let previous=''
function display(){
 if(performance.now()-started<5000)return
 const lines=['Soil: '+soil+'%','Status: '+condition,'Temp: '+temperature,'Humidity: '+humidity,'Light: '+light,...nutrients.map((v,i)=>'NPK'[i]+' (raw): '+v)]
 if(previous===lines.join('\n'))return
 previous=lines.join('\n')
 document.querySelector('pre').textContent=previous
 oled.clearRect(0,0,128,64)
 lines.forEach((line,i)=>printLine(line,0,8*i))
}
senseSoil();environment();probe()
setInterval(senseSoil,1000);setInterval(environment,2000);setInterval(probe,3000);setInterval(display,100)
