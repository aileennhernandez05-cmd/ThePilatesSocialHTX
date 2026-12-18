import {squareBuyer,squarePhone} from './square-buyer.mjs'
import {randomBytes,createHmac,timingSafeEqual,createHash} from 'node:crypto'
import QRCode from 'qrcode/lib/server.js'
import {initial,february,clean,validNumber,houston} from './rules.mjs'
import {declaration,waiverPDF} from './waiver.mjs'
import {change} from './store.mjs'

const ledger='meta:calendar'
const empty={revision:0,events:[initial,february],claims:{},next:{}}
// Round-trip both Houston offsets so a skipped or repeated hour never
// silently places a pickup at the wrong instant.
function houstonInstant(local){
 const utc=Date.parse(local+'Z')
 const matches=[5,6].map(h=>utc+h*3600000).filter(ms=>houston(ms)===local)
 requireOK(matches.length===1,409,'Please ask the hosts to check the event time.')
 return matches[0]
}
function ticketPickup(guest,day,at){
 const phone=squarePhone(guest.phone)
 requireOK(phone,422,'Enter a phone number with the area code. For international numbers, include + and the country code.')
 return {type:'PICKUP',state:'PROPOSED',pickup_details:{
  schedule_type:'SCHEDULED',pickup_at:new Date(houstonInstant(day+'T'+at)).toISOString(),
  recipient:{display_name:guest.name,email_address:guest.email,phone_number:phone}
 }}
}
const getCalendar=async store=>await store.get(ledger)||structuredClone(empty)
const active=c=>c.events.find(e=>e.state==='featured')
const occupied=(r,now)=>r.status==='paid'||r.status==='review'&&r.reserved||r.status==='pending'&&r.expires>now
const count=(c,id,i,now)=>Object.values(c.claims).reduce((a,r)=>a+(r.eventId===id&&r.cls===i&&occupied(r,now)?r.qty:0),0)
export function requireOK(yes,status=400,message='Check your details and try again.'){
 if(!yes)throw Object.assign(Error(message),{status})
}
export const hash=v=>createHash('sha256').update(v).digest('hex')
export const same=(a,b)=>!!a&&!!b&&timingSafeEqual(Buffer.from(hash(String(a)),'hex'),Buffer.from(hash(String(b)),'hex'))
const random=()=>randomBytes(20).toString('hex')
const nameKey=ref=>'reg:'+ref
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
export function configuration(env,origin){
 const live=env.PSHTX_CONTEXT==='live'&&env.PSHTX_ORIGIN==='https://pilatessocialhtx.com'&&['https://pilatessocialhtx.com','https://www.pilatessocialhtx.com'].includes(origin)
 const sandbox=env.PSHTX_CONTEXT==='sandbox'&&/^[a-z0-9-]{1,35}$/.test(env.SANDBOX_ID||'')&&origin===env.SANDBOX_URL&&(/^https:\/\/[a-z0-9.-]+$/.test(origin)||origin==='http://127.0.0.1:8787')&&!['pilatessocialhtx.com','www.pilatessocialhtx.com','pilatessocialhtx-tickets.netlify.app'].includes(new URL(origin).hostname)
 // Keep prelaunch independent of every payment and mail credential.
 if(env.PSHTX_CONTEXT==='prelaunch'){
  const apex='https://pilatessocialhtx.com'
  const indexable=env.PRELAUNCH_DOMAIN===apex&&[apex,'https://www.pilatessocialhtx.com'].includes(origin)
  const preview=origin===env.PRELAUNCH_URL&&/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(origin)
  requireOK(indexable||preview,503,'This installation is not configured.')
  return {live:false,prelaunch:true,indexable,site:indexable?apex:origin,store:'pshtx-v2-live',
   owner:env.OWNER_PASSWORD,pin:env.CHECKIN_PIN,maintenance:true,enable:false,ready:false}
 }
 requireOK(live||sandbox,503,'This installation is not configured.')
 const val=k=>env[(live?'':'SANDBOX_')+k]
 const site=live?'https://pilatessocialhtx.com':origin
 const config={
  live,site,assets:env.ASSETS,store:live?'pshtx-v2-live':'pshtx-v2-sandbox-'+env.SANDBOX_ID,
  owner:val('OWNER_PASSWORD'),pin:val('CHECKIN_PIN'),
  applePay:val('SQUARE_APPLE_PAY')==='enabled',googlePay:val('SQUARE_GOOGLE_PAY')==='enabled',
  embedded:val('SQUARE_EMBEDDED')==='enabled',appId:val('SQUARE_APPLICATION_ID'),token:val('SQUARE_ACCESS_TOKEN'),location:val('SQUARE_LOCATION_ID'),
  webhook:val('SQUARE_WEBHOOK_URL'),signing:val('SQUARE_WEBHOOK_SIGNATURE_KEY'),
  emailKey:val('RESEND_API_KEY'),from:val('EMAIL_FROM'),reply:val('EMAIL_REPLY_TO'),inbox:live?null:val('INBOX'),
  host:live?'https://connect.squareup.com':'https://connect.squareupsandbox.com',
  link:live?'https://square.link':'https://sandbox.square.link',
  maintenance:env.MAINTENANCE==='1',enable:live?env.PSHTX_LIVE_SALES==='enabled'&&env.SQUARE_ENV==='production':true
 }
 config.ready=!!((!config.embedded||config.appId)&&config.token&&config.location&&config.signing&&config.webhook===site+'/api/webhook'&&config.owner?.length>=20&&/^\d{6}$/.test(config.pin)&&(!live||config.emailKey&&config.reply&&/^[^<>]*@pilatessocialhtx\.com$|^[^<>]*<[^<>]+@pilatessocialhtx\.com>$/i.test(config.from)))
 return config
}
export function verifySig(cfg,raw,sig){
 if(!cfg.signing||cfg.webhook!==cfg.site+'/api/webhook')return false
 const h=createHmac('sha256',cfg.signing).update(cfg.webhook+raw).digest('base64')
 return same(h,sig)
}
function windowState(e,now){
 const local=houston(now)
 if(e.closes&&local>=e.closes||e.date&&local>=e.date+'T'+e.sessions[0].at)return 'ended'
 if(!e.date||!e.opens||!e.closes||local<e.opens)return 'upcoming'
 return 'open'
}
function enabled(e,cfg,now){
 return cfg.ready&&cfg.enable&&!cfg.maintenance&&e.accepted&&e.waiver&&e.waiverVersion&&e.address&&e.price>0&&e.sessions.every(s=>Number.isInteger(s.capacity))&&e.date>'2026-12-12'&&windowState(e,now)==='open'
}
function isCandlelight(e,now){
 return e.id===initial.id&&e.date===initial.date&&e.sessions.length===1&&e.sessions[0].at==='19:00'&&e.title===initial.title&&e.venue===initial.venue&&windowState(e,now)!=='ended'
}
const visitHash=id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)?hash(id).slice(0,24):null
export async function recordVisit(store,d,now){
 const id=visitHash(d.visit),step=['view','start','submit'].indexOf(d.step)
 requireOK(id&&step>=0&&Object.keys(d).length===3)
 const e=active(await getCalendar(store))
 requireOK(e.id===d.eventId,409)
 await change(store,'visits:'+e.id,{},rows=>{
  const old=rows[id]
  if(old&&old[0]>=step)return
  if(!old&&Object.keys(rows).length>=5000)delete rows[Object.keys(rows)[0]]
  rows[id]=[step,now]
 })
}
export function summarizeVisits(visits,claims,now){
 const confirmed=new Set(claims.filter(a=>a.status==='paid').map(a=>a.visit))
 const out={views:0,starts:0,submits:0,paid:0,idle:0}
 for(const [id,[step,at]] of Object.entries(visits)){
  out.views++
  if(step>=1)out.starts++
  if(step>=2)out.submits++
  if(confirmed.has(id))out.paid++
  else if(step>=1&&at<=now-1800000)out.idle++
 }
 return out
}
export async function calendar(store,cfg,now){
 const c=await getCalendar(store),e=active(c)
 const rows=Object.values(c.claims).filter(a=>a.eventId===e.id)
 const paid=rows.filter(a=>a.status==='paid')
 const visits=await store.get('visits:'+e.id).catch(()=>null)
 const stats={
  sold:paid.reduce((n,a)=>n+a.qty,0), gross:paid.reduce((n,a)=>n+a.total,0),
  checked:paid.reduce((n,a)=>n+Object.keys(a.checked||{}).length,0),
  review:Object.values(c.claims).filter(a=>a.status==='review').length,
  classes:e.sessions.map((s,i)=>({occupied:count(c,e.id,i+1,now),paid:paid.filter(a=>a.cls===i+1).reduce((n,a)=>n+a.qty,0)}))
 }
 return {events:c.events,revision:c.revision,journey:summarizeVisits(visits||{},rows,now),stats,...(cfg?{open:!!enabled(e,cfg,now),checks:{
  'Square access token':!!cfg.token,'Square location':!!cfg.location,'Webhook URL':cfg.webhook===cfg.site+'/api/webhook','Webhook signature key':!!cfg.signing,
  'Confirmation email':!!(cfg.emailKey&&cfg.from&&(cfg.live?cfg.reply:cfg.inbox)),
  'Event date and capacity':!!e.date&&e.sessions.every(s=>s.capacity!==null),'Sales window set':!!(e.opens&&e.closes),'Terms approved':!!e.accepted
 }}:{})}
}
export async function verifySandbox(cfg,transport=fetch){
 requireOK(!cfg.live&&cfg.host==='https://connect.squareupsandbox.com',403)
 requireOK(cfg.token&&cfg.location,400,'Save the Sandbox token and location in Cloudflare first.')
 const r=await transport(cfg.host+'/v2/locations',{headers:{Authorization:'Bearer '+cfg.token,'Square-Version':'2025-01-23'},signal:AbortSignal.timeout(8000)})
 requireOK(r.ok,502,r.status===401?'Square rejected the Sandbox token (401). Check the app and environment.':'Square did not confirm the connection.')
 const locations=(await r.json()).locations||[]
 requireOK(locations.some(l=>l.id===cfg.location&&l.status==='ACTIVE'&&l.currency==='USD'),409,'Check the selected Sandbox location. It must be active and in USD.')
 return {verified:true}
}
export async function saveEvent(store,input,now){
 const e=clean(input.event)
 requireOK(e)
 for(const [k,max] of Object.entries({address:260,waiver:3000,waiverVersion:48})){
  const value=input.event[k]??''
  requireOK(typeof value==='string'&&value.length<=max)
  e[k]=value.trim()
 }
 e.accepted=input.event.accepted===true
 requireOK(!e.accepted||e.address&&e.waiver&&e.waiverVersion&&e.opens&&e.closes&&e.date&&e.price>0&&e.sessions.every(s=>s.capacity!==null),422,'Set the private venue, terms, price, dates, sales window and class capacities first.')
 return change(store,ledger,empty,c=>{
  requireOK(input.revision===c.revision,409,'Another edit arrived. Refresh and try again.')
  const old=c.events.find(v=>v.id===e.id)
  if(old&&Object.values(c.claims).some(r=>r.eventId===e.id&&occupied(r,now))){
   requireOK(old.date===e.date&&old.address===e.address&&old.sessions.length===e.sessions.length&&old.sessions.every((s,i)=>s.at===e.sessions[i].at&&s.duration===e.sessions[i].duration&&e.sessions[i].capacity!==null&&count(c,e.id,i+1,now)<=e.sessions[i].capacity),409,'Existing orders lock the schedule and venue. Keep enough seats for all paid and held tickets.')
  }
  if(old?.waiver&&e.waiver!==old.waiver)requireOK(old.waiverVersion!==e.waiverVersion,409,'Give the revised terms a new version.')
  c.events=c.events.filter(v=>v.id!==e.id)
  if(e.state==='featured')for(const v of c.events)if(v.state==='featured')v.state='draft'
  c.events.unshift(e)
  requireOK(active(c),422,'Feature another event first.')
  c.revision++
  return {saved:true}
 })
}
export async function publicEvent(store,cfg,now){
 const c=await getCalendar(store),e=active(c)
 const base={id:e.id,title:e.title,when:e.when,date:e.date,venue:e.venue,revision:c.revision,window:windowState(e,now)}
 if(isCandlelight(e,now)){
  base.candlelight=true
  base.start='19:00'
 }
 if(!enabled(e,cfg,now))return {...base,mode:'closed'}
 const {sessions,price,fee,limit,waiver,waiverVersion,opens,closes}=e
 if(cfg.embedded)base.square={appId:cfg.appId,locationId:cfg.location,...(cfg.applePay&&{applePay:true}),...(cfg.googlePay&&{googlePay:true})}
 const options=sessions.map(({at,duration,capacity},i)=>({at,duration,maxOrder:Math.max(0,Math.min(limit,capacity-count(c,e.id,i+1,now)))}))
 return {...base,sessions:options,price,fee,limit,waiver,waiverVersion,opens,closes,mode:cfg.prelaunch?'prelaunch':cfg.live?'live':'sandbox'}
}
export async function sold(store,now){
 const c=await getCalendar(store),e=active(c)
 return Object.fromEntries(e.sessions.map((_,i)=>[i+1,count(c,e.id,i+1,now)]))
}

export function tickets(store,cfg,transport=fetch,clock=Date.now){
 async function sq(path,data){
  requireOK(cfg.token&&cfg.location,503,'Payment service is unavailable.')
  const r=await transport(cfg.host+'/v2/'+path,{method:data?'POST':'GET',headers:{'Square-Version':'2025-01-23',Authorization:'Bearer '+cfg.token,'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined,signal:AbortSignal.timeout(path.startsWith('customers')?2300:9000)})
  if(path==='payments'&&[400,402,422].includes(r.status)){
   const result=await r.json().catch(()=>null)
   const declines=['CARD_DECLINED','GENERIC_DECLINE','CVV_FAILURE','ADDRESS_VERIFICATION_FAILURE','INSUFFICIENT_FUNDS','EXPIRATION_FAILURE']
   if(result?.errors?.some(e=>declines.includes(e.code)))return {declined:true}
  }
  // Release the hold only on a definite contact rejection, never on a timeout.
  if((path==='online-checkout/payment-links'||path==='orders')&&[400,422].includes(r.status)){
   const body=await r.json().catch(()=>null)
   const errors=Array.isArray(body?.errors)?body.errors:[]
   const email=errors.some(e=>e?.code==='INVALID_EMAIL_ADDRESS')
   const phone=path==='orders'&&errors.some(e=>e?.code==='INVALID_PHONE_NUMBER'||e?.code==='INVALID_VALUE'&&e.field?.endsWith('recipient.phone_number'))
   if(email||phone){
    const ref=data.idempotency_key
    await change(store,ledger,empty,c=>{
     const hold=c.claims[ref]
     if(hold?.status==='pending'&&!hold.linked&&!hold.paymentId){
      hold.expires=Math.min(hold.expires,clock())
      hold.closed=true
     }
    })
    requireOK(false,422,phone?'Check your phone number and try again.':'Square could not accept this email. Check the address and try again.')
   }
  }
  requireOK(r.ok,502,'Could not confirm with Square. Try again.')
  return r.json()
 }
 const reg=ref=>store.get(nameKey(ref))
 const claim=async ref=>(await getCalendar(store)).claims[ref]
 async function createCheckout(i){
  requireOK(i?.type==='ticket'&&i.eventId&&i.eventId!=='december',410,'December sales are closed.')
  requireOK(i.consent===true&&typeof i.key==='string'&&/^[a-f0-9-]{36}$/.test(i.key)&&[i.name,i.email,i.phone].every(s=>typeof s==='string'&&s.trim()&&s.length<=150&&!/[\r\n]/.test(s))&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email)&&/^[0-9()+. -]{7,22}$/.test(i.phone))
  const ref='R'+hash(i.key).slice(0,32),now=clock()
  const guest={name:i.name.trim(),email:i.email.trim(),phone:i.phone.trim()}
  requireOK(i.signatureName===guest.name,400,'Refresh and sign the waiver with your booking name.')
  const {cls,qty,eventId,revision,total,waiverVersion}=i
  requireOK(!!i.embedded===!!cfg.embedded,409,'Refresh to see current payment options.')
  const fingerprint=hash(JSON.stringify([guest,cls,qty,eventId,revision,total,waiverVersion,!!cfg.embedded]))
  const plan=await change(store,ledger,empty,c=>{
   const e=active(c)
   requireOK(enabled(e,cfg,now),410,'Sales are closed for this event.')
   requireOK(eventId===e.id&&revision===c.revision&&waiverVersion===e.waiverVersion&&total===(e.price+e.fee)*qty,409,'Event details changed. Review your selection.')
   requireOK(validNumber(cls,1,e.sessions.length)&&validNumber(qty,1,e.limit))
   const s=e.sessions[cls-1],existing=c.claims[ref]
   const pickup=cfg.embedded?ticketPickup(guest,e.date,s.at):null
   if(existing){
    requireOK(existing.fingerprint===fingerprint&&existing.status==='pending'&&existing.expires>now,409,'This request has changed or expired. Start again.')
   }else{
    requireOK(count(c,eventId,cls,now)+qty<=s.capacity,409,'Not enough spots left. Choose another class or quantity.')
    c.claims[ref]={eventId,visit:visitHash(i.visit),cls,qty,at:s.at,day:e.date,title:e.title,total,fingerprint,status:'pending',created:now,expires:Math.min(now+1800000,houstonInstant(e.closes))}
   }
   return {e,s,pickup}
  })
  const {e,s,pickup}=plan
  const row={ref,...guest,signature:{name:guest.name,declaration},venue:e.venue,address:e.address,consentAt:new Date(now).toISOString(),waiver:e.waiver,waiverVersion,receipt:random(),codes:Array.from({length:qty},random)}
  await store.setJSON(nameKey(ref),row,{onlyIfNew:true})
  const fresh=await reg(ref)
  if(cfg.embedded){
   if(!fresh.order_id){
    // Freeze the directory decision before creating the order. Concurrent calls
    // and retries must use the same payload for Square's idempotency key.
    let customer=fresh.squareCustomerId
    if(customer===undefined){
     const resolved=await squareBuyer(sq,pickup.pickup_details.recipient,i.firstName,i.lastName)
     customer=await change(store,nameKey(ref),null,r=>{
      requireOK(r,409)
      if(r.squareCustomerId===undefined)r.squareCustomerId=resolved
      return r.squareCustomerId
     })
    }
    const {order}=await sq('orders',{idempotency_key:ref,order:{location_id:cfg.location,reference_id:ref,
     ...(customer&&{customer_id:customer}),fulfillments:[pickup],
     line_items:[{name:e.title+' · '+e.date+' · '+s.at+' CT',quantity:String(qty),base_price_money:{amount:e.price+e.fee,currency:'USD'}}]}})
    requireOK(order?.id&&order.reference_id===ref&&order.location_id===cfg.location&&order.total_money?.amount===total&&order.total_money.currency==='USD',502)
    await change(store,nameKey(ref),null,r=>{
     requireOK(r&&(!r.order_id||r.order_id===order.id),409)
     r.order_id=order.id;r.embedded=true
    })
    await store.setJSON('order:'+hash(order.id),{ref},{onlyIfNew:true})
   }
   return {receipt:ref+'.'+fresh.receipt}
  }
  if(fresh.url){
   requireOK((await claim(ref)).expires>clock(),409,'This hold has expired.')
   return {url:fresh.url}
  }
  const {payment_link:link}=await sq('online-checkout/payment-links',{
   idempotency_key:ref,
   order:{location_id:cfg.location,reference_id:ref,line_items:[{name:e.title+' · '+e.date+' · Class '+cls+' · '+s.at+' CT',quantity:String(qty),base_price_money:{amount:e.price+e.fee,currency:'USD'},note:ref}]},
   checkout_options:{redirect_url:cfg.site+'/thanks.html?ref='+ref+'.'+fresh.receipt,ask_for_shipping_address:false},
   pre_populated_data:{buyer_email:guest.email}
  })
  requireOK(link?.order_id&&link.id&&link.url?.startsWith(cfg.link+'/u/')&&/^[a-zA-Z0-9_-]+$/.test(link.url.slice((cfg.link+'/u/').length)),502,'Unable to open the payment link.')
  await change(store,nameKey(ref),null,r=>{
   requireOK(r&&(!r.order_id||r.order_id===link.order_id),409)
   Object.assign(r,{order_id:link.order_id,link_id:link.id,url:link.url})
  })
  await store.setJSON('order:'+hash(link.order_id),{ref},{onlyIfNew:true})
  await change(store,ledger,empty,c=>{
   const a=c.claims[ref]
   requireOK(a.status==='pending'&&a.expires>clock()&&c.revision===revision&&enabled(active(c),cfg,clock()),409,'Sales changed. Check the event again.')
   a.linked=true
  })
  return {url:link.url}
 }
 // Only a token from the Square card element reaches this endpoint.
 async function pay({receipt,source}){
  requireOK(cfg.embedded&&cfg.ready&&cfg.enable&&!cfg.maintenance,410,'Payments are unavailable.')
  requireOK(/^R[0-9a-f]{32}\.[0-9a-f]{40}$/.test(receipt||'')&&typeof source==='string'&&/^cnon:[^\s]{1,507}$/.test(source))
  const [ref,secret]=receipt.split('.'),r=await reg(ref)
  requireOK(r?.embedded&&r.order_id&&same(r.receipt,secret),403)
  const charge=await change(store,ledger,empty,c=>{
   const a=c.claims[ref],e=active(c),now=clock()
   requireOK(a,404)
   if(a.charging||a.paymentId||a.status!=='pending')return null
   requireOK(enabled(e,cfg,now)&&e.id===a.eventId&&a.expires>now&&!a.closed&&
     e.waiverVersion===r.waiverVersion&&(e.price+e.fee)*a.qty===a.total,409,'Availability changed. Review your tickets.')
   a.charging=true
   return {amount:a.total,currency:'USD'}
  })
  if(!charge)return {checking:true}
  // Ambiguous failures must go to status/reconciliation, never a fresh charge.
  const phone=squarePhone(r.phone)
  const result=await sq('payments',{source_id:source,idempotency_key:ref,amount_money:charge,location_id:cfg.location,
   ...(r.squareCustomerId&&{customer_id:r.squareCustomerId}),...(phone&&{buyer_phone_number:phone}),
   order_id:r.order_id,reference_id:ref,autocomplete:true})
  if(result.declined){
   await change(store,ledger,empty,c=>{
    const a=c.claims[ref]
    if(a.status==='pending'&&!a.paymentId){a.closed=true;a.expires=clock();a.charging=false}
   })
   requireOK(false,402,'Your card was declined. Try another card.')
  }
  const p=result.payment
  requireOK(p?.order_id===r.order_id&&p.location_id===cfg.location,502)
  if(p.status==='COMPLETED')await settle(p)
  return {checking:true}
 }
 async function qr(r){
  return Promise.all(r.codes.map(code=>QRCode.toDataURL('PS2.'+r.ref+'.'+code,{margin:4,width:380,color:{dark:'#52162b'}})))
 }
 async function deliver(ref,manual=false){
  const r=await reg(ref),a=await claim(ref)
  requireOK(a?.status==='paid'&&r,409,'No active order.')
  if(!manual&&r.emailed)return
  if(!cfg.live&&!(cfg.inbox&&cfg.emailKey&&cfg.from))return
  const key=manual?'resend-'+ref+'-'+Math.floor(clock()/60000):'pshtx-confirm-'+ref
  const png=await qr(r)
  const attachments=png.map((data,i)=>({filename:'ticket-'+(i+1)+'.png',content:data.split(',')[1],content_id:'qr'+i}))
  const night=a.eventId===initial.id
  const date=new Date(a.day+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric',year:'numeric'})
  const [hour,minute]=a.at.split(':')
  const time=(+hour%12||12)+':'+minute+(+hour>=12?' PM':' AM')+' CT'
  // The staging site is private. Embed its photo so mail clients need no login.
  if(night&&cfg.assets){
   try{
    const image=await cfg.assets.fetch(new Request(cfg.site+'/forme-night.jpg'))
    if(image.ok&&image.headers.get('content-type')?.startsWith('image/jpeg')){
     attachments.push({filename:'forme-night.jpg',content_id:'skyline',content:Buffer.from(await image.arrayBuffer()).toString('base64')})
    }
   }catch{ /* The plain burgundy header still works without the photo. */ }
  }
  let copy=''
  if(r.signature){
   try{
    const content=await waiverPDF(a,r,date,time)
    attachments.push({filename:'Pilates-Social-Waiver.pdf',content})
    copy='<p style="font:14px/1.55 Arial,sans-serif;color:#71233e;margin:20px 0">Your signed liability waiver is attached as a PDF.</p>'
   }catch{
    // Preserve names outside the PDF font repertoire and keep QR delivery working.
    copy='<div style="margin:24px 0;text-align:left"><h3>Liability waiver</h3><p style="white-space:pre-wrap">'+esc(r.waiver)+'</p><p>'+esc(r.signature.declaration)+'</p><p>'+esc(r.signature.name)+' · '+esc(r.consentAt)+' · '+esc(r.waiverVersion)+'</p></div>'
   }
  }
  const html=night?candleEmail(a,r,date,time,copy,attachments.some(x=>x.content_id==='skyline')):`<div style="max-width:520px;margin:auto;background:#fff9f3;color:#421e24;text-align:center;font:16px/1.55 Arial,sans-serif">
   <div style="padding:36px 14px;background:#131119;color:#ffe2d9">
    <small style="letter-spacing:3px">THE PILATES SOCIAL HTX</small>
    <h1 style="font:normal 38px/1 Georgia,serif;margin:22px auto">${esc(a.title)}</h1>
    ${date}<br>${time} · ${esc(r.venue)}
   </div>
   <div style="padding:22px 18px">
    <h2 style="font:normal 28px Georgia,serif">You’re in, ${esc(r.name.split(' ')[0])}.</h2>
    <p><strong>Bring your own mat if you have one. If not, we have a few you can borrow.</strong></p>
    <p>${esc(r.address)}</p>
    <p>${a.qty} ${a.qty===1?'ticket':'tickets'} · Paid $${(a.total/100).toFixed(2)}</p>
    <p>Show one code per person at check-in.</p>
    ${a.ids.map((id,i)=>`<div style="border-top:1px dashed #bc9c93;padding:24px 0"><img src="cid:qr${i}" width="194" height="194" alt="Ticket ${i+1} QR code"><br><small>${esc(id)}</small></div>`).join('')}
    ${copy}<small>Keep your codes and the venue address private.</small>
   </div></div>`
  const response=await transport('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+cfg.emailKey,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({from:cfg.from,reply_to:cfg.reply||undefined,to:[cfg.live?r.email:cfg.inbox],subject:(cfg.live?'':'[Sandbox] ')+a.title+' · Your tickets',html,attachments}),signal:AbortSignal.timeout(9000)})
  requireOK(response.ok,502,'Confirmation delivery needs a retry.')
  await change(store,nameKey(ref),null,v=>{v.emailed=clock()})
 }
 // Standalone Square orders have no site registration. Keep their roster and
 // seat claim together so retries and competing checkouts share the same CAS.
 const squareRef=id=>'S'+hash(id).slice(0,32)
 const start='2026-12-13T06:00:00Z',end='2027-01-23T01:00:00Z'
 function eligible(p){
  const date=Date.parse(p?.created_at)
  return p?.status==='COMPLETED'&&p.location_id===cfg.location&&p.order_id&&p.id&&
   date>=Date.parse(start)&&date<Date.parse(end)&&p.amount_money?.currency==='USD'&&
   Number.isSafeInteger(p.amount_money.amount)&&p.amount_money.amount>0&&
   (p.refunded_money?.amount||0)<p.amount_money.amount
 }
 function candidate(p,o,c){
  if(!eligible(p)||!o||o.id!==p.order_id||o.location_id!==cfg.location||
     /^R[a-f0-9]{32}$/.test(o.reference_id||'')||o.state==='CANCELED'||
     c.claims[squareRef(o.id)]||Object.values(c.claims).some(a=>a.paymentId===p.id))return
  const item=o.line_items?.[0],qty=Number(item?.quantity)
  if(o.line_items?.length!==1||!validNumber(qty,1,35)||!(/candle\s*light/i.test(item.name))||
     /vendor|test|mistletoe|galentine/i.test(item.name)||o.total_money?.amount!==p.amount_money.amount||
     o.total_money.currency!=='USD'||o.tenders?.length>1)return
  const f=o.fulfillments?.[0]
  return {payment:p.id,receipt:p.receipt_number||'',item:item.name,qty,total:p.amount_money.amount,
   name:f?.pickup_details?.recipient?.display_name||f?.shipment_details?.recipient?.display_name||'',
   date:p.created_at,review:!!p.refunded_money?.amount}
 }
 async function squareGuests(d){
  requireOK(!cfg.prelaunch&&cfg.token&&cfg.location,409,'Connect Square first.')
  const c=await getCalendar(store)
  const event=c=>{
   const e=active(c)
   requireOK(e?.id===initial.id&&e.date===initial.date&&e.sessions.length===1&&e.sessions[0].at==='19:00',409,'Feature the January 22 Candlelight class first.')
   requireOK(e.sessions[0].capacity&&e.address,409,'In Events, save the private address and class capacity first.')
   return e
  }
  event(c)
  if(d.action==='find'){
   const params=new URLSearchParams({location_id:cfg.location,begin_time:start,end_time:end,limit:'100'})
   if(d.cursor)params.set('cursor',d.cursor)
   const {payments=[],cursor}=await sq('payments?'+params)
   const rows=payments.filter(eligible)
   const ids=[...new Set(rows.map(p=>p.order_id))]
   const {orders=[]}=ids.length?await sq('orders/batch-retrieve',{location_id:cfg.location,order_ids:ids}):{}
   const matches=rows.map(p=>candidate(p,orders.find(o=>o.id===p.order_id),c)).filter(Boolean)
   return {matches,cursor}
  }
  requireOK(d.action==='add'&&typeof d.payment==='string'&&/^[a-zA-Z0-9_-]{1,192}$/.test(d.payment)&&typeof d.name==='string'&&d.name.trim()&&d.name.length<=100)
  const {payment:p}=await sq('payments/'+encodeURIComponent(d.payment))
  requireOK(p?.id===d.payment&&eligible(p),409,'This payment is no longer available. Refresh Square.')
  const {order}=await sq('orders/'+encodeURIComponent(p.order_id))
  const ref=squareRef(p.order_id)
  requireOK(!await store.get('order:'+hash(p.order_id)),409,'This website order is already tracked.')
  return change(store,ledger,empty,v=>{
   const e=event(v),a=candidate(p,order,v)
   requireOK(a&&a.qty===d.qty&&a.total===d.total&&a.review===d.review,409,'Already added or changed. Refresh Square.')
   requireOK(count(v,e.id,1,clock())+a.qty<=Math.min(35,e.sessions[0].capacity),409,'Not enough room. Pause sales and review existing bookings.')
   const ids=Array.from({length:a.qty},(_,i)=>'SQ-'+ref.slice(-10)+'-'+(i+1))
   v.claims[ref]={external:true,eventId:e.id,cls:1,qty:a.qty,total:a.total,title:e.title,day:e.date,at:'19:00',
    paymentId:p.id,receipt:a.receipt,name:d.name.trim(),status:a.review?'review':'paid',reserved:true,
    created:Date.parse(a.date),imported:clock(),linked:true,ids,codes:ids.map(()=>random()),checked:{}}
   return {added:a.qty,review:a.review}
  })
 }
 async function refreshGuest(ref,p,refund){
  return change(store,ledger,empty,c=>{
   const a=c.claims[ref]
   requireOK(a?.external&&p?.id===a.paymentId&&p.location_id===cfg.location&&p.order_id&&squareRef(p.order_id)===ref,409)
   if(a.status!=='refunded'){
    const amount=p.refunded_money?.amount||0
    if(amount===a.total&&p.refunded_money.currency==='USD'){
     a.status='refunded';a.reserved=false
    }else if(amount||refund||p.status!=='COMPLETED'||p.amount_money?.amount!==a.total||p.amount_money?.currency!=='USD')a.status='review'
   }
   return {status:a.status}
  })
 }
 async function settle(p,refund){
  requireOK(p?.status==='COMPLETED'&&p.id&&p.order_id&&p.location_id===cfg.location,409,'Payment does not match the venue.')
  const ext=squareRef(p.order_id)
  if((await claim(ext))?.external)return refreshGuest(ext,p,refund)
  const found=await store.get('order:'+hash(p.order_id))
  let ref=found?.ref
  if(!ref){
   const {order}=await sq('orders/'+encodeURIComponent(p.order_id))
   ref=order?.reference_id
   if(!/^R[a-f0-9]{32}$/.test(ref||'')||!await claim(ref))return {ignored:true}
   requireOK(order.id===p.order_id&&order.location_id===cfg.location,409)
  }
  const r=await reg(ref)
  requireOK(r?.order_id===p.order_id,409,'Payment still linking.')
  const now=clock()
  const state=await change(store,ledger,empty,c=>{
   const a=c.claims[ref]
   requireOK(a&&(!a.paymentId||a.paymentId===p.id),409,'Unexpected payment.')
   if(a.status==='refunded')return a.status
   a.paymentId=p.id
   const matching=(!r.embedded||p.source_type==='CARD')&&p.amount_money?.currency==='USD'&&p.amount_money.amount===a.total
   const wasReserved=!!occupied(a,now)
   const amount=p.refunded_money?.amount||0
   if(matching&&amount>=a.total&&p.refunded_money?.currency==='USD'){
    a.status='refunded';a.reserved=false
   }else if(!matching||refund||amount>0||a.status==='review'||a.status==='pending'&&(a.expires<=now||a.closed||houston(now)>=a.day+'T'+a.at)){
    a.status='review';a.reserved=wasReserved
   }else if(a.status!=='paid'){
    const key='C'+a.cls
    const first=(c.next[key]||1000)+1
    c.next[key]=first+a.qty-1
    a.ids=Array.from({length:a.qty},(_,i)=>'PSHTX-'+key+'-'+String(first+i).padStart(4,'0'))
    a.status='paid';a.paidAt=now;a.checked={}
   }
   return a.status
  })
  if(state==='paid')await deliver(ref)
  return {state}
 }
 async function webhook(raw,sig){
  requireOK(verifySig(cfg,raw,sig),401,'Invalid signature.')
  const event=JSON.parse(raw),obj=event.data?.object
  if(['payment.updated','payment.created'].includes(event.type)&&obj?.payment?.status==='COMPLETED')await settle(obj.payment)
  if(['refund.updated','refund.created'].includes(event.type)&&obj?.refund?.status==='COMPLETED'){
   const refund=obj.refund
   requireOK(refund.payment_id)
   const {payment}=await sq('payments/'+encodeURIComponent(refund.payment_id))
   requireOK(payment?.id===refund.payment_id,409)
   await settle(payment,true)
   requireOK(payment.refunded_money?.amount>=refund.amount_money?.amount,503,'Waiting for Square refund confirmation.')
  }
  return {ok:true}
 }
 async function status(token){
  if(!/^R[0-9a-f]{32}\.[0-9a-f]{40}$/.test(token||''))return {status:'unknown'}
  const [ref,secret]=token.split('.'),r=await reg(ref)
  if(!r||!same(r.receipt,secret))return {status:'unknown'}
  const a=await claim(ref)
  if(!a)return {status:'unknown'}
  const result={candlelight:a.eventId===initial.id,title:a.title,date:a.day,venue:r.venue,status:a.status,mode:cfg.prelaunch?'prelaunch':cfg.live?'live':'sandbox',ids:[]}
  if(a.status==='paid')Object.assign(result,{ids:a.ids,qrs:await qr(r),name:r.name.split(' ')[0],emailed:!!r.emailed})
  return result
 }
 async function checkin({id,undo,verified}){
  if(!id)return {guests:await roster()}
  const match=/^PS2\.([RS][0-9a-f]{32})\.([0-9a-f]{40})$/.exec(id)
  const row=match?.[1]?.startsWith('S')?{...await claim(match[1]),ref:match[1]}:match?await reg(match[1]):null
  const index=row?.codes?.indexOf(match?.[2])??-1
  if(index<0)return {result:'notfound'}
  return change(store,ledger,empty,c=>{
   const a=c.claims[row.ref]
   if(a?.status!=='paid'||active(c).id!==a.eventId)return {result:'notfound'}
   if(a.external&&!undo&&verified!==true)return {result:'verify'}
   const ticket=a.ids[index],was=a.checked[ticket]
   if(undo)delete a.checked[ticket]
   else a.checked[ticket]||=clock()
   return {result:undo?'undone':was?'already':'ok',name:row.name,id:ticket,time:a.at}
  })
 }
 async function roster(){
  const c=await getCalendar(store)
  return (await Promise.all(Object.entries(c.claims).filter(([,a])=>a.eventId===active(c).id&&a.status==='paid').map(async([ref,a])=>{
   const r=a.external?a:await reg(ref)
   return a.ids.map((id,i)=>({id,...(a.external?{external:true,receipt:a.receipt,seat:i+1,quantity:a.qty}:{}),name:r.name,cls:a.cls,in:!!a.checked[id],time:a.at,code:'PS2.'+ref+'.'+r.codes[i]}))
  }))).flat()
 }
 async function reconcile(ref){
  if(/^S[0-9a-f]{32}$/.test(ref)){
   const a=await claim(ref)
   requireOK(a?.external,404)
   const {payment}=await sq('payments/'+encodeURIComponent(a.paymentId))
   return refreshGuest(ref,payment,false)
  }
  requireOK(/^R[0-9a-f]{32}$/.test(ref),400)
  const r=await reg(ref)
  requireOK(r?.order_id,409)
  const {order}=await sq('orders/'+encodeURIComponent(r.order_id))
  requireOK(order?.id===r.order_id&&order.reference_id===ref&&order.location_id===cfg.location,409)
  const id=order.tenders?.find(t=>t.payment_id||t.id)
  if(id){
   const {payment}=await sq('payments/'+encodeURIComponent(id.payment_id||id.id))
   requireOK(payment?.order_id===r.order_id&&payment.id===(id.payment_id||id.id),409)
   if(payment.status==='COMPLETED')await settle(payment)
  }
  return {ok:true}
 }
 async function orders(){
  const c=await getCalendar(store)
  return {mode:cfg.prelaunch?'prelaunch':cfg.live?'live':'sandbox',canImport:!!(cfg.token&&cfg.location&&!cfg.prelaunch),orders:Object.entries(c.claims).map(([ref,a])=>({ref,...(a.external?{external:true,name:a.name,receipt:a.receipt}:{}),title:a.title,day:a.day,time:a.at,quantity:a.qty,total:a.total,expires:a.expires,status:a.status==='pending'?(a.expires>clock()?'held':'expired'):a.status,linked:a.linked})).reverse()}
 }
 // Only links created by this Worker are eligible. No legacy refs or bulk Square lookups.
 async function expire(){
  const c=await getCalendar(store), now=clock()
  const due=Object.entries(c.claims).filter(([,a])=>a.status==='pending'&&a.expires<=now&&a.linked&&!a.closed).slice(0,8)
  for(const [ref] of due){
   const r=await reg(ref)
   if(!r?.link_id||!r.order_id)continue
   const {order}=await sq('orders/'+encodeURIComponent(r.order_id))
   if(order?.id!==r.order_id||order.reference_id!==ref||order.location_id!==cfg.location)continue
   if(order.tenders?.length){await reconcile(ref);continue}
   if(order.state!=='CANCELED'){
    if(!['DRAFT','OPEN'].includes(order.state))continue
    const last=await claim(ref)
    if(last.status!=='pending'||last.paymentId)continue
    const result=await transport(cfg.host+'/v2/online-checkout/payment-links/'+encodeURIComponent(r.link_id),{
     method:'DELETE',headers:{Authorization:'Bearer '+cfg.token,'Square-Version':'2025-01-23'},signal:AbortSignal.timeout(8000)})
    if(!result.ok)continue
   }
   await change(store,ledger,empty,v=>{const a=v.claims[ref];if(a.status==='pending')a.closed=true})
  }
 }
 return {squareGuests,createCheckout,pay,webhook,status,checkin,deliver,reconcile,orders,expire}
}

function candleEmail(a,r,date,time,copy,photo){
 const rows=[
  ['When',date+'<br>'+time],
  ['Tickets',a.qty],['Location',esc(r.venue)+'<br>'+esc(r.address)],['Paid','$'+(a.total/100).toFixed(2)]
 ]
 return `<div style="padding:16px 8px;background:#fbe4e6">
 <div style="max-width:440px;margin:auto;background:white;color:#5a1e33;text-align:center;font:14px/1.55 Arial,sans-serif;border-radius:20px;overflow:hidden">
  <div style="padding:105px 10px 22px;background-color:#391326;${photo?"background-image:linear-gradient(#39132645,#391326df),url('cid:skyline');background-size:cover;background-position:center;":''}color:white">
   <small style="letter-spacing:4px">THE PILATES SOCIAL HTX</small>
   <h1 style="font:normal 30px Georgia,serif;margin:10px 0 0">Candlelight <i style="font-size:24px;color:#ffd3de">with a View</i></h1>
  </div>
  <div style="padding:20px 16px">
   <h2 style="font:normal 34px Georgia,serif;color:#761631;margin:0 0 6px">You’re booked</h2>
   See you on the mat, ${esc(r.name.split(' ')[0])}.
   <table role="presentation" width="100%" style="background:#fbecee;border-radius:14px;text-align:left;margin:18px 0;padding:12px">
    ${rows.map(([label,value])=>`<tr><td style="vertical-align:top;padding:5px 10px 5px 0;font:11px Arial,sans-serif;color:#903953;text-transform:uppercase">${label}</td><td style="padding:4px 0;font:13px/1.45 Arial,sans-serif">${value}</td></tr>`).join('')}
   </table>
   ${a.ids.map((id,i)=>`<div style="padding:22px 0 16px;border-top:1px dashed #e6bcc7">
    <img src="cid:qr${i}" width="196" height="196" alt="Ticket ${i+1} QR code" style="border:1px solid #efb3c6;border-radius:16px;padding:10px;background:#fff">
    <br><small>${esc(id)}</small>
    <p style="font:italic 21px Georgia,serif;color:#91234b;margin:8px 0">Show this QR at check-in</p>Ticket ${i+1} of ${a.qty}
   </div>`).join('')}
   <p style="margin:12px 8px">Bring your own mat if you have one. If not, we have a few you can borrow.</p>
   ${copy}<small>Keep your codes and the venue address private.</small>
  </div>
 </div></div>`
}
