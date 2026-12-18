// Temporary staging-only integration exercise using 3445f20 unchanged.
// The timer is the sole initiator. Each sale and refund is separately locked.
import {handle} from './worker.mjs'
import {hash,configuration,verifySig} from './lib/core.mjs'
import {hostedStore,change} from './lib/store.mjs'
import {initial} from './lib/rules.mjs'
import {confirmation} from './lib/mail.mjs'
import {buildOrder,reserve} from './public/ticketing.js'
const site='https://pshtx-stage-7d3b636e22.pilatessocialhtx.workers.dev'
const api='https://connect.squareupsandbox.com/v2/'
const scope='checkout-18dec-450386'
const active=e=>e.PSHTX_CONTEXT==='sandbox'&&e.SANDBOX_ID==='aileen-stage'&&e.SANDBOX_URL===site&&
 Date.now()>=Date.parse('2026-12-18T23:15Z')&&Date.now()<Date.parse('2026-12-19T00:30Z')
const db=e=>hostedStore(e.DB,'pshtx-v2-sandbox-'+scope)
const keys=['450386f6-64e2-405a-8434-3b61da620667','26f3483a-43f5-4d50-a7b5-ae9944644d8c']
const refs=keys.map(k=>'R'+hash(k).slice(0,32))
const opts={onlyIfNew:true}
const fixture={name:'Harper Sandbox',firstName:'Harper',lastName:'Sandbox',email:'harper.flow450386@example.com',phone:'+17135550163'}
const event={...initial,opens:'2026-12-15T00:00',closes:'2027-01-22T18:00',accepted:true,waiver:'Fictional event. Test agreement only.',waiverVersion:'sandbox-1',venue:'Test studio',address:'Test room',sessions:[{at:'19:00',duration:null,capacity:35}]}
function settings(e){
 return {...e,SANDBOX_ID:scope,SANDBOX_RESEND_API_KEY:null,SANDBOX_EMAIL_FROM:null,SANDBOX_INBOX:null,SANDBOX_OWNER_PASSWORD:crypto.randomUUID()}
}
const pause=ms=>new Promise(r=>setTimeout(r,ms))
function ensure(x){if(!x)throw Error('Check did not pass')}
const save=(s,v)=>change(s,'validation',{},o=>{Object.assign(o,v)})
// Only flags + counters from this fictional exercise can appear. Never echo a
// provider response, user input, payment or customer IDs, credentials or passes.
export async function report(e){
 if(!active(e))return new Response(null,{status:404})
 const s=db(e),result=await s.get('validation')||{},cal=await s.get('meta:calendar')
 const hooks=await s.get('callbacks')||{}
 const r={...result,...hooks,firstRefunded:cal?.claims[refs[0]]?.status==='refunded',secondPaid:cal?.claims[refs[1]]?.status==='paid'}
 const flags=Object.fromEntries(Object.entries(r).filter(([k,v])=>/^[a-zA-Z][a-zA-Z0-9]+$/.test(k)&&(typeof v==='boolean'||Number.isSafeInteger(v))))
 return new Response('Square Sandbox only · 3445f20\n'+JSON.stringify(flags,null,2),{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'private,no-store','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'}})
}
// Route only actual, signed Square events for these two synthetic orders to
// this private namespace. Other sandbox callbacks still use the regular app.
export async function callback(req,e){
 if(!active(e))return
 const env=settings(e),cfg=configuration(env,site)
 const raw=await req.clone().text()
 if(!verifySig(cfg,raw,req.headers.get('x-square-hmacsha256-signature')))return
 const obj=JSON.parse(raw)?.data?.object
 const p=obj?.payment,f=obj?.refund
 if(!p&&!f)return
 const s=db(e)
 let index=p?refs.indexOf(p.reference_id):-1
 if(index<0){
  const c=await s.get('meta:calendar')
  index=refs.findIndex(ref=>c?.claims[ref]?.paymentId&&c.claims[ref].paymentId===(p?.id||f?.payment_id))
 }
 if(index<0)return
 const row=await s.get('reg:'+refs[index])
 if(!row?.order_id||p&&row.order_id!==p.order_id)return
 const res=await handle(req,{},env,s,(url,options)=>{
  ensure(url===api+'payments/'+encodeURIComponent(f?.payment_id)&&options.method==='GET')
  return fetch(url,{...options,redirect:'manual'})
 })
 if(res.ok&&(p||f).status==='COMPLETED'){
  await change(s,'callbacks',{},a=>{a[f?'refundWebhook':index?'paymentWebhook2':'paymentWebhook1']=true})
 }
 return res
}
export async function exercise(e){
 if(!active(e))return
 const s=db(e),env=settings(e),cfg=configuration(env,site)
 const old=await s.get('validation')||{}
 if(old.done)return
 let step=1,failStatus=0,paymentRequests=0,created=0
 const mark=async(n,flags={})=>{step=n;await save(s,{step,failStatus:0,failed:false,...flags})}
 try{
  ensure(!cfg.live&&cfg.host+'/v2/'===api&&cfg.ready&&cfg.embedded&&cfg.enable&&!cfg.maintenance&&cfg.appId)
  const remote=async(url,init)=>{
   ensure(url.startsWith(api)&&!url.includes('..')&&['GET','POST'].includes(init.method))
   if(init.method==='POST'){
    const data=JSON.parse(init.body),path=url.slice(api.length)
    ensure(['orders','payments','customers','customers/search','orders/search','refunds'].includes(path))
    if(path==='customers'){ensure(data.email_address===fixture.email&&data.phone_number===fixture.phone);created++}
    if(path==='orders'||path==='payments'){
     const i=refs.indexOf(data.idempotency_key)
     ensure(i>=0)
     if(path==='orders')ensure(data.order.reference_id===refs[i]&&!data.order.fulfillments&&data.order.location_id===cfg.location)
     if(path==='payments'){
      ensure(data.source_id==='cnon:card-nonce-ok'&&data.customer_id&&data.buyer_phone_number===fixture.phone&&data.amount_money.amount===4150*(1+i)&&data.location_id===cfg.location&&data.reference_id===refs[i])
      paymentRequests++
     }
    }
    if(path==='refunds')ensure(data.idempotency_key==='refund-'+keys[0]&&data.amount_money.amount===4150&&data.payment_id===(await s.get('meta:calendar')).claims[refs[0]].paymentId)
   }
   const response=await fetch(url,{...init,redirect:'manual'})
   if(!response.ok)failStatus=response.status
   return response
  }
  async function square(path,data){
   const res=await remote(api+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+cfg.token,'Content-Type':'application/json','Square-Version':'2025-01-23'},body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(9500)})
   ensure(res.ok)
   return res.json()
  }
  const send=async(path,init={})=>{
   const headers={authorization:'Basic '+Buffer.from('owner:'+cfg.owner).toString('base64'),'x-studio':'1',origin:site,'content-type':'application/json'}
   const req=new Request(site+path,{method:init.method||'GET',body:init.body,headers})
   const response=await handle(req,{ip:'sandbox-exercise'},env,s,remote)
   if(!response.ok)failStatus=failStatus||response.status
   return response
  }
  async function call(path,data){
   const r=await send('/api/'+path,data?{method:'POST',body:JSON.stringify(data)}:{})
   ensure(r.ok)
   return r.json()
  }
  const list=async()=>{const result=await call('admin/orders');ensure(result.mode==='sandbox');return result.orders}
  const info=async()=>{const a=await call('admin');ensure(a.mode==='sandbox');return a.stats}
  const state=async()=> (await s.get('meta:calendar')).claims
  const search=async field=>square('customers/search',{limit:3,query:{filter:{[field]:{exact:field==='email_address'?fixture.email:fixture.phone}}}})
  const profile=async id=>{
   const [email,phone]=await Promise.all([search('email_address'),search('phone_number')])
   return [email,phone].every(x=>!x.cursor&&(id?x.customers?.length===1&&x.customers[0].id===id:!(x.customers?.length)))
  }
  if(!old.started){
   await mark(2)
   ensure(await profile(null))
   await call('admin/event',{revision:0,event})
   await mark(3,{started:true,clearDirectory:true})
  }
  const rows=[]
  for(const i of [0,1]){
   const ref=refs[i],qty=i+1,price=qty*4150,n=10+10*i
   let a=(await state())[ref]
   if(!a?.paymentId){
    await mark(n)
    if(i)ensure(await profile(rows[0].customer))
    const featured=await call('ticket-event')
    ensure(featured.mode==='sandbox'&&featured.square&&featured.id===event.id&&featured.price+featured.fee===4150)
    const order=buildOrder(featured,1,qty,true,keys[i],fixture)
    const before=created
    const {receipt}=await reserve(featured,order,send)
    ensure(receipt.split('.')[0]===ref)
    const r=await s.get('reg:'+ref)
    await mark(n+1,{['newContact'+qty]:created>before,['profileResolved'+qty]:!!r.squareCustomerId})
    ensure(r.order_id&&r.squareCustomerId&&(!i||r.squareCustomerId===rows[0].customer))
    const beforePay=paymentRequests
    const input={receipt,source:'cnon:card-nonce-ok'}
    ensure((await s.setJSON('simulate-payment-'+i,{once:true},opts)).modified)
    await call('pay',input)
    await call('pay',input)
    ensure(paymentRequests===beforePay+1)
    a=(await state())[ref]
    ensure(a.status==='paid'&&a.paymentId)
    await mark(n+2,{['singleCharge'+qty]:true})
   }
   const r=await s.get('reg:'+ref)
   const id=r.order_id,customer=r.squareCustomerId,paidId=a.paymentId
   rows.push({id,customer,paidId,ref,r})
   if(old['linked'+qty])continue
   const {payment:p}=await square('payments/'+encodeURIComponent(paidId))
   ensure(p.id===paidId&&p.order_id===id&&p.customer_id===customer&&p.location_id===cfg.location&&p.reference_id===ref&&p.status==='COMPLETED'&&p.amount_money.amount===price&&p.amount_money.currency==='USD')
   await mark(n+3,{['paymentMatch'+qty]:true,['paymentPhone'+qty]:p.buyer_phone_number===fixture.phone})
   const {order:o}=await square('orders/'+encodeURIComponent(id))
   ensure(o.id===id&&o.reference_id===ref&&o.customer_id===customer&&o.location_id===cfg.location&&o.total_money.amount===price&&o.total_money.currency==='USD'&&!o.fulfillments?.length&&o.state==='COMPLETED'&&o.tenders.some(t=>(t.payment_id||t.id)===paidId))
   await mark(n+4,{['paidOrder'+qty]:true})
   const {customer:c}=await square('customers/'+encodeURIComponent(customer))
   ensure(c.id===customer&&c.given_name+' '+c.family_name===fixture.name&&c.email_address===fixture.email&&c.phone_number?.replace(/\D/g,'').replace(/^1/,'')==='7135550163')
   let found=false
   for(const ms of [0,2000,5000,12000]){if(ms)await pause(ms);if(await profile(customer)){found=true;break}}
   ensure(found)
   await mark(n+5,{['oneProfile'+qty]:true})
   const status=await call('status?ref='+ref+'.'+r.receipt)
   const b=(await list()).find(x=>x.ref===ref),contact=await call('admin/buyer-contact',{ref})
   ensure(b?.linked&&b.directory==='linked'&&b.name===fixture.name&&b.total===price&&b.status==='paid'&&b.quantity===qty&&contact.email===fixture.email&&contact.phone===fixture.phone&&contact.name===fixture.name)
   ensure(status.status==='paid'&&status.ids.length===qty&&status.qrs.length===qty&&new Set(status.qrs).size===qty&&status.qrs.every(x=>x.startsWith('data:image/png;base64,'))&&status.seats.every((t,j)=>t.signed===(j===0)&&b.waivers[j].id===t.id))
   await mark(n+6,{['studio'+qty]:true,['passes'+qty]:true})
   const mail=await confirmation(a,r,status.seats,status.qrs)
   ensure(mail.attachments.some(x=>x.content_type==='application/pdf'&&x.content.startsWith('JVBER'))&&mail.attachments.filter(x=>x.content_type==='image/png').length===qty)
   await mark(n+7,{['linked'+qty]:true,['mailPreview'+qty]:true})
  }
  const [one,two]=rows,door=d=>call('admin/checkin',d),qr=(r,index=0)=>'PS2.'+r.ref+'.'+r.r.codes[index]
  if(!old.sameBuyer){
   await mark(30)
   ensure(one.customer===two.customer&&one.id!==two.id&&one.paidId!==two.paidId&&await profile(one.customer))
   const total=await info()
   ensure(total.sold===3&&total.gross===12450&&total.checked===0&&total.review===0)
   const roster=await door({})
   ensure(roster.guests.length===3&&new Set(roster.guests.map(t=>t.id)).size===3)
   await mark(31,{sameBuyer:true,studioGrossCents:total.gross,uniqueTickets:roster.guests.length})
  }
  if(!old.searched){
   await mark(32)
   let matches=0
   for(const ms of [0,3000,7000,15000]){
    if(ms)await pause(ms)
    const result=await square('orders/search',{location_ids:[cfg.location],query:{filter:{customer_filter:{customer_ids:[one.customer]}}},limit:20})
    matches=rows.filter(r=>result.orders?.some(o=>o.id===r.id&&o.customer_id===one.customer&&o.reference_id===r.ref&&o.tenders?.some(t=>(t.payment_id||t.id)===r.paidId))).length
    if(matches===2)break
   }
   await mark(33,{matchedCustomerOrders:matches,searched:matches===2})
  }
  if(!old.guestSigned){
   await mark(34)
   const seat=(await call('status?ref='+two.ref+'.'+two.r.receipt)).seats[1]
   const token=seat.url.split('#')[1],device=keys[1]
   const guest=await call('attendee',{action:'open',token,device})
   if(!guest.signed){
    ensure((await door({inspect:true,id:qr(two,1)})).result==='waiver')
    await call('attendee',{action:'sign',token,device,id:guest.id,name:'Taylor Sandbox',consent:true,agreement:guest.agreement})
   }
   const booking=(await list()).find(x=>x.ref===two.ref)
   ensure(booking.waivers[1].signedAt&&booking.waivers[1].name==='Taylor Sandbox'&&booking.name===fixture.name&&booking.directory==='linked')
   await mark(35,{guestSigned:true})
  }
  if(!old.doorChecked){
   const id=qr(two,1)
   let visit=await door({id,inspect:true})
   if(!visit.enteredAt){
    ensure(visit.result==='ready')
    const input={id,confirm:'present',version:visit.version,via:'scan'}
    ensure((await door(input)).result==='date')
    visit=await door({...input,overrideDay:visit.local.slice(0,10)})
    ensure(visit.result==='ok')
   }
   ensure((await door({id,inspect:true})).result==='already'&&(await info()).checked===1)
   const undo=await door({id,undo:true,confirm:'undo',version:visit.version})
   ensure(undo.result==='undone'&&(await info()).checked===0&&(await door({id,inspect:true})).result==='ready')
   await mark(36,{doorChecked:true,duplicateRejected:true,undo:true})
  }
  if(!old.refundRequested){
   await mark(40)
   ensure((await door({id:qr(one),inspect:true})).result==='ready')
   const key='refund-'+keys[0]
   const {refund}=await square('refunds',{idempotency_key:key,payment_id:one.paidId,amount_money:{currency:'USD',amount:4150},reason:'Fictional sandbox integration test'})
   ensure(refund?.id&&refund.payment_id===one.paidId&&refund.amount_money.amount===4150)
   await s.setJSON('refund-id',{id:refund.id},opts)
   await mark(41,{refundRequested:true,requestedAt:Date.now()})
  }
  const rid=(await s.get('refund-id')).id
  const {refund:f}=await square('refunds/'+encodeURIComponent(rid))
  ensure(f.id===rid&&f.payment_id===one.paidId&&f.amount_money.amount===4150)
  if(f.status==='PENDING'){await mark(42,{pending:true});return}
  ensure(f.status==='COMPLETED')
  const {payment:rp}=await square('payments/'+encodeURIComponent(one.paidId))
  ensure(rp.id===one.paidId&&rp.order_id===one.id&&rp.customer_id===one.customer&&rp.refunded_money?.amount===4150)
  await mark(43,{pending:false,squareRefund:true})
  if((await state())[one.ref].status!=='refunded'){
   if(!old.requestedAt||Date.now()-old.requestedAt<90000)return
   await mark(44,{usedReconciliation:true})
   await call('admin/orders',{ref:one.ref})
  }
  const after=await info(),pass=await call('status?ref='+one.ref+'.'+one.r.receipt)
  const bookings=await list()
  ensure(bookings.find(x=>x.ref===one.ref)?.status==='refunded'&&pass.status==='refunded'&&!pass.ids.length&&
   (await door({id:qr(one),inspect:true})).result==='refunded')
  await mark(45,{revoked:true,remainingGrossCents:after.gross,remainingTickets:after.sold})
  ensure(after.sold===2&&after.gross===8300&&after.review===0&&after.checked===0&&
    bookings.find(x=>x.ref===two.ref)?.directory==='linked'&&(await door({})).guests.length===2&&
    (await door({id:qr(two,1),inspect:true})).result==='ready'&&await profile(one.customer))
  const passed=(await s.get('validation')).searched===true
  await mark(50,{preservedGroup:true,done:passed})
 }catch{
  await save(s,{step,failed:true,failStatus}).catch(()=>{})
 }
}
