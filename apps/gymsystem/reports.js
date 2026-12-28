// Calendar periods follow FinancialReport::series in Manila. Work in date-only UTC.
const form=$('[name=period]').form,table=$('.record-table')
const iso=d=>d.toISOString().slice(0,10)
form.elements.date.value=today
function report(){
 const period=form.elements.period.value,d=form.elements.date.valueAsDate
 if(!d)return
 const y=d.getUTCFullYear(),m=d.getUTCMonth()
 let start=new Date(d),end=new Date(d)
 const daily=period==='weekly'||period==='monthly'
 if(period==='weekly'){
  start.setUTCDate(d.getUTCDate()-(d.getUTCDay()+6)%7)
  end=new Date(+start+7*86400000)
 }else{
  const month=period==='monthly'?m:period==='quarterly'?3*Math.floor(m/3):0
  start.setUTCFullYear(y,month,1)
  if(period==='ytd')end.setUTCDate(d.getUTCDate()+1)
  else end.setUTCFullYear(y,month+({monthly:1,quarterly:3,yearly:12}[period]),1)
 }
 $('.analytics-note').textContent=iso(start)+' – '+iso(new Date(+end-86400000))+' · Asia/Manila · PHP'
 const body=table.tBodies[0],labels=['Period','Joined','Gross','Refunded','Net collected']
 body.replaceChildren()
 let count=0,gross=0
 function fill(row,title,n,sum){
  row.replaceChildren()
  ;[title,n,sum.toFixed(2),'0.00',sum.toFixed(2)].forEach((v,i)=>{
   const cell=document.createElement(i?'td':'th')
   cell.dataset.label=labels[i];cell.textContent=v;row.append(cell)
  })
 }
 for(let from=start;from<end;){
  const next=new Date(from)
  if(daily)next.setUTCDate(next.getUTCDate()+1)
  else next.setUTCMonth(next.getUTCMonth()+1)
  const inRange=date=>date>=iso(from)&&date<iso(next<end?next:end)
  const joined=users.filter(u=>u.role==='Member'&&inRange(u.join_date)).length
  const sum=payments.filter(p=>p.status==='Paid'&&inRange(p.date)).reduce((s,p)=>s+Number(p.amount),0)
  fill(body.insertRow(),iso(from).slice(0,daily?10:7),joined,sum)
  gross+=sum;count+=joined;from=next
 }
 fill(table.tFoot.rows[0],'Total',count,gross)
}
form.onsubmit=e=>{e.preventDefault();report()}
$('[data-report-export]').onclick=()=>{
 const csv=Array.from(table.rows,r=>Array.from(r.cells,c=>c.textContent.trim()).join(',')).join('\r\n')
 const a=document.createElement('a')
 a.download='settlements.csv'
 a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
$('[data-report-export] + button').onclick=()=>window.print()
report()
