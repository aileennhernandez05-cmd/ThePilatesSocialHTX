import {seatsHeld,remaining,checked,released,orderState,applyRefund,canAdjust,adjustSeats} from './inventory.mjs'
import {squareBuyer,squarePhone} from './square-buyer.mjs'
import {confirmation,sender} from './mail.mjs'
import {randomBytes,createHmac,timingSafeEqual,createHash} from 'node:crypto'
import {admission,bindBuyer,guestLink,passQR,schedule,ticketSummary} from './admission.mjs'
import {initial,february,clean,validNumber,houston,eventTitle} from './rules.mjs'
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
function recipientFor(guest){
 const phone=squarePhone(guest.phone)
 requireOK(phone,422,'Enter a phone number with the area code. For international numbers, include + and the country code.')
 return {display_name:guest.name,email_address:guest.email,phone_number:phone}
}
function ticketPickup(recipient,day,at){
 return {type:'PICKUP',state:'PROPOSED',pickup_details:{
  schedule_type:'SCHEDULED',pickup_at:new Date(houstonInstant(day+'T'+at)).toISOString(),
  recipient
 }}
}
const getCalendar=async store=>await store.get(ledger)||structuredClone(empty)
const displayEvent=e=>e&&({...e,title:eventTitle(e)})
const active=c=>displayEvent(c.events.find(e=>e.state==='featured'))
const occupied=(r,now)=>seatsHeld(r,now)>0
const count=(c,id,i,now)=>Object.values(c.claims).reduce((a,r)=>a+(r.eventId===id&&r.cls===i?seatsHeld(r,now):0),0)
export function requireOK(yes,status=400,message='Check your details and try again.'){
 if(!yes)throw Object.assign(Error(message),{status})
}
export const hash=v=>createHash('sha256').update(v).digest('hex')
export const same=(a,b)=>!!a&&!!b&&timingSafeEqual(Buffer.from(hash(String(a)),'hex'),Buffer.from(hash(String(b)),'hex'))
const random=()=>randomBytes(20).toString('hex')
const nameKey=ref=>'reg:'+ref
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
  pickup:val('SQUARE_TICKET_PICKUP')==='enabled',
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
  sold:paid.reduce((n,a)=>n+remaining(a),0), gross:paid.reduce((n,a)=>n+a.total,0),
  checked:rows.reduce((n,a)=>n+checked(a),0),
  review:Object.values(c.claims).filter(a=>a.status==='review'||orderState(a,now)==='processing'&&a.expires<=now).length,
  classes:e.sessions.map((s,i)=>({occupied:count(c,e.id,i+1,now),paid:paid.filter(a=>a.cls===i+1).reduce((n,a)=>n+remaining(a),0)}))
 }
 return {events:c.events.map(displayEvent),revision:c.revision,journey:summarizeVisits(visits||{},rows,now),stats,...(cfg?{open:!!enabled(e,cfg,now),checks:{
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
  c.events.unshift(displayEvent(e))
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
 const waivers=admission({read:()=>getCalendar(store),modify:fn=>change(store,ledger,empty,fn),reg,site:cfg.site,clock})
 const claim=async ref=>(await getCalendar(store)).claims[ref]
 async function createCheckout(i){
  requireOK(i?.type==='ticket'&&i.eventId&&i.eventId!=='december',410,'December sales are closed.')
  requireOK(i.consent===true&&typeof i.key==='string'&&/^[a-f0-9-]{36}$/.test(i.key)&&[i.name,i.email,i.phone].every(s=>typeof s==='string'&&s.trim()&&s.length<=150&&!/[\r\n]/.test(s))&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(i.email)&&/^[0-9()+. -]{7,22}$/.test(i.phone))
  const ref='R'+hash(i.key).slice(0,32),now=clock()
  const guest={name:i.name.trim(),email:i.email.trim(),phone:i.phone.trim()}
  requireOK(i.signatureName===guest.name,400,'Refresh and sign the waiver with your booking name.')
  const {cls,qty,eventId,revision,total,waiverVersion}=i
  requireOK(!!i.embedded===!!cfg.embedded,409,'Refresh to see current payment options.')
  const attending=i.attending===true
  const fingerprint=hash(JSON.stringify([guest,cls,qty,eventId,revision,total,waiverVersion,!!cfg.embedded,attending]))
  const plan=await change(store,ledger,empty,c=>{
   const e=active(c)
   requireOK(enabled(e,cfg,now),410,'Sales are closed for this event.')
   requireOK(eventId===e.id&&revision===c.revision&&waiverVersion===e.waiverVersion&&total===(e.price+e.fee)*qty,409,'Event details changed. Review your selection.')
   requireOK(validNumber(cls,1,e.sessions.length)&&validNumber(qty,1,e.limit))
   const s=e.sessions[cls-1],existing=c.claims[ref]
   const recipient=cfg.embedded?recipientFor(guest):null
   const pickup=recipient&&(existing?existing.pickup:cfg.pickup)?ticketPickup(recipient,e.date,s.at):null
   if(existing){
    requireOK(!existing.closed&&!existing.charging&&existing.fingerprint===fingerprint&&existing.status==='pending'&&existing.expires>now,409,'This request has changed or expired. Start again.')
   }else{
    requireOK(count(c,eventId,cls,now)+qty<=s.capacity,409,'Not enough spots left. Choose another class or quantity.')
    c.claims[ref]={eventId,pickup:!!pickup,visit:visitHash(i.visit),cls,qty,at:s.at,day:e.date,title:e.title,total,fingerprint,status:'pending',created:now,expires:Math.min(now+1800000,houstonInstant(e.closes))}
   }
   return {e,s,pickup,recipient}
  })
  const {e,s,pickup}=plan
  const row={ref,...guest,attending,signature:{name:guest.name,declaration},venue:e.venue,address:e.address,consentAt:new Date(now).toISOString(),waiver:e.waiver,waiverVersion,receipt:random(),codes:Array.from({length:qty},random)}
  await store.setJSON(nameKey(ref),row,{onlyIfNew:true})
  const fresh=await reg(ref)
  if(cfg.embedded){
   if(!fresh.order_id){
    // Freeze the directory decision before creating the order. Concurrent calls
    // and retries must use the same payload for Square's idempotency key.
    let customer=fresh.squareCustomerId
    if(customer===undefined){
     const resolved=await squareBuyer(sq,plan.recipient,i.firstName,i.lastName)
     customer=await change(store,nameKey(ref),null,r=>{
      requireOK(r,409)
      if(r.squareCustomerId===undefined)r.squareCustomerId=resolved
      return r.squareCustomerId
     })
    }
    const {order}=await sq('orders',{idempotency_key:ref,order:{location_id:cfg.location,reference_id:ref,
     ...(customer&&{customer_id:customer}),...(pickup&&{fulfillments:[pickup]}),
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
   const held=await claim(ref)
   requireOK(held.linked&&!held.closed&&held.status==='pending'&&held.expires>clock(),409,'This hold has expired.')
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
   a.charging=true;a.startedAt=now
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
  else if(['FAILED','CANCELED'].includes(p.status)){
   await closeCharge(p,ref)
   requireOK(false,402,'Payment was unsuccessful. Try another card.')
  }else if(p.id){
   await change(store,ledger,empty,c=>{
    const a=c.claims[ref]
    if(a.status==='pending'&&a.charging)a.processingId=p.id
   })
  }
  return {checking:true}
 }
 // A failed attempt on a reusable hosted link does not close that link.
 // For embedded cards, only the exact charge can relinquish its hold.
 async function closeCharge(p,ref){
  if(!p?.order_id||!p.id||p.location_id!==cfg.location)return
  const key=ref||(await store.get('order:'+hash(p.order_id)))?.ref
  if(!key)return
  const row=await reg(key)
  if(!row?.embedded||row.order_id!==p.order_id)return
  await change(store,ledger,empty,c=>{
   const a=c.claims[key]
   if(!a?.charging||a.status!=='pending'||a.paymentId||
      (a.processingId?a.processingId!==p.id:!ref&&p.reference_id!==key)||
      p.amount_money?.amount!==a.total||p.amount_money.currency!=='USD')return
   a.closed=true;a.charging=false;a.expires=clock()
  })
 }
 async function qr(r,a){
  return Promise.all(r.codes.flatMap((code,i)=>released(a,a.ids[i])?[]:[passQR('PS2.'+r.ref+'.'+code)]))
 }
 async function deliver(ref,manual=false){
  const r=await reg(ref),a=await claim(ref)
  requireOK(a?.status==='paid'&&remaining(a)>0&&r,409,'No active order.')
  if(!manual&&r.emailed)return
  if(!cfg.live&&!(cfg.inbox&&cfg.emailKey&&cfg.from))return
  const key=manual?'resend-'+ref+'-'+Math.floor(clock()/60000):'pshtx-confirm-'+ref
  const mail=await confirmation(a,r,ticketSummary(cfg.site,ref,a,r),await qr(r,a))
  const last=await claim(ref)
  requireOK(last?.status==='paid'&&last.adjustments?.length===a.adjustments?.length,409,'Order changed. Refresh it first.')
  const response=await transport('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+cfg.emailKey,'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify({...mail,from:sender(cfg.from),reply_to:cfg.reply||undefined,to:[cfg.live?r.email:cfg.inbox],subject:(cfg.live?'':'[Sandbox] ')+mail.subject}),signal:AbortSignal.timeout(9000)})
  requireOK(response.ok,502,'Confirmation delivery needs a retry.')
  const acceptedAt=clock(),result=await response.json().catch(()=>null)
  const attachment=mail.attachments.find(f=>!f.content_id)?.filename
  await change(store,ledger,empty,c=>{
   c.claims[ref].mail={acceptedAt,attachment,...(typeof result?.id==='string'?{providerId:result.id}:{})}
  })
  await change(store,nameKey(ref),null,v=>{v.emailed=acceptedAt})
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
  const legacy=/\bmidnight\s+pilates\b|^pilates\s*&\s*r\s*&\s*b\b/i.test(item?.name)
  if(o.line_items?.length!==1||!validNumber(qty,1,35)||!(legacy||/candle\s*light/i.test(item.name))||
     /vendor|test|mistletoe|galentine/i.test(item.name)||o.total_money?.amount!==p.amount_money.amount||
     o.total_money.currency!=='USD'||o.tenders?.length>1)return
  const f=o.fulfillments?.[0]
  return {payment:p.id,receipt:p.receipt_number||'',item:item.name,...(legacy?{legacy:true}:{}),qty,total:p.amount_money.amount,
   name:f?.pickup_details?.recipient?.display_name||f?.shipment_details?.recipient?.display_name||'',
   date:p.created_at,review:!!p.refunded_money?.amount}
 }
 async function squareGuests(d){
  requireOK(!cfg.prelaunch&&cfg.token&&cfg.location,409,'Connect Square first.')
  const c=await getCalendar(store)
  const event=c=>{
   const e=active(c)
   requireOK(e?.id===initial.id&&e.date===initial.date&&e.sessions.length===1&&e.sessions[0].at==='19:00',409,'Feature the January 22 Pilates & R&B class first.')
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
   requireOK(!a.legacy||d.confirmEvent===true,409,'Confirm that this purchase is for January 22.')
   requireOK(count(v,e.id,1,clock())+a.qty<=Math.min(35,e.sessions[0].capacity),409,'Not enough room. Pause sales and review existing bookings.')
   const ids=Array.from({length:a.qty},(_,i)=>'SQ-'+ref.slice(-10)+'-'+(i+1))
   v.claims[ref]={external:true,...(a.review&&{refunded:p.refunded_money.amount,refundReview:p.refunded_money.currency==='USD'}),eventId:e.id,cls:1,qty:a.qty,total:a.total,title:e.title,day:e.date,at:'19:00',
    paymentId:p.id,receipt:a.receipt,name:d.name.trim(),status:a.review?'review':'paid',reserved:true,
    created:Date.parse(a.date),imported:clock(),linked:true,ids,codes:ids.map(()=>random()),checked:{}}
   return {added:a.qty,review:a.review}
  })
 }
 async function refreshGuest(ref,p,refund){
  return change(store,ledger,empty,c=>{
   const a=c.claims[ref]
   requireOK(a?.external&&p?.id===a.paymentId&&p.location_id===cfg.location&&p.order_id&&squareRef(p.order_id)===ref,409)
   applyRefund(a,p,refund,p.status==='COMPLETED'&&p.amount_money?.amount===a.total&&p.amount_money?.currency==='USD',clock())
   return {status:a.status}
  })
 }
 async function settle(p,refund,background=false){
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
  if(background){
   const a=await claim(ref)
   // Avoid six competing writes to the whole calendar for unchanged payments.
   if(a?.status==='paid'&&a.paymentId===p.id&&p.amount_money?.currency==='USD'&&
    p.amount_money.amount===a.total&&(!r.embedded||p.source_type==='CARD')&&
    (!p.refunded_money||p.refunded_money.currency==='USD')&&
    (p.refunded_money?.amount??0)===(a.refunded??0)&&
    (r.squareCustomerId===undefined||a.directory==='linked'&&p.customer_id===r.squareCustomerId||
     a.directory==='check'&&(!r.squareCustomerId||r.squareCustomerId!==p.customer_id)))return {state:'paid'}
  }
  const now=clock()
  const state=await change(store,ledger,empty,c=>{
   const a=c.claims[ref]
   requireOK(a&&(!a.paymentId||a.paymentId===p.id)&&(!a.processingId||a.processingId===p.id),409,'Unexpected payment.')
   if(a.status==='refunded')return {status:a.status}
   const alreadyIssued=a.status==='paid'||a.status==='review'
   a.paymentId=p.id
   const matching=(!r.embedded||p.source_type==='CARD')&&p.amount_money?.currency==='USD'&&p.amount_money.amount===a.total
   // Distinguish payment confirmation from directory linkage. Never infer
   // a matching buyer from a cardholder label or expose Square IDs to Studio.
   if(matching&&r.squareCustomerId!==undefined){
    if(r.squareCustomerId&&p.customer_id===r.squareCustomerId)a.directory='linked'
    else if(p.customer_id||a.directory!=='linked')a.directory='check'
   }
   // A card submitted in time still owns its hold while Square settles it.
   // A mismatch, a closed link or an unsolicited late payment cannot mint a seat.
   const late=a.status==='pending'&&(a.closed||houston(now)>=a.day+'T'+a.at||
    a.expires<=now&&!(a.charging&&a.startedAt<a.expires))
   if(matching&&!late&&a.status==='pending'&&!(p.refunded_money?.amount>=a.total)){
    const key='C'+a.cls
    const first=(c.next[key]||1000)+1
    c.next[key]=first+a.qty-1
    a.ids=Array.from({length:a.qty},(_,i)=>'PSHTX-'+key+'-'+String(first+i).padStart(4,'0'))
    a.status='paid';a.paidAt=now;a.checked={}
    bindBuyer(c,a,r)
   }
   if(late){
    a.reserved=occupied(a,now);a.status='review'
   }
   applyRefund(a,p,refund,matching,now)
   a.charging=false
   return {status:a.status,send:a.status==='paid'&&remaining(a)>0&&(!background||!alreadyIssued)}
  })
  if(state.send)await deliver(ref)
  return {state:state.status}
 }
 async function webhook(raw,sig){
  requireOK(verifySig(cfg,raw,sig),401,'Invalid signature.')
  const event=JSON.parse(raw),obj=event.data?.object
  if(['payment.updated','payment.created'].includes(event.type)){
   if(obj?.payment?.status==='COMPLETED')await settle(obj.payment)
   if(['FAILED','CANCELED'].includes(obj?.payment?.status))await closeCharge(obj.payment)
  }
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
  const result={candlelight:a.eventId===initial.id,title:eventTitle(a),date:a.day,venue:r.venue,status:a.status,mode:cfg.prelaunch?'prelaunch':cfg.live?'live':'sandbox',ids:[]}
  if(a.status==='paid'){
   const seats=ticketSummary(cfg.site,ref,a,r)
   if(!seats.length)result.status='released'
   else Object.assign(result,{ids:seats.map(t=>t.id),seats,qrs:await qr(r,a),name:r.name.split(' ')[0],emailed:!!r.emailed})
  }else if(a.status==='pending'&&a.closed&&r.embedded)result.status='expired'
  return result
 }
 // Attendance is per signed seat. Keep older numeric entry times and retain
 // a revision after undo, so a delayed request cannot replay an older action.
 function arrival(a,id){
  const log=a.doorLog?.[id]||[],stamp=a.checked?.[id]
  return {enteredAt:Number.isFinite(stamp)?stamp:null,version:log.length,
   via:stamp?log.at(-1)?.via:undefined,correctedAt:!stamp?log.at(-1)?.at:undefined}
 }
 async function checkin({id,undo,verified,waiverOnly,inspect,confirm,version,via,overrideDay},host=false){
  if(!id)return roster()
  const match=typeof id==='string'&&/^PS2\.([RS][0-9a-f]{32})\.([0-9a-f]{40})$/.exec(id)
  const row=match?.[1]?.startsWith('S')?{...await claim(match[1]),ref:match[1]}:match?await reg(match[1]):null
  const index=row?.codes?.indexOf(match?.[2])??-1
  if(index<0)return {result:'notfound'}
  function visit(c,commit=false){
   const a=c.claims[row.ref]
   if(a?.status==='refunded'||a?.status==='review')return {result:a.status}
   if(a?.status!=='paid'||active(c)?.id!==a.eventId||!a.ids?.[index])return {result:'notfound'}
   if(released(a,a.ids[index]))return {result:'released'}
   const ticket=a.ids[index],was=a.checked?.[ticket],signer=a.signatures?.[ticket]
   const now=clock(),local=houston(now)
   const details=()=>({id:ticket,name:signer?.name||row.name,day:a.day,time:a.at,local,...arrival(a,ticket)})
   const state=was?'already':!signer?'waiver':a.external?'verify':'ready'
   if(inspect===true)return {result:state,...details()}
   if(waiverOnly===true)return {result:!was&&signer?'signed':state,id:ticket}
   if(!undo&&was)return {result:'already',...details()}
   if(!undo&&!signer)return {result:'waiver',id:ticket}
   if(!undo&&a.external&&verified!==true)return {result:'verify',...details()}
   if(!commit)return {result:'confirm',...details()}
   if(version!==arrival(a,ticket).version||undo&&!was)return {result:'changed',...details()}
   // Only a Studio session may explicitly override the event date. Never
   // accept a role, timestamp or time zone from the scanner request.
   if(!undo&&local.slice(0,10)!==a.day&&(!host||overrideDay!==local.slice(0,10)))return {result:'date',...details()}
   a.doorLog??={}
   const log=a.doorLog[ticket]??=[]
   log.push({at:now,via:via==='scan'?'scan':'list',action:undo?'undo':'in',access:host?'studio':'pin',
    ...(undo?{previous:was}:{})})
   if(undo)delete a.checked[ticket]
   else{a.checked??={};a.checked[ticket]=now}
   return {result:undo?'undone':'ok',...details()}
  }
  const commit=inspect!==true&&waiverOnly!==true&&Number.isSafeInteger(version)&&
   (undo===true?confirm==='undo':(undo===false||undo===undefined)&&confirm==='present')
  const outcome=commit?await change(store,ledger,empty,c=>visit(c,true)):visit(await getCalendar(store))
  if(outcome.result==='waiver'&&inspect!==true){
   const url=guestLink(cfg.site,row.ref,index,row.codes[index])
   return {...outcome,url,qr:await passQR(url)}
  }
  return outcome
 }
 async function roster(){
  const c=await getCalendar(store),event=active(c)
  const guests=(await Promise.all(Object.entries(c.claims).filter(([,a])=>a.eventId===event.id&&a.status==='paid').map(async([ref,a])=>{
   const r=a.external?a:await reg(ref)
   return a.ids.map((id,i)=>({id,...(a.external?{external:true,receipt:a.receipt,seat:i+1,quantity:a.qty}:{}),name:a.signatures?.[id]?.name||r.name,buyer:r.name,signed:!!a.signatures?.[id],cls:a.cls,in:!!a.checked?.[id],time:a.at,day:a.day,...arrival(a,id),code:'PS2.'+ref+'.'+r.codes[i]})).filter(g=>!released(a,g.id))
  }))).flat()
  return {guests,title:event?.title,day:event?.date}
 }
 async function reconcile(ref,background=false){
  if(/^S[0-9a-f]{32}$/.test(ref)){
   const a=await claim(ref)
   requireOK(a?.external,404)
   const {payment}=await sq('payments/'+encodeURIComponent(a.paymentId))
   return refreshGuest(ref,payment,false)
  }
  requireOK(/^R[0-9a-f]{32}$/.test(ref),400)
  const r=await reg(ref)
  requireOK(r?.order_id,409)
  const snapshot=await claim(ref)
  // A payment that is already known can be checked directly, even if the
  // Orders listing is delayed or the event has no pickup fulfillment.
  const known=snapshot?.paymentId||snapshot?.processingId
  if(known){
   const {payment}=await sq('payments/'+encodeURIComponent(known))
   requireOK(payment?.id===known&&payment.order_id===r.order_id&&payment.location_id===cfg.location,409)
   if(payment.status==='COMPLETED')await settle(payment,false,background)
   else if(['FAILED','CANCELED'].includes(payment.status))await closeCharge(payment,ref)
   return {ok:true}
  }
  const {order}=await sq('orders/'+encodeURIComponent(r.order_id))
  requireOK(order?.id===r.order_id&&order.reference_id===ref&&order.location_id===cfg.location,409)
  requireOK(!order.tenders||order.tenders.length<=1,409,'Review this payment in Square.')
  const id=order.tenders?.find(t=>t.payment_id||t.id)
  if(id){
   const {payment}=await sq('payments/'+encodeURIComponent(id.payment_id||id.id))
   requireOK(payment?.order_id===r.order_id&&payment.id===(id.payment_id||id.id)&&payment.location_id===cfg.location,409)
   if(payment.status==='COMPLETED')await settle(payment,false,background)
   else if(['FAILED','CANCELED'].includes(payment.status))await closeCharge(payment)
  }else if(order.state==='CANCELED'){
   await change(store,ledger,empty,c=>{
    const a=c.claims[ref]
    if(a?.status==='pending'&&!a.paymentId&&!a.processingId){
     a.closed=true;a.charging=false;a.expires=clock()
    }
   })
  }
  return {ok:true}
 }
 // Bound each sweep, rotate even when a single Square request fails, and
 // retain unresolved seats. No CreatePayment, refund or customer writes.
 async function sync(){
  const now=clock()
  const cutoff=houston(now-86400000).slice(0,10)
  const refs=Object.entries((await getCalendar(store)).claims)
   .filter(([,a])=>a.status==='pending'&&!a.closed&&(a.linked||a.charging)||
    (a.status==='review'||a.status==='paid')&&a.paymentId&&a.day>=cutoff)
   .map(([ref])=>ref).sort()
  if(!refs.length)return {checked:0,unverified:0}
  const selected=await change(store,'meta:payment-sync',{},cursor=>{
   if(cursor.next>now)return []
   const i=Math.max(0,refs.findIndex(ref=>ref>cursor.last))
   const batch=refs.slice(i).concat(refs.slice(0,i)).slice(0,6)
   cursor.last=batch.at(-1);cursor.next=now+55000
   return batch
  })
  const result=await Promise.allSettled(selected.map(ref=>reconcile(ref,true)))
  return {checked:selected.length,unverified:result.filter(x=>x.status==='rejected').length}
 }
 async function adjust(d){
  requireOK(typeof d.ref==='string'&&/^[RS][a-f0-9]{32}$/.test(d.ref),400)
  return change(store,ledger,empty,c=>adjustSeats(c.claims[d.ref],d,clock(),requireOK))
 }
 async function orders(){
  const c=await getCalendar(store)
  const paid=Object.entries(c.claims).filter(([,a])=>(a.status==='paid'||a.refundReview)&&a.paymentId&&!a.external)
  const names=await store.buyerNames(paid.map(([ref])=>ref))
  const orders=Object.entries(c.claims).map(([ref,a])=>({
   ref,...(a.external?{external:true,name:a.name,receipt:a.receipt}:names.has(ref)?{name:names.get(ref)}:{}),
   title:eventTitle(a),mail:a.mail,directory:a.status==='paid'?a.directory:undefined,day:a.day,time:a.at,quantity:a.qty,total:a.total,expires:a.expires,
   status:orderState(a,clock()),linked:!!(a.linked||a.paymentId||a.charging),
   remaining:remaining(a),refunded:a.refunded||0,version:a.adjustments?.length||0,
   changes:a.adjustments,canAdjust:canAdjust(a,clock()),
   refundReview:!!a.refundReview,
   waivers:a.ids?.map(id=>({id,released:released(a,id),name:a.signatures?.[id]?.name,signedAt:a.signatures?.[id]?.consentAt,entered:!!a.checked?.[id],...arrival(a,id)}))
  })).reverse()
  return {mode:cfg.prelaunch?'prelaunch':cfg.live?'live':'sandbox',canImport:!!(cfg.token&&cfg.location&&!cfg.prelaunch),orders}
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
    if(last.status!=='pending'||last.closed||last.paymentId)continue
    const result=await transport(cfg.host+'/v2/online-checkout/payment-links/'+encodeURIComponent(r.link_id),{
     method:'DELETE',headers:{Authorization:'Bearer '+cfg.token,'Square-Version':'2025-01-23'},signal:AbortSignal.timeout(8000)})
    if(!result.ok)continue
    // A buyer could have paid between reading the order and retiring the
    // link. Require a fresh canceled order with no tender to release it.
    await reconcile(ref,true)
    continue
   }
   await change(store,ledger,empty,v=>{const a=v.claims[ref];if(a.status==='pending')a.closed=true})
  }
 }
 return {waivers,squareGuests,createCheckout,pay,webhook,status,checkin,deliver,reconcile,orders,expire,adjust,sync}
}
