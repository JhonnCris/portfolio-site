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
 const samples=Array(20).fill(adc).sort((a,b)=>a-b)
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
oled.fillStyle='white'
for(const [center,n] of [[32,9],[96,9],[64,19]])for(let x=-n;x<=n;x++){
 const y=n===9?8+Math.floor(x*x/15):38-Math.floor(x*x/30)
 oled.fillRect(center+x,y-1,1,3);oled.fillRect(center+x-1,y,3,1)
}
oled.font='bold 19px monospace';oled.fillText('AgriBuddy',10,62,108)
let previous=''
function display(){
 if(performance.now()-started<5000)return
 const lines=['Soil: '+soil+'%','Status: '+condition,'Temp: '+temperature,'Humidity: '+humidity,'Light: '+light,...nutrients.map((v,i)=>'NPK'[i]+' (raw): '+v)]
 if(previous===lines.join('\n'))return
 previous=lines.join('\n')
 document.querySelector('pre').textContent=previous
 oled.clearRect(0,0,128,64);oled.font='bold 9px monospace'
 lines.forEach((line,i)=>oled.fillText(line,0,7+8*i))
}
senseSoil();environment();probe()
setInterval(senseSoil,1000);setInterval(environment,2000);setInterval(probe,3000);setInterval(display,100)
