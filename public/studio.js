const $=id=>document.getElementById(id)
let data,featured,editing,saving=false
function node(tag,text,cls=''){
 const item=document.createElement(tag)
 item.textContent=text;item.className=cls
 return item
}
function button(text,run,cls='quiet'){
 const b=node('button',text,cls);b.type='button';b.onclick=run;return b
}
async function api(path='',payload){
 const r=await fetch('/api/admin'+path,payload?{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'1'},body:JSON.stringify(payload)}:{cache:'no-store'})
 if(r.status===401)location.reload()
 if(!r.ok)throw Error((await r.json().catch(()=>({}))).error||({409:'Another change was saved first. Refresh to review it.',422:'Feature another event before removing this one.',400:'Check the date, amounts and class times. Each time must be unique.',403:'Sign in with the approved team account.'})[r.status]||'Could not confirm the change. Refresh and try again.')
 return r.json()
}
const pages={overview:['home','Overview'],events:['events','Event calendar'],orders:['sales','Orders'],vendors:['vendors','Vendors'],ideas:['notes','Idea Box']}
const rail=document.querySelector('nav')
const tabs=Array.from(rail.querySelectorAll('button'))
const routes=Object.keys(pages)
const marker=node('div','','glider')
marker.setAttribute('aria-hidden','true')
rail.prepend(marker)
const horizontal=()=>getComputedStyle(rail).flexDirection==='row'
let selected=0,drag=null,ignoreClick=false
let keyboardTarget=null
function paint(i,offset=0){
 const b=tabs[i],row=horizontal()
 marker.style.width=b.offsetWidth+'px'
 marker.style.height=b.offsetHeight+'px'
 marker.style.transform='translate3d('+(b.offsetLeft+(row?offset:0))+'px,'+(b.offsetTop+(row?0:offset))+'px,0)'
 tabs.forEach((tab,j)=>tab.classList.toggle('aim',i===j))
}
function resetRail(){
 drag=null
 rail.classList.remove('dragging')
 paint(selected)
}
function fit(){
 rail.classList.remove('animated')
 resetRail()
 marker.getBoundingClientRect()
 rail.classList.add('animated')
}
new ResizeObserver(fit).observe(rail)
rail.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0)return
 ignoreClick=false
 const b=e.target.closest('button')
 if(!b)return
 const row=horizontal(),axis=row?'clientX':'clientY',dim=row?'width':'height',edge=row?'left':'top'
 const centers=tabs.map(t=>{const r=t.getBoundingClientRect();return r[edge]+r[dim]/2})
 drag={id:e.pointerId,b,axis,start:e[axis],centers,index:tabs.indexOf(b),moving:false}
})
rail.addEventListener('pointermove',e=>{
 const d=drag
 if(!d||d.id!==e.pointerId)return
 if(!d.moving){
  if(Math.abs(e[d.axis]-d.start)<5)return
  d.b.setPointerCapture(e.pointerId)
  rail.classList.add('dragging')
  d.moving=true
 }
 const x=Math.max(d.centers[0],Math.min(e[d.axis],d.centers.at(-1)))
 d.index=d.centers.reduce((best,c,i)=>Math.abs(c-x)<Math.abs(d.centers[best]-x)?i:best,0)
 paint(d.index,x-d.centers[d.index])
})
rail.addEventListener('pointerup',e=>{
 if(!drag||drag.id!==e.pointerId)return
 const {index,moving}=drag
 drag=null
 if(!moving)return
 ignoreClick=true
 rail.classList.remove('dragging')
 paint(index)
 tabs[index].focus({preventScroll:true})
 go(routes[index])
})
for(const type of ['pointercancel','lostpointercapture','pointerleave']){
 rail.addEventListener(type,e=>{
  if(drag?.id===e.pointerId&&(type!=='pointerleave'||!drag.moving))resetRail()
 })
}
rail.addEventListener('click',e=>{
 if(ignoreClick&&e.detail){e.preventDefault();e.stopPropagation();ignoreClick=false}
},true)
rail.addEventListener('keydown',e=>{
 const i=tabs.indexOf(e.target)
 if(i<0)return
 const keys={Home:0,End:tabs.length-1,ArrowUp:i-1,ArrowLeft:i-1,ArrowDown:i+1,ArrowRight:i+1}
 if(!Object.hasOwn(keys,e.key))return
 e.preventDefault()
 const next=(keys[e.key]+tabs.length)%tabs.length
 keyboardTarget=next
 tabs[next].focus({preventScroll:true})
 go(routes[next])
})
function navigate(key){
 hideContact()
 if(!Object.hasOwn(pages,key))key='overview'
 const [page,title]=pages[key]
 const next=routes.indexOf(key)
 document.documentElement.style.setProperty('--enter',(next<selected?-14:14)+'px')
 selected=next
 resetRail()
 $('hello').textContent=title
 for(const [k,[id]] of Object.entries(pages))$(id).hidden=k!==key
 document.querySelectorAll('nav button').forEach((b,i)=>b.setAttribute('aria-pressed',Object.keys(pages)[i]===key))
 if(key==='orders')loadOrders()
 if(key==='ideas')refreshNotes()
 window.scrollTo(0,0)
 if(keyboardTarget===selected)tabs[selected].focus({preventScroll:true})
 keyboardTarget=null
}
function go(key){
 if(location.hash==='#'+key)navigate(key)
 else location.hash=key
}
window.onhashchange=()=>navigate(location.hash.slice(1))
document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>go(Object.keys(pages)[i]))
$('more').onclick=()=>$('options').showModal()
$('brandHome').onclick=()=>go('overview')
$('applications').onclick=()=>{$('search').value='';$('filter').value='pending';list();go('vendors')}
$('notesLink').onclick=()=>go('ideas')
$('reviewLink').onclick=()=>{$('kind').value='review';$('query').value='';go('orders')}
$('sync').onclick=async()=>{
 $('sync').disabled=true
 await Promise.all([load(),refreshNotes(),...($('sales').hidden?[]:[loadOrders()])])
 $('sync').disabled=false
}
// Only opening Checkout setup or refreshing it should check the website's
// permissions. No Square request on initial load, checkout or check-in.
let accessRequest=0
async function showCustomerAccess(){
 const id=++accessRequest
 const note=$('customerAccess')
 note.hidden=!$('setup').open||!data||data.demo||data.mode==='prelaunch'
 note.textContent=''
 if(note.hidden)return
 const label=data.mode==='live'?'Square Customers':'Sandbox Customers'
 note.textContent=label+' · Checking access…'
 const {access}=await api('/customer-access',{}).catch(()=>({}))
 if(id!==accessRequest||!$('setup').open)return
 const labels={both:'Read and write confirmed',read:'Read only · Cannot create profiles',write:'Write only · Cannot check for duplicates',neither:'Read and write missing'}
 note.textContent=label+' · '+(labels[access]||'Access unverified')
}
$('setup').ontoggle=showCustomerAccess
$('testSquare').onclick=async()=>{
 $('testSquare').disabled=true
 $('result').textContent='Checking Square Sandbox…'
 try{
  await api('/verify-square',{})
  $('result').textContent='Sandbox token and location verified. Checkout and webhook delivery still need a test order.'
 }catch(e){$('result').textContent=e.message}
 finally{$('testSquare').disabled=false}
}
function inbox(){
 $('applications').hidden=!Number($('count').textContent)
 $('notesLink').hidden=!Number($('waiting').textContent)
 $('inbox').hidden=!data||($('applications').hidden&&$('notesLink').hidden&&$('reviewLink').hidden)
}
function overview(){
 const s=data.stats
 $('mode').hidden=data.mode==='live'&&!data.demo
 $('mode').textContent=data.demo?'Sample data':data.mode==='prelaunch'?'Prelaunch':data.mode==='sandbox'?'Sandbox':''
 document.querySelector('.art').hidden=featured.id!=='galentine'&&!data.demo
 $('meta').textContent=[featured.date?new Date(featured.date+'T12:00:00').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}):featured.when,featured.venue||'Houston',data.open?'Sales open':'Sales closed'].join('  ·  ')
 $('metrics').replaceChildren()
 for(const [label,value] of [['Tickets sold',s.sold],['Gross sales',cash(s.gross)],['Checked in',s.checked],['Open spots',featured.sessions.some(x=>x.capacity===null)?'TBD':featured.sessions.reduce((n,x,i)=>n+Math.max(0,x.capacity-s.classes[i].occupied),0)]]){
  const box=node('div','')
  box.append(node('small',label),node('strong',value))
  $('metrics').append(box)
 }
 $('journey').hidden=!data.journey
 if(data.journey){
  const j=data.journey
  $('steps').replaceChildren()
  for(const [label,value] of [['Page views',j.views],['Get tickets',j.starts],['Pay clicked',j.submits],['Paid visits',j.paid]]){
   const box=node('div','')
   box.append(node('small',label),node('strong',value))
   $('steps').append(box)
  }
  $('idle').textContent=j.idle+' unfinished after 30 min'
 }
 $('reviewLink').hidden=!s.review
 $('reviewCount').textContent=s.review+' to review ›'
 $('classes').replaceChildren()
 featured.sessions.forEach((x,i)=>{
  const r=s.classes[i],box=node('div','','slot'),row=node('div','','row')
  const [h,m]=x.at.split(':')
  row.append(node('strong',featured.date?((+h%12||12)+':'+m+(h>=12?' PM':' AM')):'Class '+(i+1)),node('small',[r.paid+' paid',r.occupied>r.paid?(r.occupied-r.paid)+' reserved':'',x.capacity===null?'Capacity TBD':Math.max(0,x.capacity-r.occupied)+' of '+x.capacity+' open'].filter(Boolean).join(' · ')))
  const bar=node('progress','')
  bar.max=x.capacity||1;bar.value=r.occupied;bar.setAttribute('aria-label','Reserved seats for class '+(i+1))
  box.append(row,bar);$('classes').append(box)
 })
 $('setupState').textContent=data.ready?'Configured':'Setup pending'
 if($('setup').open)showCustomerAccess()
 $('checks').replaceChildren()
 for(const [key,ok] of Object.entries(data.checks)){
  const row=node('div',key,'row')
  row.append(node('small',ok?'✓ Set':'Pending'))
  $('checks').append(row)
 }
 $('testSquare').hidden=data.mode!=='sandbox'||data.demo===true
 $('result').textContent=data.demo?'Preview only. No connection to Square.':'Settings show what’s saved. They do not verify payment or email delivery.'
}
let searching=false
async function findGuests(cursor){
 if(searching)return
 searching=true
 const box=$('matches'),message=$('guestStatus')
 if(!cursor)box.replaceChildren()
 message.textContent='Checking Square…'
 try{
  const result=await api('/square-guests',{action:'find',cursor})
  $('moreGuests')?.remove()
  for(const sale of result.matches){
   const card=node('form','','record')
   const input=node('input','')
   input.placeholder='Name for check-in'
   input.setAttribute('aria-label',input.placeholder)
   input.autocomplete='off';input.required=true;input.maxLength=100;input.value=sale.name
   const label=sale.qty===1?'1 guest':sale.qty+' guests'
   const submit=node('button',sale.review?'Hold for review':'Add '+label,'primary')
   const when=new Date(sale.date).toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'America/Chicago'})
   card.append(node('strong',sale.item),node('small',[when,sale.receipt?'#'+sale.receipt:'',cash(sale.total),label].filter(Boolean).join(' · ')))
   if(sale.review)card.append(node('small','Partial refund. Seats stay reserved and check-in is blocked.'))
   const controls=node('div','','guestActions')
   const error=node('small','')
   error.setAttribute('role','alert')
   controls.append(input,submit);card.append(controls,error);box.append(card)
   card.onsubmit=async ev=>{
    ev.preventDefault()
    if(submit.disabled||!input.value.trim())return
    if(sale.legacy&&!confirm('Confirm this listing was for Pilates & R&B on January 22 at 7 PM. Only add it if the receipt and class match.'))return
    submit.disabled=true
    try{
     const {review}=await api('/square-guests',{action:'add',confirmEvent:!!sale.legacy,payment:sale.payment,qty:sale.qty,total:sale.total,review:sale.review,name:input.value.trim()})
     card.remove()
     message.textContent=review?'Seats held for review.':label+' added to check-in. Availability updated.'
     $('kind').value='';$('query').value=''
     await Promise.all([load(),loadOrders()])
    }catch(e){error.textContent=e.message;submit.disabled=false}
   }
  }
  message.textContent=box.children.length?'Add only January 22 purchases from the old link. No charge or email.':'No new Pilates & R&B matches on this page. Compare with the original Square guest list.'
  if(result.cursor){
   const more=button('See older sales',()=>findGuests(result.cursor))
   more.id='moreGuests';box.append(more)
  }
 }catch(e){message.textContent=e.message}finally{searching=false}
}
$('findGuests').onclick=()=>findGuests()

// Contact details stay confined to one open order.
let activeContact
function hideContact(){
 if(!activeContact)return
 const {panel,content}=activeContact
 activeContact=null
 panel.open=false
 content.replaceChildren()
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)hideContact()})
window.addEventListener('pagehide',hideContact)
function buyerContact(ref){
 const panel=node('details','','waiverRows buyerContact')
 const content=node('div','')
 content.setAttribute('role','status')
 panel.append(node('summary','Buyer contact'),content)
 panel.ontoggle=async()=>{
  if(!panel.open){if(activeContact?.panel===panel)hideContact();return}
  hideContact()
  const current=activeContact={panel,content}
  content.textContent='Loading…'
  try{
   const {name,phone,email}=await api('/buyer-contact',{ref})
   if(activeContact!==current||!panel.open||!panel.isConnected)return
   const row=node('div','','row')
   const number=node('a',phone)
   number.href='tel:'+phone.replace(/[^0-9+]/g,'')
   row.append(node('strong',name),number)
   if(email)row.append(node('span',email,'buyerEmail'))
   content.replaceChildren(row)
  }catch(e){if(activeContact===current)content.textContent=e.message}
 }
 return panel
}
function ct(ms){
 return new Date(ms).toLocaleString('en-US',{timeZone:'America/Chicago',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+' CT'
}
function classLabel(o){
 if(!o.day||!o.time)return 'Class time pending'
 const [hour,minute]=o.time.split(':')
 return new Date(o.day+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})+' · '+(+hour%12||12)+':'+minute+(+hour<12?' AM':' PM')
}
let cachedOrders=[],orderVersion=0
function seatChanges(o,pane){
 for(const entry of o.changes||[]){
  const detail=entry.ids.length?'Released '+entry.ids.join(', '):'All remaining seats kept'
  pane.append(node('small',detail+' · '+entry.action+' · '+ct(entry.at)))
 }
 if(!o.canAdjust||data?.demo||data?.mode==='prelaunch'||!o.refundReview&&!o.waivers?.some(w=>!w.entered&&!w.released))return
 const review=o.refundReview,edit=node('details','','seatEdit')
 edit.append(node('summary',review?'Review partial refund':'Release a ticket'))
 edit.append(node('small',review?
  'Square refunded '+cash(o.refunded)+' in total. Select only tickets being returned. The others stay valid.':
  'For a confirmed cancellation. Releasing a ticket disables its code and frees the spot. No money moves in Square.'))
 const choices=[]
 for(const w of o.waivers||[]){
  if(w.released||w.entered)continue
  const label=node('label',''),input=node('input','')
  input.type='checkbox';input.value=w.id
  choices.push(input)
  label.append(input,node('span',(w.name?w.name+' · ':'')+w.id))
  edit.append(label)
 }
 const submit=button('Release selected',async()=>{
  const ids=choices.filter(i=>i.checked).map(i=>i.value)
  if(!ids.length&&!review)return
  const msg=ids.length?'Release '+ids.join(', ')+'? The codes will stop working. Seats can be resold while sales are open.':'Confirm this refund leaves all remaining tickets valid?'
  if(!confirm(msg+' No refund or email will be sent.'))return
  submit.disabled=true
  try{
   await api('/adjust-seats',{ref:o.ref,version:o.version,refunded:o.refunded,ids,keepAll:!ids.length,
    confirm:review?'resolve refund':'release seats'})
   await Promise.all([load(),loadOrders()])
  }catch(err){window.alert(err.message);submit.disabled=false}
 },'quiet')
 function choice(){
  const n=choices.filter(i=>i.checked).length
  submit.disabled=!n&&!review
  submit.textContent=n?'Release '+n+(n===1?' seat':' seats'):review?'Keep remaining seats':'Release selected'
 }
 for(const input of choices)input.onchange=choice
 choice()
 edit.append(submit)
 pane.append(edit)
}
function renderOrders(){
 hideContact()
 const list=$('orders'),q=$('query').value.trim().toLowerCase()
 list.replaceChildren()
 for(const o of cachedOrders){
  const kind=$('kind').value,seats=(o.waivers||[]).filter(w=>!w.released),arrived=seats.filter(w=>w.entered).length
  const active=o.remaining??o.quantity
  if(kind==='bookings'){
   if(!['paid','review','processing'].includes(o.status))continue
  }else if(kind==='arrived'||kind==='waiting'){
   if(o.status!=='paid'||(kind==='arrived'?!arrived:arrived===seats.length))continue
  }else if(kind&&o.status!==kind&&!(kind==='review'&&o.status==='processing'&&o.expires<=Date.now()))continue
  if(![o.title,o.ref.slice(-6),o.name,o.receipt,...(o.waivers||[]).flatMap(w=>[w.name,w.id])].join(' ').toLowerCase().includes(q.replace(/^#/,'')))continue
  const card=node('details','','order')
  const summary=node('summary',''),identity=node('div',''),price=node('div','','price')
  const suffix=active===1?' seat':' seats'
  const signed=seats.filter(s=>s.signedAt).length
  const state=o.status!=='paid'?o.status:arrived===active?'Checked in':arrived?arrived+' of '+active+' in':signed<active?'Waiver due':'Paid'
  const ref=o.receipt?'#'+o.receipt:'#'+o.ref.slice(-6).toUpperCase()
  identity.append(node('strong',o.name||o.title),node('small',(o.name?o.title:ref)+' · '+(o.status==='refunded'?o.quantity+' refunded':active+suffix)))
  price.append(node('strong',cash(o.total)),node('small',state,arrived&&o.status==='paid'?'done':''))
  summary.append(identity,price)
  const pane=node('div','','orderBody')
  const description=[ref,classLabel(o),o.status==='held'?'Held until '+ct(o.expires):o.status==='paid'?'Paid':''].filter(Boolean).join(' · ')
  pane.append(node('small',description))
  if(o.refunded)pane.append(node('small',cash(o.refunded)+' refunded · '+cash(o.total-o.refunded)+' remaining'))
  if(o.status==='processing')pane.append(node('small','Seat held until Square confirms the payment outcome.'))
  if(o.refundReview)pane.append(node('small','Check-in paused until the returned tickets are identified.'))
  seatChanges(o,pane)
  card.append(summary,pane)
  card.ontoggle=()=>{
   if(card.open){
    for(const other of list.querySelectorAll('details.order[open]'))if(other!==card)other.open=false
   }else if(activeContact&&card.contains(activeContact.panel))hideContact()
  }
  list.append(card)
  if(o.linked){
   const reconcile=button('Refresh payment from Square',async()=>{
    if(!confirm('Recheck this payment in Square? A newly confirmed payment can issue tickets and send the original email.'))return
    reconcile.disabled=true
    try{await loadOrders(o.ref)}finally{reconcile.disabled=false}
   },'plain')
   pane.append(reconcile)
  }
  if(o.status==='paid'){
   const info=node('div','','row delivery')
   if(o.external)info.append(node('small','Imported from Square · Share each waiver link below.'))
   else{
    const accepted=o.mail?.acceptedAt
    const when=accepted?new Date(accepted).toLocaleString('en-US',{timeZone:'America/Chicago',dateStyle:'medium',timeStyle:'short'})+' CT':''
    info.append(node('small',accepted?['Email accepted',when].filter(Boolean).join(' · '):'Email acceptance unconfirmed'))
    const resend=button('Resend Email',async()=>{
     if(!confirm('Send active tickets and the agreement to the original booking email?'))return
     resend.disabled=true
     try{
      const {delivery}=await api('/tickets-email',{ref:o.ref})
      if(delivery==='disabled')throw Error('Email is disabled here.')
      await loadOrders()
     }catch(e){window.alert(e.message)}
     finally{resend.disabled=false}
    })
    info.append(resend)
   }
   if(!o.external){
    const linkState=o.directory==='linked'?'Square confirmed the customer link.':o.directory==='check'?'Check the buyer in Square Customers. The payment did not confirm a matching profile.':'Customer link unverified. Check Square Customers.'
    pane.prepend(node('small',linkState,o.directory==='linked'?'done':''),buyerContact(o.ref))
   }
   pane.append(info)
  }
  if(o.waivers?.length){
   const panel=node('div','','waiverRows seats')
   const count=seats.filter(w=>w.signedAt).length
   panel.append(node('small',count+' of '+seats.length+' signed · '+arrived+' checked in'))
   for(const w of o.waivers){
    const row=node('div','','row'),info=node('div','')
    const when=w.signedAt?new Date(w.signedAt).toLocaleString('en-US',{timeZone:'America/Chicago',dateStyle:'medium',timeStyle:'short'})+' CT':w.entered?'Already admitted':'Awaiting signature'
    info.append(node('strong',w.name||w.id),node('small',(w.name?w.id+' · ':'')+when))
    const detail=w.released?'Released':w.entered?'Checked in'+(w.enteredAt?' · '+ct(w.enteredAt):'')+(w.via==='scan'?' · QR':w.via==='list'?' · Guest list':''):w.correctedAt?'Entry undone · '+ct(w.correctedAt):o.status==='paid'?'Not checked in':''
    if(detail)info.append(node('small',detail,w.entered?'done':''))
    row.append(info)
    if(w.signedAt||o.status==='paid'&&!w.entered&&!w.released){
     const buttonText=w.signedAt?'Download':'Copy link'
     const control=button(buttonText,async()=>{
      control.disabled=true
      try{
       const data=await api('/waiver',{ref:o.ref,id:w.id})
       if(data.url){
        try{await navigator.clipboard.writeText(data.url);control.textContent='Copied'}
        catch{window.prompt('Copy this guest’s private link',data.url)}
       }else{
        const {downloadCopy}=await import('/waiver-copy.js?v=1')
        downloadCopy(data)
        if(!w.signedAt)await loadOrders()
       }
      }catch(e){window.alert(e.message)}
      finally{control.disabled=false}
     })
     row.append(control)
    }
    panel.append(row)
   }
   pane.append(panel)
  }
 }
 if(!list.children.length)list.append(node('p',!cachedOrders.length?'No orders yet.':$('kind').value==='bookings'?'No matching bookings. Choose All orders to include unpaid or refunded orders.':'No matching orders.','note'))
}
$('query').oninput=$('kind').onchange=renderOrders

async function loadOrders(ref){
 const version=++orderVersion

 try{
  if(ref){await api('/orders',{ref});await load()}
  const {orders,canImport}=await api('/orders')
  if(version!==orderVersion)return
  $('legacy').hidden=!canImport
  $('findGuests').disabled=!canImport
  if(!canImport)$('guestStatus').textContent='Connect Square to add earlier bookings.'
  $('orderTitle').textContent='Orders'
  cachedOrders=orders;renderOrders()
 }catch(err){if(version===orderVersion){hideContact();cachedOrders=[];$('orders').textContent=err.message}}

}
const cash=n=>'$'+(n/100).toFixed(2)
function describe(e){
 const total=e.sessions.reduce((a,s)=>a+s.capacity,0)
 const seats=e.sessions.some(s=>s.capacity===null)?'Capacity TBD':total+(total===1?' seat':' seats')
 return [e.date?new Date(e.date+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):e.when,e.accepted?cash(e.price+e.fee):'Terms pending',seats].join(' · ')
}
function record(parent,tag,name,sub,action){
 const row=node('div','','row record'),text=node('div','')
 text.append(node('span',tag,'eyebrow'),node('h3',name),node('small',sub));row.append(text,action);parent.append(row)
}
async function load(message=''){
 try{
  data=await api()
  $('installMode').textContent=data.mode==='prelaunch'?'Prelaunch · Sales and vendor applications closed':(data.mode==='live'?'Production':'Sandbox · Test payments only')+' · '+(data.ready?'Events require approval and a sales window.':'Checkout disabled. Review server configuration.')
  $('content').hidden=false
  featured=data.events.find(e=>e.state==='featured')
  $('title').textContent=featured.title
  overview()
  $('manage').onclick=()=>edit(featured)
  $('schedule').replaceChildren()
  for(const e of data.events)record($('schedule'),e.state,e.title,describe(e),button('Edit',()=>edit(e)))
  $('count').textContent=data.vendors.filter(v=>v.status==='pending').length
  inbox()
  list()
  $('status').textContent=message
 }catch(e){$('status').textContent=e.message;$('status').append(button('Reload',()=>load()))}
}
function list(){
 if(!data)return
 const status=$('filter').value,q=$('search').value.trim().toLowerCase()
 const rows=data.vendors.filter(v=>(!status||status===v.status)&&[v.email,v.brand,v.profile,v.offer].join(' ').toLowerCase().includes(q))
 $('list').replaceChildren()
 if(!rows.length){
  const empty=node('div','','empty')
  empty.append(node('h3',q?'No matches':status==='pending'?'All caught up':'No applications here'))
  if(!q&&status==='pending')empty.append(node('p','New vendor applications will appear here.','note'))
  $('list').append(empty)
 }
 for(const v of rows)record($('list'),v.status,v.brand,[v.interest,...(v.spots||[]).filter(s=>s.digest).map(s=>s.title+(s.booked?' · Booked':' · Invited'))].join(' · '),button(v.status==='pending'?'Review':'View',()=>review(v)))
}
$('filter').onchange=$('search').oninput=list
for(const close of document.querySelectorAll('.x'))close.onclick=()=>close.closest('dialog').close()
function review(v){
 $('decisions').hidden=false
 $('brand').textContent=v.brand
 const mail=node('a',v.email);mail.href='mailto:'+encodeURIComponent(v.email)
 $('vendorInfo').replaceChildren(node('small',v.status.toUpperCase()+' · Received '+v.submitted_at.slice(0,10)),node('p',v.interest),node('p',v.offer),node('p',v.profile),mail)
 const error=node('div','','error')
 $('decisions').replaceChildren(error)
 for(const [state,label] of [['pending','Reopen'],['declined','Decline'],['approved','Approve']]){
  if(state===v.status)continue
  $('decisions').append(button(label,async()=>{
   if(saving)return
   saving=true
   try{
    await api('/vendor',{id:v.id,previous:v.status,status:state})
    $('review').close()
    await load(v.brand+' · '+(state==='pending'?'Reopened':state)+'.')
   }catch(e){error.textContent=e.message}finally{saving=false}
  },state==='approved'?'primary':'quiet'))
 }
 renderBooking(v)
 if(!$('review').open)$('review').showModal()
}
const field=k=>$('fields').elements.namedItem(k)
function slot({at='',duration=45,capacity=null}={}){
 const row=node('div','','session')
 row.innerHTML='<label>Start<input type="time" required></label><label>Minutes<input type="number" min="1" max="600" inputmode="numeric" placeholder="Optional"></label><label>Seats<input type="number" min="0" max="10000" inputmode="numeric" placeholder="TBD"></label>'
 const inputs=row.querySelectorAll('input')
 inputs[0].value=at;inputs[1].value=duration??'';inputs[2].value=capacity??''
 const b=button('×',()=>{row.remove();calc()},'')
 b.setAttribute('aria-label','Remove class')
 row.append(b);$('times').append(row)
 calc()
}
function calc(){
 const rows=$('times').children
 for(const row of rows)row.querySelector('button').disabled=rows.length===1
 $('addSlot').disabled=rows.length>=12
 $('total').textContent=cash(Math.round(field('price').value*100)+Math.round(field('fee').value*100))+' per person, including fees'
 $('replace').textContent=field('state').value==='featured'?(editing.id===featured.id?'Saving updates the site and ticket settings.':'This replaces '+featured.title+' on the site. The previous event becomes a draft. Check-in follows the featured event.'):'Only featured events appear on the site.'
}
function edit(e){
 $('editTitle').textContent=e?'Edit event':'New event'
 editing=e||{id:crypto.randomUUID(),title:'',date:'',when:'',venue:'',price:featured.price,fee:featured.fee,limit:featured.limit,state:'draft',sessions:[{}]}
 for(const k of ['title','date','when','opens','closes','address','waiver','waiverVersion','venue','limit','state','price','fee'])field(k).value=['price','fee'].includes(k)?(editing[k]/100).toFixed(2):(editing[k]??'')
 if(editing.id==='candlelight-2027'&&!editing.opens&&!editing.closes){
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date()).map(p=>[p.type,p.value]))
  field('opens').value=parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute
  field('closes').value='2027-01-22T19:00'
 }
 field('accepted').checked=!!editing.accepted
 $('times').replaceChildren()
 editing.sessions.forEach(slot)
 $('warning').textContent=''
 $('editor').showModal();$('editor').scrollTop=0
}
$('create').onclick=()=>edit()
$('fields').oninput=calc
$('addSlot').onclick=()=>slot()
$('cancel').onclick=()=>$('editor').close()
$('fields').onsubmit=async e=>{
 e.preventDefault()
 if(saving)return
 const event={id:editing.id,accepted:field('accepted').checked}
 for(const k of ['title','date','when','opens','closes','address','waiver','waiverVersion','venue','state'])event[k]=field(k).value.trim()
 if((event.opens||event.closes)&&(!event.date||!event.opens||!event.closes||event.closes<=event.opens)){
  $('warning').textContent='Set the event date and both sales times, or clear both sales times.';return
 }
 event.when||='Coming soon'
 for(const k of ['price','fee'])event[k]=Math.round(field(k).value*100)
 event.limit=+field('limit').value
 event.sessions=Array.from($('times').children,row=>{
  const [at,duration,capacity]=row.querySelectorAll('input')
  return {at:at.value,duration:duration.value?+duration.value:null,capacity:capacity.value===''?null:+capacity.value}
 })
 saving=true
 try{
  await api('/event',{revision:data.revision,event})
  $('editor').close();go('events')
  await load('Saved '+event.title+'.');loadOrders()
 }catch(err){$('warning').textContent=err.message}finally{saving=false}
}


// A sealed note stays on the server until the owner draws it.
let noteSet=[],drawing=false,drawKey=null,version=0
const showNotes=()=>{
 const target=$('drawHistory'),filter=$('noteFilter').value
 target.replaceChildren()
 const selected=noteSet.filter(n=>!filter?n.state!=='archived':filter==='featured'?n.featured:n.state===filter)
 if(!selected.length)target.append(node('p',filter?'No notes here yet.':'Your first draw will appear here.','note'))
 for(const n of selected){
  const sub=n.idea.slice(0,120)+(n.idea.length>120?'…':'')
  record(target,n.topic+' · '+n.state+(n.featured?' · Featured':''),n.author,sub,button('Read',()=>unfold(n)))
 }
}
$('noteFilter').onchange=showNotes
async function refreshNotes(){
 const current=++version
 try{
  const {count,notes}=await api('/ideas')
  if(current!==version)return
  noteSet=notes
  $('waiting').textContent=count
  inbox()
  $('pool').textContent=count===1?'One note waiting':count?count+' notes waiting':'All caught up'
  $('drawHint').textContent=count?'Each note gets one turn.':'New notes will collect here.'
  $('draw').textContent=count?'Draw a note':'Check for notes'
  $('draw').disabled=false
  document.querySelector('.drawingRoom .notelet').hidden=!count
  showNotes()
 }catch{
  $('drawHint').textContent='Couldn’t load the box. Try again.'
  $('draw').textContent='Try again'
  $('draw').disabled=false
 }
}
function unfold(n){
 $('fromName').textContent='With love, '+n.author
 $('noteTopic').textContent=n.topic
 $('prose').textContent=n.idea
 $('noteProblem').textContent=''
 $('consentNote').textContent=n.featured?'Featured on the website.':n.permission?'You can feature this note with the writer’s first name.':'For hosts only. The writer chose to keep this private.'
 const tray=$('noteActions')
 tray.replaceChildren()
 const action=(title,patch,primary=false)=>tray.append(button(title,async()=>{
  if(saving)return
  if(patch.feature===true&&!confirm('Show this note and the first name on the site? Check the text for personal details before publishing.'))return
  saving=true
  try{
   await api('/ideas/update',{id:n.id,previous:n.state,...patch})
   $('unfold').close()
   await refreshNotes()
  }catch(err){$('noteProblem').textContent=err.message}
  finally{saving=false}
 },primary?'primary':'quiet'))
 if(n.state==='archived')action('Restore',{state:'drawn'},true)
 else{
  if(n.state!=='saved')action('Save idea',{state:'saved'},true)
  if(n.state!=='used')action('Mark as used',{state:'used'},n.state==='saved')
  if(n.state!=='drawn')action('Move to drawn',{state:'drawn'})
  if(n.permission)action(n.featured?'Remove from site':'Feature on site',{feature:!n.featured})
  action('Archive',{state:'archived'})
 }
 $('unfold').showModal()
 $('unfold').scrollTop=0
}
$('draw').onclick=async()=>{
 if(drawing)return
 if(!Number($('waiting').textContent)&&!drawKey)return refreshNotes()
 drawing=true
 $('draw').disabled=true
 drawKey||=crypto.randomUUID()
 try{
  const {note}=await api('/ideas/draw',{key:drawKey})
  drawKey=null
  if(note){
   const slip=document.querySelector('.drawingRoom .notelet')
   if(matchMedia('(prefers-reduced-motion:no-preference)').matches){
    await slip.animate([{transform:'translateY(94%) rotate(0)'},{transform:'rotate(-4deg)'},{transform:'translateY(-81%) rotate(5deg)'}],{duration:780,easing:'cubic-bezier(.2,.84,.32,1)'}).finished.catch(()=>{})
   }
   if(!$('notes').hidden&&!document.querySelector('dialog[open]'))unfold(note)
  }
  await refreshNotes()
 }catch{
  $('drawHint').textContent='Try again to finish this draw.'
  $('draw').disabled=false
 }finally{drawing=false}
}
navigate(location.hash.slice(1))
if($('notes').hidden)refreshNotes()
load()
function renderBooking(v){
 const box=$('booking')
 box.replaceChildren()
 if(v.status!=='approved'||v.interest==='Website feature only')return
 const current=v.spots?.find(s=>s.event===featured.id)
 const active=(v.spots||[]).filter(s=>s.digest)
 $('decisions').hidden=active.length>0
 async function update(action,spot){
  if(saving)return
  saving=true
  try{
   const result=await api('/vendor-link',{id:v.id,event:spot?.event||featured.id,version:spot?.version||0,action})
   await load()
   const fresh=data.vendors.find(x=>x.id===v.id)
   if(fresh)renderBooking(fresh)
   if(result.code){
    const input=node('input','')
    input.readOnly=true
    input.setAttribute('aria-label','Private vendor link')
    input.value=location.origin+'/vendors#'+result.code
    const copy=button('Copy private link',async()=>{
     try{await navigator.clipboard.writeText(input.value);copy.textContent='Copied'}
     catch{input.select();copy.textContent='Select and copy manually'}
    },'primary')
    box.append(node('p','Copy now. Share only with this vendor. Anyone with the link can reserve.','note'),input,copy)
   }
  }catch(e){box.append(node('p',e.message,'error'))}
  finally{saving=false}
 }
 for(const s of active){
  box.append(node('p',s.title+' · '+s.date+(s.booked?' · Booked':' · Invited')))
  if(!s.booked)box.append(button('Revoke link',()=>{if(confirm('Disable this invitation?'))update('revoke',s)}))
 }
 if(current?.booked)return
 box.append(node('p',featured.title+' · '+(featured.date||'Date pending'),'note'))
 if(!featured.date){box.append(node('p','Set the event date to invite vendors.'));return}
 box.append(node('p','One invitation offers one spot. No payment is collected.','note'))
 box.append(button(current?.digest?'Replace private link':'Create booking link',()=>{
  if(!current?.digest||confirm('Disable the previous link and make a new one?'))update('issue',current)
 },'primary'))
}

async function endSession(action){
 hideContact()
 try{await api('/session',{action});location.reload()}
 catch{alert('Could not sign out. Check your connection and try again.')}
}
$('lockStudio').onclick=()=>endSession('lock')
$('forgetStudio').onclick=()=>endSession('forget')
// Refresh counts quietly. Leave open guest records, edits and search intact.
// The server limits reconciliation across devices to one batch per minute.
let polling=false,nextSweep=0
async function refreshSeats(){
 if(polling||document.hidden||!data||data.demo||data.mode==='prelaunch'||document.querySelector('dialog[open]'))return
 if($('home').hidden&&$('sales').hidden)return
 polling=true
 let notice=''
 try{
  if(data.ready&&Date.now()>=nextSweep){
   nextSweep=Date.now()+60000
   try{
    const result=await api('/sync-payments',{})
    if(result.unverified)notice='Some payments still need a Square check.'
   }catch{notice='Square refresh pending. Showing saved records.'}
  }
  if(!$('home').hidden&&!document.querySelector('dialog[open]'))await load(notice)
  if(!$('sales').hidden&&!$('orders').querySelector('details[open]')&&!$('query').value)await loadOrders()
 }finally{polling=false}
}
setInterval(refreshSeats,20000)
addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
document.addEventListener('visibilitychange',()=>{
 if(!document.hidden&&!$('sales').hidden)loadOrders()
 if(!document.hidden&&!$('home').hidden)load()
})
