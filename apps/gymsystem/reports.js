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
 const growthRows=[]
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
  growthRows.push({label:iso(from).slice(0,daily?10:7),members:joined,gross:sum*100,refunds:0,revenue:sum*100})
  gross+=sum;count+=joined;from=next
 }
 fill(table.tFoot.rows[0],'Total',count,gross)
 analytics(growthRows,count,gross,iso(start)+' to '+iso(new Date(+end-86400000)))
}
form.onsubmit=e=>{e.preventDefault();report()}

function analytics(growthRows,members,gross,range){
    const total={gross:gross*100,refunds:0,revenue:gross*100}
    const peakHoursRows=Array.from({length:24},(_,h)=>({label:String(h).padStart(2,'0')+':00',visits:0}))
    const distributionRows=members?[{label:'Basic',count:members}]:[]
    const top=growthRows.reduce((a,b)=>a.revenue>=b.revenue?a:b)
    const kpis=document.querySelectorAll('.report-kpi strong')
    const php=n=>'₱'+n.toLocaleString('en-PH',{minimumFractionDigits:2})
    kpis[0].textContent=top.label
    $('.report-kpi small').textContent=php(top.revenue/100)
    kpis[1].textContent=members
    kpis[2].textContent=php(gross)
    $('.analytics-grid .chart-card:last-child .analytics-note').textContent='Leading plan: '+(members?'Basic':'N/A')+' with '+members+' members.'
    const status = document.getElementById('exportStatus');
    const cents = n => (n<0?'-':'')+Math.floor(Math.abs(n)/100)+'.'+String(Math.abs(n)%100).padStart(2,'0');
    const line = r => [r.label,r.members,cents(r.gross),cents(r.refunds),cents(r.revenue)];
    const tables = {
        growth:['Membership and revenue', [['Period','Joined','Gross PHP','Refunded PHP','Net PHP'], ...growthRows.map(line),line({...total,label:'Total',members})]],
        'peak-hours':['Visits by hour', [['Hour','Visits'],...peakHoursRows.map(r=>[r.label,r.visits])]],
        'membership-distribution':['Current plan of new joins', [['Plan','Joined'],...distributionRows.map(r=>[r.label||'Unknown',r.count])]]
    };
    function quote(v){
        const value=String(v);
        const safe=/^[\s]*[=+\-@]/.test(value) && !/^-?\d+(?:\.\d+)?$/.test(value) ? "'"+value : value;
        return '"'+safe.replaceAll('"','""')+'"';
    }
    document.querySelectorAll('[data-report-export]').forEach(button=>button.onclick=async()=>{
        const key=button.dataset.reportExport;
        const sections=key==='all'?Object.values(tables):[tables[key]];
        const format=document.getElementById('reportFormatSelect').value;
        const name='gym-'+key+'-'+range.replaceAll(' ','-');
        button.disabled=true;
        try {
            if(format==='PDF') await window.gymPdf(name,'WeDumbell · Analytics',range,sections);
            else {
                const csv=format==='CSV';
                const content=sections.map(([title,rows])=>[title,range,...rows.map(row=>csv?row.map(quote).join(','):row.join(' · '))].join('\r\n')).join('\r\n\r\n');
                const link=document.createElement('a');
                link.href=URL.createObjectURL(new Blob(['\ufeff',content],{type:csv?'text/csv;charset=utf-8':'text/markdown;charset=utf-8'}));
                link.download=name+(csv?'.csv':'.md');
                link.click();
                setTimeout(()=>URL.revokeObjectURL(link.href),30000);
            }
            status.textContent='Download requested for '+range;
        } catch { status.textContent='Download failed. Try CSV or contact the administrator.'; }
        finally { button.disabled=false; }
    });
    const chart=(id,rows,key,label,factor=1)=>{
        const canvas=document.getElementById(id);
        canvas.setAttribute('role','img');
        canvas.setAttribute('aria-label',label+' · '+rows.map(r=>r.label+' '+r[key]/factor).join(', '));
        Chart.getChart(canvas)?.destroy();
        if(window.Chart) new Chart(canvas,{type:'bar',data:{labels:rows.map(r=>r.label),datasets:[{label,data:rows.map(r=>r[key]/factor),backgroundColor:getComputedStyle(canvas).getPropertyValue('--ds-brand').trim(),borderRadius:4}]},options:{maintainAspectRatio:false,scales:{y:{beginAtZero:true}}}});
    };
    chart('membershipGrowthChart',growthRows,'members','Joined');
    chart('revenueOverviewChart',growthRows,'revenue','Net PHP',100);
    chart('peakHoursChart',peakHoursRows,'visits','Visits');
    chart('membershipDistributionChart',distributionRows,'count','Joined');
}
$('[data-report-export] + button').onclick=()=>window.print()
report()
