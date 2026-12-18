import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createHmac} from 'node:crypto'
import {handle} from '../worker.mjs'
import {buildOrder,reserve} from '../public/ticketing.js'
import {configuration,tickets} from '../lib/core.mjs'
import {hostedStore} from '../lib/store.mjs'
function setup(){
 const raw=new DatabaseSync(':memory:')
 for(const file of ['0001_records','0002_ideas'])raw.exec(readFileSync('migrations/'+file+'.sql','utf8'))
 const DB={prepare(sql){const stmt=raw.prepare(sql)
  const wrap=(...args)=>({bind:wrap,run:()=>({meta:stmt.run(...args)}),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)})})
  return wrap()
 }}
 const site='https://staging.invalid',env={DB,PSHTX_CONTEXT:'sandbox',SANDBOX_ID:'test',SANDBOX_URL:site,SANDBOX_OWNER_PASSWORD:'TEST OWNER LOCAL ONLY 123',SANDBOX_CHECKIN_PIN:'617283',SANDBOX_SQUARE_ACCESS_TOKEN:'fake',SANDBOX_SQUARE_LOCATION_ID:'venue',SANDBOX_SQUARE_WEBHOOK_SIGNATURE_KEY:'test',SANDBOX_SQUARE_WEBHOOK_URL:site+'/api/webhook',SANDBOX_RESEND_API_KEY:'test',SANDBOX_EMAIL_FROM:'test@example.com',SANDBOX_INBOX:'owner@example.com'}
 const event={id:'fixture',title:'Test mat session',date:'2027-02-20',when:'February',venue:'Houston',state:'featured',price:4000,fee:150,limit:4,opens:'2027-01-02T10:00',closes:'2027-02-16T12:00',sessions:[{at:'10:15',duration:45,capacity:1},{at:'11:45',duration:45,capacity:4}],address:'PRIVATE PLACE',waiver:'Test consent',waiverVersion:'test-v1',accepted:true}
 const h={origin:site,Authorization:'Basic '+Buffer.from('owner:'+env.SANDBOX_OWNER_PASSWORD).toString('base64'),'X-Studio':'1'}
 let now=Date.parse('2027-02-03T16:00:00Z')
 const links=new Map(),mail=[],controls={}
 const transport=async(url,init)=>{
  const data=init.body?JSON.parse(init.body):null
  if(url==='https://api.resend.com/emails'){
   if(controls.fail)return new Response(null,{status:500})
   mail.push(data)
   return Response.json({ok:true})
  }
  assert.ok(url.startsWith('https://connect.squareupsandbox.com/v2/'))
  if(url.endsWith('/customers/search')){
   (controls.searches??=[]).push(data.query.filter)
   if(controls.directoryDown)return Response.json({},{status:503})
   return Response.json(controls.lookup?.(data.query.filter)??{})
  }
  if(url.endsWith('/customers')){
   (controls.creates??=[]).push(data)
   return Response.json({customer:{...data,id:'new-profile'}})
  }
  if(url.endsWith('/orders')&&controls.squareCard){
   controls.orderCalls=(controls.orderCalls||0)+1
   if(controls.rejectOrder)return controls.rejectOrder()
   controls.created=data.order
   const item=data.order.line_items[0]
   return Response.json({order:{...data.order,id:'order-'+data.order.reference_id,total_money:{amount:item.base_price_money.amount*Number(item.quantity),currency:'USD'}}})
  }
  if(url.endsWith('/payments')&&controls.squareCard)return controls.squareCard(data)
  if(url.endsWith('/online-checkout/payment-links')){
   if(controls.rejectLink)return controls.rejectLink()
   const id=data.idempotency_key
   links.set(id,data)
   return Response.json({payment_link:{id:'link'+id,order_id:'ord'+id,url:'https://sandbox.square.link/u/'+id}})
  }
  if(init.method==='DELETE'){controls.deleted=url;return Response.json({ok:true})}
  if(url.includes('/payments/'))return Response.json({payment:controls.payment})
  if(url.includes('/orders/'))return Response.json({order:controls.order})
  throw Error('Unexpected network call')
 }
 const request=(path,data,headers=h)=>handle(new Request(site+'/api/'+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',...headers},body:data?JSON.stringify(data):undefined}),{ip:'x'},env,null,transport,()=>now)
 const get=async(path,data)=>{const r=await request(path,data);const j=await r.json();assert.ok(r.ok,path+' '+JSON.stringify(j));return j}
 const order=async(cls=1,qty=1)=>buildOrder(await get('ticket-event'),cls,qty,true,crypto.randomUUID(),{name:'Test Buyer',email:'test@example.com',phone:'713-555-0100'})
 const book=async(cls,qty,override={})=>{
  const o={...await order(cls,qty),...override}
  const {url}=await reserve(await get('ticket-event'),o,(url,opts)=>request('checkout',JSON.parse(opts.body)))
  const ref=url.split('/').pop()
  const payload=links.get(ref)
  const status=()=>get('status?'+payload.checkout_options.redirect_url.split('?')[1])
  const payment={id:'pay'+ref,order_id:'ord'+ref,status:'COMPLETED',location_id:'venue',amount_money:{amount:o.total,currency:'USD'}}
  return {ref,payment,status,payload,o}
 }
 const webhook=(payment,refund=false)=>{
  const d=refund?{type:'refund.updated',data:{object:{refund:{status:'COMPLETED',payment_id:payment.id,amount_money:payment.refunded_money}}}}:{type:'payment.updated',data:{object:{payment}}}
  const sig=createHmac('sha256','test').update(env.SANDBOX_SQUARE_WEBHOOK_URL+JSON.stringify(d)).digest('base64')
  return request('webhook',d,{'x-square-hmacsha256-signature':sig})
 }
 const cfg=configuration(env,site),service=tickets(hostedStore(DB,cfg.store),cfg,transport,()=>now)
 return {service,request,get,event,open:()=>get('admin/event',{revision:0,event}),order,book,links,mail,webhook,controls,advance:ms=>now+=ms,env}
}
test('private stage, closed sales, no legacy checkout or fake payment, credentials isolated',async()=>{
 const {request,get,links,env}=setup()
 assert.equal((await request('event',null,{})).status,401)
 assert.equal((await get('ticket-event')).mode,'closed')
 for(const type of ['ticket','vendor'])assert.equal((await request('checkout',{type,cls:1,qty:1})).status,410)
 assert.equal((await request('mock-pay')).status,404)
 assert.equal(links.size,0)
 assert.throws(()=>configuration(env,'https://pilatessocialhtx.com'))
 assert.throws(()=>configuration({SQUARE_ENV:'production'},'https://pilatessocialhtx.com'))
 assert.equal((await request('webhook',{})).status,401)
})
test('public event never returns private location, sales close exactly on CT cutoff, consent and prices enforced',async()=>{
 const {get,open,order,event,request,advance}=setup()
 await open()
 assert.equal(JSON.stringify(await get('event')).includes(event.address),false)
 const o=await order()
 for(const change of [{qty:5,total:20750},{total:0},{consent:false},{waiverVersion:'old'},{revision:0},{cls:3}])assert.equal((await request('checkout',{...o,...change})).ok,false)
 advance(Date.parse('2027-02-16T18:00Z')-Date.parse('2027-02-03T16:00Z'))
 assert.equal((await get('ticket-event')).window,'ended')
 assert.equal((await request('checkout',o)).status,410)
})
test('last seat race, retries, expired holds, last-minute payments go to review',async()=>{
 const {open,request,get,order,links,advance,webhook,controls,service}=setup()
 await open()
 const orders=await Promise.all([order(),order()])
 const attempts=await Promise.all(orders.map(o=>request('checkout',o)))
 assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409])
 await get('checkout',orders[attempts.findIndex(x=>x.ok)])
 assert.equal(links.size,1)
 assert.equal((await get('sold'))[1],1)
 advance(1800001)
 // Expiration on this host is insufficient while Square can still take money.
 assert.equal((await get('sold'))[1],1)
 const ref=[...links.keys()][0]
 assert.equal((await request('checkout',{...orders[0],key:crypto.randomUUID()})).status,409)
 controls.order={id:'ord'+ref,reference_id:ref,location_id:'venue',state:'CANCELED'}
 await service.expire()
 assert.equal((await get('sold'))[1],0)
 await get('checkout',await order())
 assert.ok((await webhook({id:'p',order_id:'ord'+ref,status:'COMPLETED',location_id:'venue',amount_money:{amount:4150,currency:'USD'}})).ok)
 assert.equal((await get('admin/orders')).orders.find(x=>x.ref===ref).status,'review')
 assert.equal((await get('sold'))[1],1)
})
test('per-order payment, QR email and receipt, duplicate webhooks, admission and full refund',async()=>{
 const {open,book,webhook,request,get,controls,mail,advance}=setup()
 await open()
 const {ref,payment,status,payload}=await book(2,2)
 assert.equal(payload.order.line_items[0].base_price_money.amount,4150)
 assert.equal(payload.order.line_items[0].quantity,'2')
 assert.equal((await status()).status,'pending')
 assert.equal((await get('status?ref='+ref)).status,'unknown')
 assert.ok((await webhook(payment)).ok)
 assert.ok((await webhook(payment)).ok)
 const paid=await status()
 assert.equal(paid.status,'paid')
 assert.equal(new Set(paid.ids).size,2)
 assert.equal(paid.qrs.length,2)
 assert.ok(paid.qrs.every(q=>q.startsWith('data:image/png;base64,')))
 assert.ok(!JSON.stringify(paid).includes('PRIVATE PLACE'))
 assert.equal(mail.length,1)
 assert.ok(mail[0].html.includes('PRIVATE PLACE'))
 assert.equal(mail[0].attachments.length,3)
 assert.deepEqual(mail[0].to,['owner@example.com'])
 advance(17*86400000)
 const pin='617283',scan=(id,undo=false)=>get('checkin',{pin,id,undo,version:undo?1:0,confirm:undo?'undo':'present'})
 const code=(await get('checkin',{pin})).guests[0].code
 assert.equal((await scan(paid.ids[0])).result,'notfound')
 for(const [undo,want] of [[false,'ok'],[false,'already'],[true,'undone']])assert.equal((await scan(code,undo)).result,want)
 controls.payment={...payment,refunded_money:payment.amount_money}
 assert.ok((await webhook(controls.payment,true)).ok)
 await webhook(payment)
 assert.equal((await scan(code)).result,'refunded')
 assert.equal((await status()).status,'refunded')
 assert.equal((await get('sold'))[2],0)
 assert.equal((await request('resend-email',{pin,ref})).status,409)
})
test('payment mismatches, retry after email outage, manual reconciliation and partial refund',async()=>{
 const {open,book,webhook,get,controls,mail}=setup()
 await open()
 const a=await book(),b=await book(2,4)
 await webhook({...a.payment,amount_money:{currency:'USD',amount:1}})
 assert.equal((await a.status()).status,'review')
 controls.fail=true
 assert.equal((await webhook(b.payment)).status,502)
 assert.equal((await b.status()).emailed,false)
 controls.fail=false
 controls.payment=b.payment
 controls.order={id:b.payment.order_id,location_id:'venue',reference_id:b.ref,tenders:[{payment_id:b.payment.id}]}
 await get('admin/orders',{ref:b.ref})
 assert.equal(mail.length,1)
 assert.equal((await b.status()).ids.length,4)
 controls.payment={...b.payment,refunded_money:{amount:4150,currency:'USD'}}
 await webhook(controls.payment,true)
 assert.equal((await b.status()).status,'review')
 assert.equal((await get('sold'))[2],4)
})
test('different class times stay tied to paid capacity after owner saves',async()=>{
 const {open,book,webhook,get,request,event}=setup()
 await open()
 await webhook((await book()).payment)
 event.sessions[0].capacity=0
 assert.equal((await request('admin/event',{revision:1,event})).status,409)
 event.sessions[0].capacity=2
 await get('admin/event',{revision:1,event})
 assert.equal((await get('sold'))[1],1)
})
test('private vendor intake, approval and random idea draws without repeats',async()=>{
 const {request,get}=setup()
 const form={brand:'Test',email:'test@example.com',interest:'Pop-up only',offer:'Example',profile:'@test'}
 await get('vendors',form);await get('vendors',form)
 const {vendors}=await get('admin')
 assert.equal(vendors.length,1)
 await get('admin/vendor',{id:vendors[0].id,previous:'pending',status:'approved'})
 assert.equal((await get('admin')).vendors[0].status,'approved')
 const note={author:'Test Guest',topic:'The class',idea:'Rooftop'}
 await get('ideas',note);await get('ideas',note)
 const key=crypto.randomUUID()
 const {note:n}=await get('admin/ideas/draw',{key})
 assert.equal(n.id,(await get('admin/ideas/draw',{key})).note.id)
 assert.equal((await get('admin/ideas/draw',{key:crypto.randomUUID()})).note,null)
 assert.equal((await request('admin/ideas/update',{id:n.id,feature:true})).status,409)
 assert.deepEqual(await get('ideas'),{features:[]})
})
test('expiry only requests removal of this ledger’s matching unpaid links',async()=>{
 const {open,book,service,controls,advance,webhook}=setup()
 await open()
 const unpaid=await book(),paid=await book(2,2)
 await webhook(paid.payment)
 advance(1800001)
 controls.order={id:unpaid.payment.order_id,location_id:'venue',reference_id:'wrong',state:'DRAFT'}
 await service.expire()
 assert.equal(controls.deleted,undefined)
 controls.order.reference_id=unpaid.ref
 await service.expire()
 assert.equal(controls.deleted,'https://connect.squareupsandbox.com/v2/online-checkout/payment-links/link'+unpaid.ref)
 assert.equal((await paid.status()).status,'paid')
 assert.equal((await unpaid.status()).status,'pending')
})
test('simultaneous settlements keep unique ticket numbers, admission and checked flags',async()=>{
 const {open,book,webhook,get,advance}=setup()
 await open()
 const [a,b]=await Promise.all([book(2,2),book(2,2)])
 await Promise.all([webhook(a.payment),webhook(b.payment)])
 const ids=[...(await a.status()).ids,...(await b.status()).ids]
 assert.equal(new Set(ids).size,4)
 const pin='617283'
 const id=(await get('checkin',{pin})).guests[0].code
 advance(17*86400000)
 const intent={pin,id,version:0,confirm:'present'}
 const results=await Promise.all([get('checkin',intent),get('checkin',intent)])
 assert.deepEqual(results.map(x=>x.result).sort(),['already','ok'])
})
test('live host rejects spoofed studio headers, duplicate draws and incorrect PIN retries',async()=>{
 const {env,request}=setup()
 const host='https://pilatessocialhtx.com'
 const cfg={DB:env.DB,PSHTX_CONTEXT:'live',PSHTX_ORIGIN:host,OWNER_PASSWORD:'Long local password for tests',SQUARE_ENV:'production'}
 const get=p=>handle(new Request(host+p,{headers:{'oai-authenticated-user-email':'test@example.com'}}),{},cfg)
 assert.equal((await get('/api/admin/ideas')).status,401)
 assert.equal((await get('/admin')).status,401)
 assert.equal((await (await get('/api/ticket-event')).json()).mode,'closed')
 for(let n=0;n<8;n++)assert.equal((await request('checkin',{pin:'000000'})).status,403)
 assert.equal((await request('checkin',{pin:'000000'})).status,429)
})
test('approved vendor booking is scoped, private, revocable and idempotent',async()=>{
 const {get,request,open,event,links,mail}=setup()
 await open()
 await get('vendors',{brand:'Flowers',email:'vendor@example.com',interest:'Pop-up only',offer:'Flowers',profile:'@flowers'})
 const {id}=(await get('admin')).vendors[0]
 const issue={id,event:event.id,action:'issue',version:0}
 assert.equal((await request('admin/vendor-link',issue,{})).status,401)
 assert.equal((await request('admin/vendor-link',issue)).status,409)
 await get('admin/vendor',{id,previous:'pending',status:'approved'})
 const first=await get('admin/vendor-link',issue)
 await get('admin/vendor-link',{...issue,action:'revoke',version:1})
 assert.equal((await request('vendor-booking',{code:first.code,action:'reserve'})).status,404)
 const {code}=await get('admin/vendor-link',{...issue,version:2})
 const view=await get('vendor-booking',{code,action:'view'})
 assert.equal(view.booked,false)
 assert.ok(!JSON.stringify(view).includes('vendor@example.com')&&!JSON.stringify(view).includes(event.address))
 const results=await Promise.all([1,2].map(()=>get('vendor-booking',{code,action:'reserve'})))
 assert.ok(results.every(x=>x.booked))
 const dashboard=await get('admin')
 assert.equal(dashboard.vendors[0].spots.length,1)
 assert.ok(dashboard.vendors[0].spots[0].booked)
 assert.equal(dashboard.stats.sold,0)
 assert.equal(links.size+mail.length,0)
 assert.equal((await request('admin/vendor-link',{...issue,version:3})).status,409)
})

test('prelaunch keeps the public domain indexable and the alternate hostname out of search',async()=>{
 const {env}=setup()
 const domain='https://pilatessocialhtx.com',preview='https://fixture.example.workers.dev'
 Object.assign(env,{PSHTX_CONTEXT:'prelaunch',PRELAUNCH_DOMAIN:domain,PRELAUNCH_URL:preview,
  ASSETS:{fetch:async()=>new Response(readFileSync('public/index.html','utf8'))}})
 const page=url=>handle(new Request(url),{},env)
 for(const path of ['/','/events','/events/mats-and-mistletoe','/vendors']){
  const r=await page(domain+path)
  assert.equal(r.status,200)
  assert.equal(r.headers.get('x-robots-tag'),null)
  assert.equal((await page(preview+path)).headers.get('x-robots-tag'),'noindex')
 }
 const www=await page('https://www.pilatessocialhtx.com/events?from=ig')
 assert.equal(www.status,301)
 assert.equal(www.headers.get('location'),domain+'/events?from=ig')
 assert.equal((await page('https://other.example.workers.dev/')).status,503)
 assert.equal((await page(domain+'/admin')).status,403)
 delete env.PRELAUNCH_DOMAIN
 assert.equal((await page(domain)).status,503)
})
test('prelaunch isolates credentials, owner actions and closed sales even with live flags set',async()=>{
 const {env}=setup()
 const site='https://pilatessocialhtx.com'
 Object.assign(env,{PSHTX_CONTEXT:'prelaunch',PRELAUNCH_DOMAIN:site,OWNER_PASSWORD:env.SANDBOX_OWNER_PASSWORD,
  SQUARE_ENV:'production',PSHTX_LIVE_SALES:'enabled',SQUARE_ACCESS_TOKEN:'unused',RESEND_API_KEY:'unused'})
 const cfg=configuration(env,site)
 assert.equal(cfg.store,'pshtx-v2-live')
 assert.equal(cfg.enable,false)
 assert.ok(!cfg.ready&&!cfg.token&&!cfg.emailKey&&!cfg.signing)
 const auth={authorization:'Basic '+Buffer.from('owner:'+env.OWNER_PASSWORD).toString('base64'),'x-studio':'1'}
 const call=(path,method='GET',headers={})=>handle(new Request(site+path,{method,headers:{'content-type':'application/json',...headers},body:method==='POST'?'{}':undefined}),{},env,null,()=>assert.fail('unexpected outbound request'))
 for(const path of ['/admin','/api/admin','/api/admin/orders'])assert.equal((await call(path)).status,401)
 assert.equal((await (await call('/api/admin','GET',auth)).json()).mode,'prelaunch')
 assert.equal((await (await call('/api/ticket-event')).json()).mode,'closed')
 assert.equal((await call('/api/ideas')).status,200)
 assert.equal((await call('/api/webhook','POST')).status,401)
 for(const path of ['checkout','vendor-booking','vendors','vendor-apply','resend-email','admin/vendor-link','admin/orders','admin/verify-square']){
  assert.equal((await call('/api/'+path,'POST',auth)).status,410,path)
 }
})

test('Pilates & R&B one and two ticket checkout, signed settlement, email and QR admission',async()=>{
 const {get,book,order,request,advance,mail,webhook,links,env}=setup()
 env.SANDBOX_EMAIL_FROM='Midnight Pilates <test@example.com>'
 env.ASSETS={fetch:async()=>new Response(readFileSync("public/forme-night.jpg"),{headers:{"content-type":"image/jpeg"}})}
 advance(Date.parse('2027-01-01T15:00Z')-Date.parse('2027-02-03T16:00Z'))
 const event=(await get('admin')).events[0]
 event.sessions[0].capacity=8
 Object.assign(event,{address:'PRIVATE FIXTURE',opens:'2026-12-16T00:00',closes:'2027-01-22T19:00',accepted:true})
 await get('admin/event',{revision:0,event})
 const listing=await get('ticket-event')
 assert.deepEqual(listing.sessions,[{at:'19:00',duration:null,maxOrder:4}])
 assert.equal(listing.waiverVersion,'2027-01-22-v1')
 assert.doesNotMatch(JSON.stringify(listing),/PRIVATE FIXTURE|capacity/)
 const input=await order()
 for(const change of [{signatureName:null},{signatureName:'Someone else'},{consent:false},{waiverVersion:'old'},{qty:5,total:20750},{total:4000}])
  assert.equal((await request('checkout',{...input,...change})).ok,false)
 assert.equal(links.size,0)
 for(const qty of [1,2]){
  const {payment,status,payload}=await book(1,qty)
  assert.equal(payload.order.line_items[0].base_price_money.amount,4150)
  assert.equal(payload.order.line_items[0].quantity,String(qty))
  assert.match(payload.checkout_options.redirect_url,/^https:\/\/staging\.invalid\/thanks\.html\?ref=/)
  assert.doesNotMatch(JSON.stringify(payload),/PRIVATE FIXTURE/)
  assert.equal((await status()).status,'pending')
  assert.equal((await webhook(payment)).status,200)
  const paid=await status()
  assert.equal(paid.ids.length,qty)
  assert.equal(paid.candlelight,true)
  assert.doesNotMatch(JSON.stringify(paid),/PRIVATE FIXTURE/)
  const email=mail.at(-1)
  assert.equal(email.from,'The Pilates Social HTX <test@example.com>')
  assert.equal(paid.title,'Pilates & R&B')
  assert.match(payload.order.line_items[0].name,/^Pilates & R&B · 2027-01-22/)
  assert.equal(email.subject,'[Sandbox] Pilates & R&B · Your '+(qty===1?'Ticket & Waiver':'Tickets & Waivers'))
  assert.match(email.html,/<h1[^>]*>Pilates<br>&amp; R&amp;B<\/h1>/)
  assert.doesNotMatch(email.subject+email.html+email.text,/Midnight Pilates|Candlelight/i)
  assert.match(email.text,/Liability Waiver/)
  assert.ok(email.html.indexOf('Liability Waiver')<email.html.indexOf('cid:qr0'))
  assert.ok(email.text.includes(event.waiver))
  assert.equal(email.attachments.length,qty+2)
  assert.equal(email.attachments.at(-2).content_id,'skyline')
  assert.match(email.html,/signed liability waiver/)
  const pdf=email.attachments.at(-1)
  assert.equal(pdf.filename,'Pilates-Social-Waiver.pdf')
  assert.equal(Buffer.from(pdf.content,'base64').subarray(0,5).toString(),'%PDF-')
  assert.match(email.html,/cid:skyline/)
  assert.equal(email.html.match(/Show this QR at check-in/g).length,qty)
  assert.doesNotMatch(email.html,/Wallet|Preview|Sample Guest/)
  assert.match(email.html,/Bring your own mat if you have one. If not, we have a few you can borrow/)
  assert.match(email.html,/PRIVATE FIXTURE/)
  assert.match(email.html,/7:00 PM CT/)
  assert.ok(email.html.includes(qty===1?'$41.50':'$83.00'))
  const pin='617283'
  const roster=(await get('checkin',{pin})).guests
  assert.doesNotMatch(JSON.stringify(roster),/PRIVATE FIXTURE/)
  for(const [i,id] of paid.ids.entries()){
   const att=email.attachments[i]
   assert.equal('data:image/png;base64,'+att.content,paid.qrs[i])
   assert.ok(email.html.includes('cid:'+att.content_id))
   const code=roster.find(x=>x.id===id).code
   if(i>0){
    const pending=await get('checkin',{pin,id:code})
    assert.equal(pending.result,'waiver')
    assert.equal(pending.url,paid.seats[i].url)
    assert.ok(email.html.includes(pending.url))
    const token=pending.url.split('#')[1]
    const {agreement}=await get('attendee',{action:'open',token})
    const signed=await get('attendee',{action:'sign',device:crypto.randomUUID(),token,id,agreement,name:'Another Guest',consent:true})
    assert.equal(signed.qr,paid.qrs[i])
   }
   assert.equal((await get('admin/checkin',{id:code,version:0,confirm:'present',overrideDay:'2027-01-01'})).result,'ok')
  }
 }
 advance(Date.parse('2027-01-23T01:00Z')-Date.parse('2027-01-01T15:00Z'))
 assert.equal((await get('event')).window,'ended')
 assert.equal((await request('checkout',input)).status,410)
})
test('live mode needs explicit sales activation and keeps vendor endpoints closed',async()=>{
 const site='https://pilatessocialhtx.com'
 const {env}=setup()
 const cfg={DB:env.DB,PSHTX_CONTEXT:'live',PSHTX_ORIGIN:site,SQUARE_ENV:'production',OWNER_PASSWORD:env.SANDBOX_OWNER_PASSWORD,CHECKIN_PIN:env.SANDBOX_CHECKIN_PIN,SQUARE_ACCESS_TOKEN:'fixture',SQUARE_LOCATION_ID:'fixture',SQUARE_WEBHOOK_URL:site+'/api/webhook',SQUARE_WEBHOOK_SIGNATURE_KEY:'fixture',RESEND_API_KEY:'fixture',EMAIL_FROM:'test@pilatessocialhtx.com',EMAIL_REPLY_TO:'test@example.com'}
 const call=(p,data)=>handle(new Request(site+'/api/'+p,{method:data?'POST':'GET',headers:{'Content-Type':'application/json'},body:data?JSON.stringify(data):undefined}),{},cfg,null,()=>{throw Error('Unexpected provider request')})
 assert.equal(configuration(cfg,site).enable,false)
 assert.equal(configuration(cfg,site).ready,true)
 assert.equal((await (await call('event')).json()).mode,'closed')
 cfg.PSHTX_LIVE_SALES='enabled'
 assert.equal(configuration(cfg,site).enable,true)
 for(const key of ['EMAIL_REPLY_TO','EMAIL_FROM','SQUARE_WEBHOOK_SIGNATURE_KEY','SQUARE_ACCESS_TOKEN','RESEND_API_KEY','CHECKIN_PIN'])assert.equal(configuration({...cfg,[key]:''},site).ready,false)
 for(const path of ['vendor-booking','vendors','vendor-apply','admin/vendor-link'])assert.equal((await call(path,{})).status,410)
 assert.equal((await call('checkout',{type:'vendor'})).status,410)
 assert.deepEqual(await (await call('sold')).json(),{soldOut:null})
 assert.equal((await (await call('event')).json()).mode,'closed')
})

test('Square invalid email frees the last seat immediately and allows a corrected order',async()=>{
 const {get,open,order,request,controls,links}=setup()
 await open()
 const input=await order()
 controls.rejectLink=()=>Response.json({errors:[{code:'INVALID_EMAIL_ADDRESS',detail:'private diagnostic'}]},{status:400})
 const res=await request('checkout',input)
 assert.equal(res.status,422)
 assert.match((await res.json()).error,/Check the address/)
 assert.equal(links.size,0)
 assert.equal((await get('ticket-event')).sessions[0].maxOrder,1)
 delete controls.rejectLink
 assert.equal((await request('checkout',input)).status,409)
 assert.equal((await request('checkout',{...input,key:crypto.randomUUID(),email:'corrected@example.org'})).status,200)
 assert.equal((await get('ticket-event')).sessions[0].maxOrder,0)
})

test('Uncertain Square error preserves the hold and the original retry key',async()=>{
 const {get,open,order,request,controls,links}=setup()
 await open()
 const input=await order()
 controls.rejectLink=()=>Response.json({errors:[{code:'INVALID_EMAIL_ADDRESS'}]},{status:503})
 assert.equal((await request('checkout',input)).status,502)
 assert.equal((await get('ticket-event')).sessions[0].maxOrder,0)
 delete controls.rejectLink
 assert.equal((await request('checkout',{...input,key:crypto.randomUUID()})).status,409)
 assert.equal((await request('checkout',input)).status,200)
 assert.equal(links.size,1)
})

async function embeddedFixture(event={}){
 const f=setup()
 Object.assign(f.event,event)
 f.env.SANDBOX_SQUARE_EMBEDDED='enabled'
 f.env.SANDBOX_SQUARE_TICKET_PICKUP='enabled'
 f.env.SANDBOX_SQUARE_APPLICATION_ID='sandbox-fixture'
 await f.open()
 const sent=[]
 f.controls.squareCard=data=>{
  sent.push(data)
  const {location_id,amount_money,order_id}=data
  f.controls.payment={location_id,amount_money,order_id,id:'payment-1',status:'COMPLETED',source_type:'CARD'}
  return Response.json({payment:f.controls.payment})
 }
 const submit=(receipt,origin=f.env.SANDBOX_URL,source='cnon:fixture')=>f.request('pay',{source,receipt},{Authorization:'Basic '+Buffer.from('owner:'+f.env.SANDBOX_OWNER_PASSWORD).toString('base64'),origin})
 return {...f,sent,submit}
}
test('The selected Houston class and buyer determine one pickup even for a group or gift',async()=>{
 const f=await embeddedFixture()
 const input={...await f.order(2,3),embedded:true,attending:false,phone:'+1 (713) 555-0100',pickup_at:'2001-01-01T00:00:00Z',recipient:{display_name:'Ignored'}}
 const first=await f.get('checkout',input)
 assert.deepEqual(f.controls.created.fulfillments,[{type:'PICKUP',state:'PROPOSED',pickup_details:{
  schedule_type:'SCHEDULED',pickup_at:'2027-02-20T17:45:00.000Z',
  recipient:{display_name:'Test Buyer',email_address:'test@example.com',phone_number:'+17135550100'}
 }}])
 assert.equal(f.controls.created.line_items[0].quantity,'3')
 assert.deepEqual(await f.get('checkout',input),first)
 assert.equal(f.controls.orderCalls,1)
 assert.equal(f.mail.length,0)
 assert.equal((await f.submit(first.receipt)).status,200)
 assert.equal(f.sent.length,1)
 assert.equal(f.sent[0].amount_money.amount,12450)
 assert.equal(f.sent[0].buyer_email_address,undefined)
 assert.equal(f.mail.length,1)
 assert.doesNotMatch(f.mail[0].subject,/pickup/i)
})
test('Pickup time follows Houston daylight saving and rolls over to the next UTC day',async()=>{
 for(const [date,expected] of [['2027-06-01','2027-06-02T00:00:00.000Z'],['2027-12-01','2027-12-02T01:00:00.000Z']]){
  const f=await embeddedFixture({date,sessions:[{at:'19:00',duration:45,capacity:1}]})
  await f.get('checkout',{...await f.order(),embedded:true,phone:'713-555-0100'})
  assert.equal(f.controls.created.fulfillments[0].pickup_details.pickup_at,expected)
 }
})
test('Nonexistent or ambiguous local starts cannot reserve a seat or reach Square',async()=>{
 for(const [date,at] of [['2027-03-14','02:30'],['2027-11-07','01:30']]){
  const f=await embeddedFixture({date,sessions:[{at,duration:45,capacity:1}]})
  assert.equal((await f.request('checkout',{...await f.order(),embedded:true})).status,409)
  assert.equal(f.controls.orderCalls,undefined)
  assert.equal((await f.get('ticket-event')).sessions[0].maxOrder,1)
 }
})
test('Invalid pickup contacts release capacity, but uncertain Square errors retain the hold',async()=>{
 const f=await embeddedFixture()
 const input={...await f.order(),embedded:true}
 assert.equal((await f.request('checkout',{...input,phone:'-------'})).status,422)
 assert.equal(f.controls.orderCalls,undefined)
 for(const code of ['INVALID_EMAIL_ADDRESS','INVALID_PHONE_NUMBER']){
  f.controls.rejectOrder=()=>Response.json({errors:[{code}]},{status:400})
  assert.equal((await f.request('checkout',{...input,key:crypto.randomUUID()})).status,422)
  assert.equal((await f.get('ticket-event')).sessions[0].maxOrder,1)
 }
 f.controls.rejectOrder=()=>Response.json({errors:[{code:'INVALID_PHONE_NUMBER'}]},{status:503})
 assert.equal((await f.request('checkout',input)).status,502)
 assert.equal((await f.get('ticket-event')).sessions[0].maxOrder,0)
 assert.equal(f.sent.length,0)
})
test('Hosted links keep their existing checkout without a pickup',async()=>{
 const f=setup()
 await f.open()
 const {payload}=await f.book(1,1)
 assert.equal(payload.order.fulfillments,undefined)
})
test('A group checkout links one buyer and submits their phone with the payment',async()=>{
 const f=await embeddedFixture()
 const guest={firstName:'Ana Isabel',lastName:'De Leon',name:'Ana Isabel De Leon',email:'test@example.com',phone:'(713) 555-0100'}
 const input={...buildOrder(await f.get('ticket-event'),2,3,true,crypto.randomUUID(),guest),
  embedded:true,customer_id:'tampered',squareCustomerId:'tampered',buyer_phone_number:'+18005550100'}
 const {receipt}=await f.get('checkout',input)
 assert.equal(f.controls.created.customer_id,'new-profile')
 assert.deepEqual(f.controls.searches,[{email_address:{exact:guest.email}},{phone_number:{exact:'+17135550100'}}])
 assert.equal(f.controls.creates.length,1)
 const {idempotency_key,...fields}=f.controls.creates[0]
 assert.match(idempotency_key,/^ps-[0-9a-f]{38}$/)
 assert.deepEqual(fields,{given_name:'Ana Isabel',family_name:'De Leon',email_address:guest.email,phone_number:'+17135550100'})
 assert.equal((await f.get('checkout',input)).receipt,receipt)
 assert.equal((await f.submit(receipt)).status,200)
 await f.webhook(f.controls.payment)
 assert.equal(f.sent[0].customer_id,'new-profile')
 assert.equal(f.sent[0].buyer_phone_number,'+17135550100')
 assert.equal(f.sent[0].buyer_email_address,undefined)
 assert.equal(f.controls.creates.length,1)
 assert.equal(f.sent.length,1)
 assert.equal(f.mail.length,1)
})
const known={id:'known',given_name:'TEST',family_name:'Buyer',email_address:'Test@example.com',phone_number:'(713) 555-0100'}
test('A matching profile is reused across an uncertain order response',async()=>{
 const f=await embeddedFixture()
 f.controls.lookup=()=>({customers:[known]})
 f.controls.rejectOrder=()=>Response.json({},{status:503})
 const input={...await f.order(),embedded:true}
 assert.equal((await f.request('checkout',input)).status,502)
 delete f.controls.rejectOrder
 f.controls.directoryDown=true
 const {receipt}=await f.get('checkout',input)
 assert.equal(f.controls.searches.length,2)
 assert.equal(f.controls.creates,undefined)
 assert.equal(f.controls.created.customer_id,'known')
 assert.equal((await f.submit(receipt)).status,200)
 assert.equal(f.sent[0].customer_id,'known')
})
test('Conflicts or a directory outage never overwrite profiles or remove order and payment contact',async()=>{
 for(const lookup of [
  ()=>({customers:[{...known,given_name:'Different'}]}),
  ()=>({customers:[{...known,phone_number:'7135550101'}]}),
  ()=>({customers:[{...known,email_address:'other@example.com'}]}),
  q=>({customers:[{...known,id:q.email_address?'one':'two'}]}),
  ()=>({customers:[known],cursor:'more'}),null]){
  const f=await embeddedFixture()
  f.controls.lookup=lookup
  f.controls.directoryDown=!lookup
  const {receipt}=await f.get('checkout',{...await f.order(),embedded:true})
  assert.equal(f.controls.creates,undefined)
  assert.equal(f.controls.created.customer_id,undefined)
  assert.equal(f.controls.created.fulfillments[0].pickup_details.recipient.phone_number,'+17135550100')
  assert.equal((await f.submit(receipt)).status,200)
  assert.equal(f.sent[0].customer_id,undefined)
  assert.equal(f.sent[0].buyer_phone_number,'+17135550100')
  assert.equal(f.sent.length,1)
 }
})
test('Reject incomplete numbers before reserving seats and preserve country codes',async()=>{
 const f=await embeddedFixture()
 const input={...await f.order(),embedded:true}
 for(const phone of ['555-0100','+1713555010','+0000000000','1+7135550100'])
  assert.equal((await f.request('checkout',{...input,phone})).status,422)
 assert.equal(f.controls.searches,undefined)
 const {receipt}=await f.get('checkout',{...input,phone:'+44 20 7946 0123'})
 assert.equal(f.controls.created.fulfillments[0].pickup_details.recipient.phone_number,'+442079460123')
 assert.equal((await f.submit(receipt)).status,200)
 assert.equal(f.sent[0].buyer_phone_number,'+442079460123')
})
test('Embedded checkout verifies origin, price and receipt and charges exactly once',async()=>{
 const f=await embeddedFixture()
 const e=await f.get('ticket-event')
 assert.deepEqual(e.square,{appId:'sandbox-fixture',locationId:'venue'})
 const input={...await f.order(2,2),embedded:true}
 assert.equal((await f.request('checkout',{...input,total:1})).status,409)
 assert.equal((await f.request('checkout',{...input,consent:false})).status,400)
 const {receipt}=await f.get('checkout',input)
 assert.equal(f.links.size,0)
 assert.equal((await f.submit(receipt,'https://external.invalid')).status,403)
 assert.equal((await f.submit(receipt.split('.')[0]+'.'+'b'.repeat(40))).status,403)
 assert.equal((await f.submit(receipt,undefined,'EXTERNAL')).status,400)
 assert.equal(f.sent.length,0)
 await Promise.all([f.submit(receipt),f.submit(receipt)])
 assert.equal(f.sent.length,1)
 assert.equal(f.sent[0].amount_money.amount,8300)
 assert.equal(f.sent[0].source_id,'cnon:fixture')
 assert.equal(f.sent[0].idempotency_key,receipt.split('.')[0])
 assert.equal((await f.get('status?ref='+receipt)).ids.length,2)
 await f.webhook(f.controls.payment)
 assert.equal(f.mail.length,1)
 assert.equal((await f.submit(receipt)).status,200)
 assert.equal(f.sent.length,1)
})
test('Embedded checkout releases the hold after a definite decline and refuses expired attempts',async()=>{
 const f=await embeddedFixture()
 const input={...await f.order(),embedded:true}
 const {receipt}=await f.get('checkout',input)
 f.controls.squareCard=()=>Response.json({errors:[{code:'CARD_DECLINED'}]},{status:400})
 assert.equal((await f.submit(receipt)).status,402)
 assert.equal((await f.get('ticket-event')).sessions[0].maxOrder,1)
 const again=await f.get('checkout',{...input,key:crypto.randomUUID()})
 f.advance(1800001)
 assert.equal((await f.submit(again.receipt)).status,409)
 assert.equal(f.mail.length,0)
})
test('Embedded payment cannot bypass closed sales or retry an ambiguous charge',async()=>{
 const f=await embeddedFixture()
 const {receipt}=await f.get('checkout',{...await f.order(),embedded:true})
 f.env.MAINTENANCE='1'
 assert.equal((await f.submit(receipt)).status,410)
 delete f.env.MAINTENANCE
 let calls=0
 f.controls.squareCard=()=>{calls++;throw Error('Lost response')}
 assert.equal((await f.submit(receipt)).status,503)
 await f.submit(receipt)
 assert.equal(calls,1)
 assert.equal((await f.get('status?ref='+receipt)).status,'pending')
 assert.equal(f.mail.length,0)
})

test('Studio PIN needs a trusted device, revokes sessions and expires',async()=>{
 const {request,env,advance}=setup()
 const site=env.SANDBOX_URL, password=env.SANDBOX_OWNER_PASSWORD
 const screen=()=>handle(new Request(site+'/admin'),{},env)
 const page=await screen()
 assert.equal(page.status,401)
 assert.equal(page.headers.has('www-authenticate'),false)
 const html=await page.text()
 assert.match(html,/Choose your PIN/)
 assert.doesNotMatch(html,/type="checkbox"/)
 const send=(data,cookie='')=>request('admin/session',data,{cookie,origin:site,'X-Studio':'1'})
 const pin={action:'pin',pin:'0000'}
 assert.equal((await send(pin)).status,401)
 assert.equal((await send({...pin,action:'password',password:'wrong'})).status,401)
 const login=await send({...pin,action:'password',password})
 assert.equal(login.status,200)
 const [device,session]=login.headers.getSetCookie().map(line=>{
  assert.match(line,/Secure; HttpOnly; Path=\/; SameSite=Strict/)
  return line.split(';')[0]
 })
 const orders=cookie=>request('admin/orders',null,{cookie}).then(r=>r.status)
 assert.equal(await orders(session),200)
 assert.equal(await orders(device),401)
 assert.equal((await send({action:'lock'},session)).status,200)
 assert.equal(await orders(session),401)
 const unlock=await send(pin,device)
 assert.equal(unlock.status,200)
 const second=unlock.headers.get('set-cookie').split(';')[0]
 assert.equal(await orders(second),200)
 advance(1801000)
 assert.equal(await orders(second),401)
 for(let i=0;i<5;i++)assert.equal((await send({...pin,pin:'9876'},device)).status,401)
 assert.equal((await send(pin,device)).status,401)
 const again=await send({...pin,action:'password',password})
 const token=again.headers.getSetCookie()[0].split(';')[0]
 await send({action:'forget'},token)
 assert.equal((await send(pin,token)).status,401)
})

test('Studio enrollment verifies a single-use code bound to the PIN and browser',async()=>{
 const {request,env,mail,advance}=setup()
 const send=(action,cookie='',code='',pin='0123')=>request('admin/session',{action,pin,code,to:'other@example.com'},{cookie,origin:env.SANDBOX_URL,'X-Studio':'1'})
 const start=async()=>{
  const res=await send('email')
  assert.equal(res.status,200)
  assert.deepEqual(mail.at(-1).to,[env.SANDBOX_INBOX])
  return [res.headers.get('set-cookie').split(';')[0],mail.at(-1).text.match(/[0-9]{6}/)[0]]
 }
 const [cookie,code]=await start()
 assert.equal((await send('email')).status,429)
 assert.equal((await send('verify','',code)).status,401)
 assert.equal((await send('verify',cookie,code,'1222')).status,401)
 const login=await send('verify',cookie,code)
 assert.equal(login.status,200)
 const device=login.headers.getSetCookie().find(x=>x.startsWith('__Host-studioDevice=')).split(';')[0]
 assert.equal((await send('pin',device)).status,200)
 assert.equal((await send('verify',cookie,code)).status,401)
 advance(61000)
 const [next,otp]=await start()
 advance(301000)
 assert.equal((await send('verify',next,otp)).status,401)
})

test('Wallet settings are opt-in and scoped to this Square environment',async()=>{
 const f=await embeddedFixture()
 f.env.SQUARE_APPLE_PAY='enabled'
 assert.equal((await f.get('ticket-event')).square.applePay,undefined)
 f.env.SANDBOX_SQUARE_GOOGLE_PAY='enabled'
 f.env.SANDBOX_SQUARE_APPLE_PAY='enabled'
 const e=await f.get('ticket-event')
 assert.deepEqual(e.square,{appId:'sandbox-fixture',locationId:'venue',googlePay:true,applePay:true})
})

test('three tickets bind one buyer and two guest waivers privately and independently',async()=>{
 const {get,open,book,request,webhook,mail,env,event,controls,advance}=setup()
 await open()
 const {payment,status,ref}=await book(2,3)
 await webhook(payment)
 const paid=await status(),pin=env.SANDBOX_CHECKIN_PIN
 const seats=paid.seats
 assert.deepEqual(seats.map(x=>x.signed),[true,false,false])
 assert.equal(new Set(seats.map(x=>x.url)).size,3)
 const roster=async()=>(await get('checkin',{pin})).guests
 const rows=await roster()
 advance(17*86400000)
 const scan=async(n,extra)=>get('checkin',{pin,id:rows[n].code,version:(await roster())[n]?.version??0,confirm:extra?.undo?'undo':'present',...extra})
 const guest=data=>get('attendee',data)
 const token=seats[1].url.split('#')[1],token3=seats[2].url.split('#')[1]
 assert.ok(mail[0].html.includes(seats[1].url)&&mail[0].html.includes(seats[2].url))
 assert.equal((await scan(1,{verified:true})).result,'waiver')
 assert.equal((await scan(0)).result,'ok')
 assert.deepEqual((await roster()).map(g=>g.in),[true,false,false])
 const page=await guest({token,action:'open'})
 assert.equal(page.waiver,event.waiver)
 assert.equal(page.id,paid.ids[1])
 assert.equal(page.signed,false)
 assert.doesNotMatch(JSON.stringify(page),/PRIVATE PLACE|Test Buyer|@|PS2\.|qr|555-0100/)
 const input={action:'sign',token,device:crypto.randomUUID(),agreement:page.agreement,id:page.id,name:'Amelia Guest',consent:true}
 for(const invalid of [{id:paid.ids[2]},{agreement:'old'},{name:' '},{name:'Bad\nname'},{name:'9'},{consent:false},{consent:'yes'},{device:''},{token:token.replace('.1.','.2.')}]){
  assert.ok(!(await request('attendee',{...input,...invalid})).ok)
 }
 assert.equal((await request('attendee',input,{origin:'https://unrelated.invalid',Authorization:'Basic '+Buffer.from('owner:'+env.SANDBOX_OWNER_PASSWORD).toString('base64')})).status,403)
 assert.equal((await scan(1)).result,'waiver')
 // Future edits must not change the agreement the purchaser booked under.
 await get('admin/event',{revision:1,event:{...event,waiver:'New terms',waiverVersion:'v2'}})
 const signed=await guest(input)
 assert.equal(signed.qr,paid.qrs[1])
 assert.equal(signed.address,event.address)
 assert.equal(signed.canDownload,true)
 assert.deepEqual(await guest(input),signed)
 const guestCopy=await guest({...input,action:'copy'})
 assert.equal(guestCopy.id,paid.ids[1])
 assert.equal(Buffer.from(guestCopy.pdf,'base64').subarray(0,5).toString(),'%PDF-')
 const holder=await guest({token,action:'open'})
 assert.equal(holder.canDownload,false)
 assert.doesNotMatch(JSON.stringify(holder),/Amelia|Test Buyer|555-0100|device|proofHash/)
 assert.equal((await request('attendee',{...input,action:'copy',device:crypto.randomUUID()})).status,403)
 assert.equal((await request('attendee',{...input,name:'Other Guest'})).status,409)
 assert.equal((await scan(1,{waiverOnly:true})).result,'signed')
 assert.equal((await roster())[1].in,false)
 assert.equal((await scan(1)).name,'Amelia Guest')
 assert.equal((await scan(1)).result,'already')
 assert.equal((await scan(1,{undo:true})).result,'undone')
 assert.equal((await scan(1)).result,'ok')
 const last=await guest({token:token3,action:'open'})
 assert.equal(last.waiver,event.waiver)
 assert.equal((await scan(2)).result,'waiver')
 const race=await Promise.all(['Lee Guest','Jess Guest'].map(name=>request('attendee',{...input,id:last.id,token:token3,name,device:crypto.randomUUID()})))
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409])
 const winner=race[0].ok?'Lee Guest':'Jess Guest'
 assert.deepEqual((await roster()).map(g=>g.name),['Test Buyer','Amelia Guest',winner])
 assert.deepEqual((await status()).seats.map(g=>g.signed),[true,true,true])
 assert.equal((await scan(2)).result,'ok')
 await webhook(payment)
 assert.equal(mail.length,1)
 const waivers=(await get('admin/orders')).orders[0].waivers
 assert.deepEqual(waivers.map(s=>s.id),paid.ids)
 assert.deepEqual(waivers.map(s=>s.name),['Test Buyer','Amelia Guest',winner])
 assert.ok(waivers.every(s=>s.signedAt))
 assert.equal((await get('admin/waiver',{ref,id:page.id})).id,page.id)
 assert.equal((await request('admin/waiver',{ref,id:page.id},{})).status,401)
 const ledger=await hostedStore(env.DB,configuration(env,env.SANDBOX_URL).store).get('meta:calendar')
 for(const id of paid.ids)assert.equal(ledger.waiverTexts[ledger.claims[ref].signatures[id].agreement].waiver,event.waiver)
 controls.payment={...payment,refunded_money:payment.amount_money}
 await webhook(controls.payment,true)
 assert.equal((await scan(0)).result,'refunded')
 for(const action of ['open','copy','sign'])assert.equal((await request('attendee',{...input,action})).status,404)
 assert.equal((await get('admin/waiver',{ref,id:page.id})).id,page.id)
})

test('gifts and past checkout clients never sign for the attendee',async()=>{
 for(const attending of [false,undefined]){
  const {get,open,book,webhook,mail,env,advance,request}=setup()
  await open()
  const {payment,status,ref}=await book(2,2,{attending})
  await webhook(payment)
  const paid=await status(),pin=env.SANDBOX_CHECKIN_PIN
  assert.deepEqual(paid.seats.map(w=>w.signed),[false,false])
  const {guests}=await get('checkin',{pin})
  for(const [i,g] of guests.entries()){
   const blocked=await get('checkin',{pin,id:g.code})
   assert.equal(blocked.result,'waiver')
   assert.equal(blocked.url,paid.seats[i].url)
   assert.equal((await get('admin/waiver',{ref,id:g.id})).url,blocked.url)
   assert.ok(mail[0].html.includes(blocked.url))
  }
  const token=paid.seats[0].url.split('#')[1]
  const {id,agreement}=await get('attendee',{token,action:'open'})
  advance(30*86400000)
  assert.equal((await request('attendee',{action:'sign',token,id,agreement,name:'Late Guest',device:crypto.randomUUID(),consent:true})).status,409)
 }
})

test('Two verified phones share dashboard permissions and one admission ledger, with independent locks',async()=>{
 const {get,request,env,mail,advance,open,book,webhook}=setup()
 const origin=env.SANDBOX_URL
 const headers=cookie=>({cookie,origin,'X-Studio':'1'})
 const call=(path,d,cookie)=>request(path,d,headers(cookie))
 const send=(data,cookie='')=>call('admin/session',data,cookie)
 const token=(res,name)=>res.headers.getSetCookie().find(v=>v.startsWith('__Host-'+name+'=')).split(';')[0]
 const enroll=async pin=>{
  const challenge=await send({action:'email',pin})
  assert.equal(challenge.status,200)
  assert.deepEqual(mail.at(-1).to,[env.SANDBOX_INBOX])
  const login=await send({action:'verify',pin,code:mail.at(-1).text.match(/[0-9]{6}/)[0]},token(challenge,'studioVerify'))
  assert.equal(login.status,200)
  return {session:token(login,'studio'),device:token(login,'studioDevice')}
 }
 const first=await enroll('1463')
 advance(61000)
 const second=await enroll('2584')
 assert.notEqual(first.session,second.session)
 assert.notEqual(first.device,second.device)
 await open()
 const booking=await book(2,3)
 assert.equal((await webhook(booking.payment)).status,200)
 for(const seat of (await booking.status()).seats.slice(1)){
  const token=seat.url.split('#')[1]
  const {agreement}=await get('attendee',{action:'open',token})
  await get('attendee',{action:'sign',token,agreement,id:seat.id,device:crypto.randomUUID(),name:'Guest '+seat.id,consent:true})
 }
 const door=(phone,d={})=>call('admin/checkin',d,phone.session)
 const visit=(path,cookie)=>handle(new Request(origin+path,{headers:{cookie}}),{},env,undefined,undefined,()=>Date.parse('2027-02-03T16:01:01Z'))
 for(const phone of [first,second]){
  assert.equal((await call('admin',null,phone.session)).status,200)
  assert.equal((await call('admin/orders',null,phone.session)).status,200)
  const page=await visit('/admin',phone.session)
  assert.equal(page.status,200)
  assert.match(await page.text(),/href="\/checkin#studio"/)
  const entry=await visit('/admin?next=checkin',phone.session)
  assert.equal(entry.headers.get('location'),'/checkin#studio')
 }
 const list=async phone=>{
  const response=await door(phone)
  assert.equal(response.status,200)
  return (await response.json()).guests
 }
 const a=await list(first),b=await list(second)
 assert.deepEqual(a,b)
 assert.equal(a.length,3)
 const scan=async(phone,i)=>(await (await door(phone,{id:a[i].code,confirm:'present',version:0,overrideDay:'2027-02-03'})).json()).result
 assert.deepEqual((await Promise.all([scan(first,0),scan(second,0)])).sort(),['already','ok'])
 assert.deepEqual(await Promise.all([scan(first,1),scan(second,2)]),['ok','ok'])
 assert.equal((await list(second)).filter(g=>g.in).length,3)
 assert.equal((await send({action:'lock'},first.session)).status,200)
 assert.equal((await door(first)).status,401)
 assert.equal((await door(second)).status,200)
 assert.equal((await send({action:'pin',pin:'2584'},first.device)).status,401)
 const again=await send({action:'pin',pin:'1463'},first.device)
 assert.equal(again.status,200)
 assert.equal((await door({session:token(again,'studio')})).status,200)
 advance(1801000)
 assert.equal((await door(second)).status,401)
})

test('The dashboard scanner requires an active session, Studio header and same origin in production',async()=>{
 const {env}=setup()
 const origin='https://pilatessocialhtx.com'
 const live={DB:env.DB,PSHTX_CONTEXT:'live',PSHTX_ORIGIN:origin,OWNER_PASSWORD:env.SANDBOX_OWNER_PASSWORD,CHECKIN_PIN:env.SANDBOX_CHECKIN_PIN}
 const post=(path,data,h)=>handle(new Request(origin+'/api/'+path,{method:'POST',headers:{'content-type':'application/json',...h},body:JSON.stringify(data)}),{},live)
 const headers={'X-Studio':'1',origin}
 const login=await post('admin/session',{action:'password',password:live.OWNER_PASSWORD,pin:'7843'},headers)
 const [device,cookie]=login.headers.getSetCookie().map(s=>s.split(';')[0])
 const door=h=>post('admin/checkin',{},h)
 assert.equal((await door(headers)).status,401)
 assert.equal((await door({...headers,cookie:device})).status,401)
 assert.equal((await door({...headers,cookie,origin:'https://other.invalid'})).status,403)
 assert.equal((await door({cookie,origin})).status,403)
 assert.equal((await door({...headers,cookie})).status,200)
 assert.equal((await post('checkin',{studio:true},{...headers,cookie})).status,403)
 assert.equal((await post('checkin',{pin:live.CHECKIN_PIN},{})).status,200)
 assert.equal((await post('admin/checkin',{pin:live.CHECKIN_PIN},headers)).status,401)
})

test('Read-only verification, resend destination, delivery status and refunds stay consistent',async()=>{
 const {open,book,get,request,webhook,controls,mail,env}=setup()
 await open()
 const {payment,ref}=await book(2,2)
 controls.fail=true
 assert.equal((await webhook(payment)).status,502)
 assert.equal((await get('admin/orders')).orders[0].mail,undefined)
 controls.fail=false
 const d={ref,to:'unrelated@example.com'}
 assert.equal((await request('admin/tickets-email',d,{})).status,401)
 assert.equal((await get('admin/tickets-email',d)).delivery,'sandbox inbox')
 assert.deepEqual(mail.at(-1).to,[env.SANDBOX_INBOX])
 const order=(await get('admin/orders')).orders[0]
 assert.ok(order.mail.acceptedAt)
 assert.equal(order.mail.attachment,'Pilates-Social-Waiver.pdf')
 await webhook(payment)
 assert.equal(mail.length,1)
 const roster=async()=>(await get('admin/checkin',{})).guests
 const rows=await roster(),scan=(i,extra={})=>get('admin/checkin',{id:rows[i].code,inspect:true,...extra})
 assert.equal((await scan(0)).result,'ready')
 assert.equal((await scan(1)).result,'waiver')
 assert.ok((await roster()).every(g=>!g.in))
 assert.equal((await scan(0,{inspect:false,confirm:'present',version:0,overrideDay:'2027-02-03'})).result,'ok')
 assert.equal((await scan(0,{undo:true})).result,'already')
 assert.equal((await roster())[0].in,true)
 assert.equal((await get('admin/checkin',{id:'PS-DEMO.READY'})).result,'notfound')
 controls.payment={...payment,refunded_money:{amount:4150,currency:'USD'}}
 await webhook(controls.payment,true)
 assert.equal((await scan(0)).result,'review')
 controls.payment.refunded_money=payment.amount_money
 await webhook(controls.payment,true)
 assert.equal((await scan(1)).result,'refunded')
 assert.equal((await request('admin/tickets-email',d)).status,409)
 assert.equal(mail.length,1)
})

test('Gift confirmation separates the purchase record from signatures and preserves Unicode fallback',async()=>{
 const {open,book,webhook,mail}=setup()
 await open()
 const gift=await book(2,2,{attending:false})
 await webhook(gift.payment)
 const order=mail[0]
 assert.equal(order.attachments.at(-1).filename,'Pilates-Social-Purchase.pdf')
 assert.doesNotMatch(order.html,/Waiver Signed|Signed by/)
 assert.equal(order.html.match(/Sign Waiver &amp; View Ticket/g).length,2)
 const other=await book(1,1,{name:'梅 <Guest>',signatureName:'梅 <Guest>'})
 await webhook(other.payment)
 const receipt=mail.at(-1)
 assert.match(receipt.html,/梅 &lt;Guest&gt;/)
 assert.doesNotMatch(receipt.html,/<Guest>/)
 assert.equal(receipt.attachments.at(-1).filename,'Pilates-Social-Waiver.txt')
 assert.match(Buffer.from(receipt.attachments.at(-1).content,'base64').toString(),/梅 <Guest>/)
})

test('Saved January events, resends, attendee links and waiver PDFs honor the new event name',async()=>{
 const {get,env,advance,book,webhook,mail}=setup()
 const {PDFDocument}=await import('pdf-lib')
 advance(Date.parse('2027-01-01T15:00Z')-Date.parse('2027-02-03T16:00Z'))
 const event=(await get('admin')).events[0]
 event.sessions[0].capacity=4
 Object.assign(event,{address:'Private fixture',opens:'2026-12-16T00:00',closes:'2027-01-22T19:00',accepted:true})
 await get('admin/event',{revision:0,event})
 const store=hostedStore(env.DB,configuration(env,env.SANDBOX_URL).store)
 async function legacyRecord(update){
  const {data,etag}=await store.getWithMetadata('meta:calendar')
  update(data)
  assert.ok((await store.setJSON('meta:calendar',data,{onlyIfMatch:etag})).modified)
 }
 await legacyRecord(c=>c.events[0].title='Candlelight with a View')
 assert.equal((await get('admin')).events[0].title,'Pilates & R&B')
 const listing=await get('ticket-event')
 assert.equal(listing.title,'Pilates & R&B')
 assert.equal(listing.candlelight,true)
 const {ref,payment,status,payload}=await book(1,2)
 assert.match(payload.order.line_items[0].name,/^Pilates & R&B · /)
 await webhook(payment)
 const {ids,seats}=await status()
 for(const old of ['Candlelight with a View','Midnight Pilates']){
  await legacyRecord(c=>c.claims[ref].title=old)
  const token=seats[1].url.split('#')[1]
  assert.equal((await get('attendee',{action:'open',token})).title,'Pilates & R&B')
  assert.equal((await status()).title,'Pilates & R&B')
  assert.deepEqual((await status()).ids,ids)
  assert.equal((await get('admin/orders')).orders[0].title,'Pilates & R&B')
  const {pdf}=await get('admin/waiver',{ref,id:ids[0]})
  await get('admin/tickets-email',{ref})
  const sent=mail.at(-1)
  assert.equal(sent.subject,'[Sandbox] Pilates & R&B · Your Tickets & Waivers')
  assert.doesNotMatch(sent.html+sent.text,/Candlelight|Midnight/i)
  for(const bytes of [pdf,sent.attachments.at(-1).content])
   assert.match((await PDFDocument.load(bytes)).getSubject(),/^Pilates & R&B \//)
 }
})

test('Only an exact Square payment/customer match confirms the link in Studio',async()=>{
 const {open,book,get,webhook,env}=setup()
 await open()
 const store=hostedStore(env.DB,configuration(env,env.SANDBOX_URL).store)
 for(const [sent,returned,expected] of [['safe','safe','linked'],['safe','other','check'],[null,'instant','check'],['safe',null,'check']]){
  const {payment,ref}=await book(2,1)
  const entry=await store.getWithMetadata('reg:'+ref)
  await store.setJSON('reg:'+ref,{...entry.data,squareCustomerId:sent},{onlyIfMatch:entry.etag})
  await webhook({...payment,customer_id:returned})
  const order=(await get('admin/orders')).orders.find(o=>o.ref===ref)
  assert.equal(order.status,'paid')
  assert.equal(order.directory,expected)
  assert.doesNotMatch(JSON.stringify(order),/squareCustomerId|customer_id|instant/)
 }
})
test('Studio retrieves one paid buyer without exposing contact in the door list, receipts or batch summaries',async()=>{
 const {open,book,get,request,webhook,controls,mail,env}=setup()
 await open()
 const phone='(713) 555-0166'
 const {payment,ref,status}=await book(2,2,{phone,attending:false})
 const path='admin/buyer-contact',payload={ref}
 assert.equal((await request(path,payload)).status,404)
 assert.equal((await webhook(payment)).status,200)
 const owner='Basic '+Buffer.from('owner:'+env.SANDBOX_OWNER_PASSWORD).toString('base64')
 const headers={Authorization:owner,origin:env.SANDBOX_URL,'X-Studio':'1'}
 assert.equal((await request(path,payload,{})).status,401)
 assert.equal((await request(path,{...payload,pin:env.SANDBOX_CHECKIN_PIN},{origin:env.SANDBOX_URL,'X-Studio':'1'})).status,401)
 assert.equal((await request(path,payload,{...headers,origin:'https://other.invalid'})).status,403)
 assert.equal((await request(path,payload,{...headers,'X-Studio':'0'})).status,403)
 assert.equal((await request(path,{ref:'S'+ref.slice(1)})).status,400)
 assert.equal((await request(path,{ref:[ref]})).status,400)
 const response=await request(path,payload)
 assert.equal(response.status,200)
 assert.match(response.headers.get('cache-control'),/no-store/)
 assert.deepEqual(await response.json(),{name:'Test Buyer',phone,email:'test@example.com'})
 assert.equal((await get('admin/orders')).orders[0].name,'Test Buyer')
 assert.equal((await get('admin/orders')).orders[0].directory,undefined)
 assert.doesNotMatch(JSON.stringify(await get('admin/orders')),/test@example/)
 assert.doesNotMatch(JSON.stringify(await get('admin/checkin',{})),/test@example/)
 for(const data of [await status(),await get('admin/orders'),await get('admin/checkin',{})])
  assert.equal(JSON.stringify(data).includes(phone),false)
 controls.payment={...payment,refunded_money:payment.amount_money}
 await webhook(controls.payment,true)
 assert.equal((await request(path,payload)).status,404)
 assert.equal(mail.length,1)
})

test('Only authenticated Studio can inspect Square access, with no customer data or secrets returned',async()=>{
 const {env}=setup()
 const origin='https://pilatessocialhtx.com'
 const live={DB:env.DB,PSHTX_CONTEXT:'live',PSHTX_ORIGIN:origin,OWNER_PASSWORD:env.SANDBOX_OWNER_PASSWORD,
  CHECKIN_PIN:env.SANDBOX_CHECKIN_PIN,SQUARE_ACCESS_TOKEN:'test-secret',SQUARE_APPLICATION_ID:'private-app'}
 let calls=0
 const transport=async()=>{
  calls++
  return Response.json({scopes:['CUSTOMERS_READ','CUSTOMERS_WRITE','PAYMENTS_READ'],client_id:'private-app',merchant_id:'private-seller'})
 }
 const post=(headers,data={})=>handle(new Request(origin+'/api/admin/customer-access',{
  method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(data)
 }),{},live,null,transport)
 const headers={origin,'X-Studio':'1',Authorization:'Basic '+Buffer.from('owner:'+live.OWNER_PASSWORD).toString('base64')}
 assert.equal((await post({origin,'X-Studio':'1'},{pin:live.CHECKIN_PIN})).status,401)
 assert.equal((await post({...headers,origin:'https://other.invalid'})).status,403)
 assert.equal((await post({...headers,'X-Studio':'0'})).status,403)
 assert.equal((await post(headers,{token:'client-supplied'})).status,400)
 assert.equal(calls,0)
 const response=await post(headers)
 assert.equal(response.status,200)
 assert.match(response.headers.get('cache-control'),/no-store/)
 assert.deepEqual(await response.json(),{access:'both'})
 assert.equal(calls,1)
})

test('Customer linking works with pickup off, including a unique phone-only record without editing consent',async()=>{
 const f=await embeddedFixture()
 delete f.env.SANDBOX_SQUARE_TICKET_PICKUP
 const person={...known,email_address:''}
 f.controls.lookup=q=>q.phone_number?{customers:[person]}:{}
 const input={...await f.order(),embedded:true,pickup:true,customer_id:'forged'}
 const {receipt}=await f.get('checkout',input)
 assert.equal(f.controls.created.fulfillments,undefined)
 assert.equal(f.controls.created.customer_id,person.id)
 assert.equal(f.controls.creates,undefined)
 f.controls.squareCard=payload=>{
  assert.equal(payload.customer_id,person.id)
  assert.equal(payload.buyer_email_address,undefined)
  return Response.json({payment:{...payload,id:'p',status:'COMPLETED',source_type:'CARD'}})
 }
 await f.submit(receipt)
 assert.equal((await f.get('admin/orders')).orders[0].directory,'linked')
 for(const lookup of [
  q=>q.phone_number?{customers:[person,{...person,id:'other'}]}:{},
  q=>q.phone_number?{customers:[{...person,family_name:'Other'}]}:{},
  q=>q.phone_number?{customers:[person]}:{customers:[known]}
 ]){
  f.controls.lookup=lookup
  await f.get('checkout',{...await f.order(2),embedded:true})
  assert.equal(f.controls.created.customer_id,undefined)
  assert.equal(f.controls.creates,undefined)
 }
})

test('35 mats, 36 concurrent buyers, one shared capacity and no oversell on a stale checkout',async()=>{
 const f=await embeddedFixture({sessions:[{at:'10:15',duration:45,capacity:35}]})
 const store=hostedStore(f.env.DB,configuration(f.env,f.env.SANDBOX_URL).store)
 let charges=0
 const service=tickets(store,{...configuration(f.env,f.env.SANDBOX_URL),inbox:null},async(url,opts)=>{
  const d=JSON.parse(opts.body)
  if(url.endsWith('/customers/search'))return Response.json({customers:[known]})
  if(url.endsWith('/orders'))return Response.json({order:{...d.order,id:'ord'+d.idempotency_key,total_money:{amount:4150,currency:'USD'}}})
  assert.ok(url.endsWith('/payments'))
  charges++
  return Response.json({payment:{...d,id:'pay'+d.reference_id,status:'COMPLETED',source_type:'CARD'}})
 },()=>Date.parse('2027-02-03T16:00:00Z'))
 const template={...await f.order(),embedded:true}
 const buy=()=>service.createCheckout({...template,key:crypto.randomUUID()})
 const pay=receipt=>service.pay({receipt,source:'cnon:fixture'})
 const room=async()=>35-(await f.get('admin')).stats.classes[0].occupied
 assert.equal(await room(),35)
 const first=await buy()
 assert.equal(await room(),34)
 await pay(first.receipt)
 assert.equal(await room(),34)
 const attempts=await Promise.allSettled(Array.from({length:35},buy))
 assert.deepEqual(attempts.filter(a=>a.status==='rejected').map(a=>a.reason.status),[409])
 assert.equal(await room(),0)
 assert.equal((await f.get('ticket-event')).sessions[0].maxOrder,0)
 await assert.rejects(buy(),{status:409})
 const receipts=attempts.filter(a=>a.status==='fulfilled').map(a=>a.value.receipt)
 await Promise.all(receipts.concat(receipts.at(-1)).map(pay))
 assert.equal(charges,35)
 const admin=await f.get('admin')
 assert.equal(admin.stats.sold,35)
 assert.equal(new Set((await service.checkin({})).guests.map(g=>g.id)).size,35)
 assert.equal((await f.request('admin/event',{revision:admin.revision,event:{...f.event,sessions:[{...f.event.sessions[0],capacity:34}]}})).status,409)
})

test('A charge in flight holds the last mat beyond expiry, then reconciles without charging twice',async()=>{
 const f=await embeddedFixture()
 const input={...await f.order(),embedded:true}
 const {receipt}=await f.get('checkout',input)
 let calls=0
 f.controls.squareCard=d=>{
  calls++
  f.controls.payment={id:'paid',...d,status:'COMPLETED',source_type:'CARD'}
  throw Error('Lost response')
 }
 assert.equal((await f.submit(receipt)).status,503)
 f.advance(1800001)
 assert.equal((await f.get('ticket-event')).sessions[0].maxOrder,0)
 assert.equal((await f.get('admin/orders')).orders[0].status,'processing')
 assert.equal((await f.request('checkout',{...input,key:crypto.randomUUID()})).status,409)
 assert.equal((await f.get('admin/sync-payments',{})).unverified,1)
 assert.equal((await f.get('sold'))[1],1)
 f.advance(60000)
 f.controls.order={id:f.controls.payment.order_id,reference_id:receipt.split('.')[0],location_id:'venue',tenders:[{payment_id:'paid'}]}
 assert.deepEqual(await f.get('admin/sync-payments',{}),{checked:1,unverified:0})
 assert.equal((await f.get('admin')).stats.sold,1)
 assert.equal((await f.get('status?ref='+receipt)).status,'paid')
 await f.submit(receipt)
 assert.equal(calls,1)
 assert.equal(f.mail.length,1)
 // A refund missed by the webhook is recovered by the next pass.
 f.controls.payment.refunded_money=f.controls.payment.amount_money
 f.advance(60000)
 assert.equal((await f.get('admin/sync-payments',{})).checked,1)
 assert.equal((await f.get('ticket-event')).sessions[0].maxOrder,1)
 assert.equal(f.mail.length,1)
})

test('Only matching terminal failure unlocks a pending card, abandoned unpaid holds age out',async()=>{
 for(const state of ['CANCELED','FAILED']){
  const f=await embeddedFixture()
  const input={...await f.order(),embedded:true}
  await f.get('checkout',input)
  f.advance(1800001)
  assert.equal((await f.get('sold'))[1],0)
  const {receipt}=await f.get('checkout',{...input,key:crypto.randomUUID()})
  let pending
  f.controls.squareCard=d=>Response.json({payment:pending={...d,status:'PENDING',id:'waiting'}})
  await f.submit(receipt)
  await f.webhook({...pending,status:state,id:'another'})
  await f.webhook({...pending,status:state,location_id:'another'})
  assert.equal((await f.get('sold'))[1],1)
  await f.webhook({...pending,status:state})
  assert.equal((await f.get('sold'))[1],0)
  assert.equal((await f.get('status?ref='+receipt)).status,'expired')
  assert.equal(f.mail.length,0)
 }
})

test('Host opt-out revokes exactly one guest, never frees twice, preserves QR indices and Square totals',async()=>{
 const f=setup()
 await f.open()
 const {ref,payment,status}=await f.book(2,4)
 await f.webhook(payment)
 const original=await status(),[first,second]=original.ids
 const roster=async()=>(await f.get('admin/checkin',{})).guests
 const old=(await roster())[0]
 const endpoint='admin/adjust-seats'
 const payload={ref,ids:[first],confirm:'release seats',refunded:0,version:0}
 assert.equal((await f.request(endpoint,payload,{})).status,401)
 assert.equal((await f.request(endpoint,payload,{'X-Studio':'1',Authorization:'Basic '+Buffer.from('owner:'+f.env.SANDBOX_OWNER_PASSWORD).toString('base64'),origin:'https://other.invalid'})).status,403)
 for(const ids of [[],[first,first],['another']])assert.equal((await f.request(endpoint,{...payload,ids})).status,400+(ids[0]==='another'?9:0))
 const race=await Promise.all([f.request(endpoint,payload),f.request(endpoint,payload)])
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409])
 assert.equal((await f.get('sold'))[2],3)
 assert.equal((await f.get('admin')).stats.gross,16600)
 assert.equal((await f.get('admin/checkin',{id:old.code,inspect:true})).result,'released')
 assert.equal((await f.request('attendee',{action:'open',token:original.seats[0].url.split('#')[1]})).status,404)
 const updated=await status()
 assert.deepEqual(updated.qrs,original.qrs.slice(1))
 assert.deepEqual(updated.seats,original.seats.slice(1))
 assert.equal(updated.ids[0],second)
 assert.equal((await roster()).length,3)
 await f.get('admin/tickets-email',{ref})
 assert.ok(!f.mail.at(-1).text.includes(first))
 assert.ok(f.mail.at(-1).text.includes(second))
 await f.webhook(payment)
 assert.equal((await f.get('sold'))[2],3)
 const replacement=await f.book(2,1)
 await f.webhook(replacement.payment)
 assert.equal((await f.get('sold'))[2],4)
 f.controls.payment={...payment,refunded_money:payment.amount_money}
 await f.webhook(f.controls.payment,true)
 await f.webhook(f.controls.payment,true)
 await f.webhook(payment)
 assert.equal((await f.get('sold'))[2],1)
 assert.equal((await replacement.status()).status,'paid')
})

test('A partial credit holds the group until Studio identifies tickets, stale callbacks cannot repeat releases',async()=>{
 const f=setup()
 await f.open()
 const {ref,payment,status}=await f.book(2,3)
 await f.webhook(payment)
 const {ids}=await status()
 const partial={...payment,refunded_money:{currency:'USD',amount:4150}}
 f.controls.payment=partial
 await f.webhook(partial,true)
 const base={ref,ids:[ids[1]],confirm:'resolve refund',version:0,refunded:4150}
 assert.equal((await f.get('sold'))[2],3)
 assert.equal((await status()).status,'review')
 assert.equal((await f.request('admin/adjust-seats',{...base,refunded:100})).status,409)
 assert.deepEqual(await f.get('admin/adjust-seats',base),{released:1,active:2})
 await f.webhook(payment)
 await f.webhook(partial,true)
 assert.deepEqual((await status()).ids,[ids[0],ids[2]])
 assert.equal((await f.get('sold'))[2],2)
 f.controls.payment={...payment,refunded_money:{currency:'USD',amount:4250}}
 await f.webhook(f.controls.payment,true)
 assert.equal((await status()).status,'review')
 await f.get('admin/adjust-seats',{...base,version:1,refunded:4250,ids:[],keepAll:true})
 assert.equal((await status()).status,'paid')
 assert.equal((await f.get('sold'))[2],2)
})

test('Checked-in mats cannot be released or resold on a post-entry refund',async()=>{
 const f=setup()
 await f.open()
 const {ref,payment,status}=await f.book(1,1)
 await f.webhook(payment)
 const [guest]=(await f.get('admin/checkin',{})).guests
 await f.get('admin/checkin',{id:guest.code,confirm:'present',version:0,overrideDay:'2027-02-03'})
 const d={ref,ids:[guest.id],confirm:'release seats',refunded:0,version:0}
 assert.equal((await f.request('admin/adjust-seats',d)).status,409)
 f.controls.payment={...payment,refunded_money:payment.amount_money}
 await f.webhook(f.controls.payment,true)
 assert.equal((await status()).status,'refunded')
 assert.equal((await f.get('sold'))[1],1)
 assert.equal((await f.get('admin')).stats.checked,1)
})

test('A cancellation followed by a new buyer and a late refund cannot reopen or revive the first ticket',async()=>{
 const f=setup()
 await f.open()
 const first=await f.book(1)
 await f.webhook(first.payment)
 const [id]=(await first.status()).ids
 await f.get('admin/adjust-seats',{ref:first.ref,ids:[id],refunded:0,version:0,confirm:'release seats'})
 assert.equal((await f.get('ticket-event')).sessions[0].maxOrder,1)
 assert.equal((await first.status()).status,'released')
 assert.equal((await f.request('admin/tickets-email',{ref:first.ref})).status,409)
 const next=await f.book(1)
 await f.webhook(next.payment)
 await f.webhook(first.payment)
 f.controls.payment={...first.payment,refunded_money:first.payment.amount_money}
 await f.webhook(f.controls.payment,true)
 assert.equal((await f.get('admin')).stats.sold,1)
 assert.equal((await f.get('ticket-event')).sessions[0].maxOrder,0)
 assert.equal((await f.get('admin/checkin',{})).guests[0].id,(await next.status()).ids[0])
 assert.equal(f.mail.length,2)
})

test('Paid checkout, old payment event and repeated partial refund cannot recreate inactive codes',async()=>{
 const f=setup()
 await f.open()
 const {ref,payment,status}=await f.book(2,2)
 const partial={...payment,refunded_money:{amount:4150,currency:'USD'}}
 f.controls.payment=partial
 await f.webhook(partial,true)
 const order=(await f.get('admin/orders')).orders[0]
 assert.equal(order.refundReview,true)
 assert.equal(f.mail.length,0)
 await f.get('admin/adjust-seats',{ref,ids:[order.waivers[1].id],version:0,refunded:4150,confirm:'resolve refund'})
 await f.webhook(payment)
 await f.webhook(partial)
 assert.deepEqual((await status()).ids,[order.waivers[0].id])
 assert.equal((await f.get('sold'))[2],1)
})

test('Unconfirmed or incorrect refunds never prematurely reopen inventory',async()=>{
 const f=setup()
 await f.open()
 const {payment,status}=await f.book(1)
 await f.webhook(payment)
 const full={...payment,refunded_money:payment.amount_money}
 f.controls.payment=payment
 assert.equal((await f.webhook(full,true)).status,503)
 assert.equal((await f.get('sold'))[1],1)
 assert.equal((await status()).status,'review')
 await f.webhook({...payment,refunded_money:{amount:4150,currency:'CAD'}})
 assert.equal((await f.get('sold'))[1],1)
 f.controls.payment=full
 await f.webhook(full,true)
 assert.equal((await f.get('sold'))[1],0)
})
