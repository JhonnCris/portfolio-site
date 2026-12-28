const favorites=new Set()
const amenities=['Wi-Fi','Laundry area','Study area'].map((name,i)=>({id:i+1,name}))
const places=cfg.schools.flatMap((school,i)=>['Acacia','River','Garden'].map((name,j)=>{
 const type=Object.keys(cfg.types)[(i+j)%4],id=i*3+j+1
 return {id,type,name:name+' '+cfg.types[type]+' '+(i+1),type_label:cfg.types[type],lat:school.lat+.002*(j+1),lng:school.lng-.002*(j+1),price_min:2200+800*j+i*30,price_max:3000+800*j+i*30,rooms_available:j,barangay:'Davao City',address:'Near '+school.name,description:'Illustrative listing for exploring the campus map. Rent and availability are fictional.',reviews:[],photos:[],rating:null,reviews_count:0,gender:['male','female','mixed'][j],gender_label:['Male','Female','Mixed'][j],amenities:amenities.slice(0,j+1)}
}))
const App={cfg,user:{id:1,role:'student',name:'Jo'},loadUser:async()=>{},onAuth:f=>f(),openAuth:async()=>false,
 esc(s){const div=document.createElement('div');div.textContent=s??'';return div.innerHTML.replaceAll('"','&quot;').replaceAll("'",'&#39;')},
 stars:n=>'★'.repeat(Math.round(n||0))+'☆'.repeat(5-Math.round(n||0)),peso:n=>'₱'+Number(n).toLocaleString('en-PH'),
 toast(msg){const el=document.querySelector('#toast');el.textContent=msg;el.classList.add('show');clearTimeout(this.timer);this.timer=setTimeout(()=>el.classList.remove('show'),3600)},
 async api(path,{body}={}){
 if(path==='/amenities')return {data:amenities}
 if(path==='/favorites')return {ids:[...favorites]}
 const [,kind,key,action]=path.split('/')
 if(action==='favorite'){if(favorites.has(+key))favorites.delete(+key);else favorites.add(+key);return {favorited:favorites.has(+key)}}
 if(action==='reviews'){
 const place=places.find(p=>p.id===+key)
 const invalid=message=>{throw Object.assign(Error(message),{errors:{review:[message]}})}
 if(!body.stayed)invalid('Please confirm that you stayed at or visited this place.')
 if(!Number.isInteger(body.rating)||body.rating<1||body.rating>5)invalid('Choose a rating from 1 to 5.')
 if(body.comment?.length>1000)invalid('Keep your review within 1,000 characters.')
 const review={id:place.id,user:this.user.name,created_at:new Date().toLocaleDateString('en-PH'),comment:body.comment,rating:body.rating,verified:false}
 place.reviews=[review]
 place.rating=review.rating
 place.reviews_count=1
 return review
 }
 if(action)throw Object.assign(Error('Contact and publishing are disabled in this preview.'),{errors:{}})
 if(key)return {data:places.find(p=>p.id===+key)}
 const q=new URLSearchParams(path.split('?')[1]),get=k=>q.get(k),ids=q.getAll('ids[]')
 const data=places.filter(p=>{
 if(ids.length&&!ids.includes(String(p.id))||get('saved')&&!favorites.has(p.id)||get('with_photos'))return false
 if(get('q')&&!(p.name+p.address+p.barangay).toLowerCase().includes(get('q').toLowerCase()))return false
 if(get('type')&&p.type!==get('type')||get('gender')&&p.gender!==get('gender'))return false
 if(p.price_max<+get('min_price')||get('max_price')&&p.price_min>+get('max_price')||get('available')&&!p.rooms_available)return false
 if(get('north')&&(p.lat>+get('north')||p.lat<+get('south')||p.lng>+get('east')||p.lng<+get('west')))return false
 p.distance_km=get('lat')?L.latLng(p.lat,p.lng).distanceTo([+get('lat'),+get('lng')])/1000:null
 return (!get('radius')||p.distance_km<=+get('radius'))&&q.getAll('amenities[]').every(a=>p.amenities.some(v=>v.id===+a))
 })
 data.sort((a,b)=>({nearest:a.distance_km-b.distance_km,price_asc:a.price_min-b.price_min,price_desc:b.price_min-a.price_min,rating:(b.rating||0)-(a.rating||0)}[get('sort')]??b.id-a.id))
 return {data,meta:{total:data.length}}
}}

