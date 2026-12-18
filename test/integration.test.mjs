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
 const h={Authorization:'Basic '+Buffer.from('owner:'+env.SANDBOX_OWNER_PASSWORD).toString('base64'),'X-Studio':'1'}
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
 const book=async(cls,qty)=>{
  const o=await order(cls,qty)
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
 const {open,request,get,order,links,advance,webhook}=setup()
 await open()
 const orders=await Promise.all([order(),order()])
 const attempts=await Promise.all(orders.map(o=>request('checkout',o)))
 assert.deepEqual(attempts.map(r=>r.status).sort(),[200,409])
 await get('checkout',orders[attempts.findIndex(x=>x.ok)])
 assert.equal(links.size,1)
 assert.equal((await get('sold'))[1],1)
 advance(1800001)
 assert.equal((await get('sold'))[1],0)
 const ref=[...links.keys()][0]
 await get('checkout',await order())
 assert.ok((await webhook({id:'p',order_id:'ord'+ref,status:'COMPLETED',location_id:'venue',amount_money:{amount:4150,currency:'USD'}})).ok)
 assert.equal((await get('admin/orders')).orders.find(x=>x.ref===ref).status,'review')
 assert.equal((await get('sold'))[1],1)
})
test('per-order payment, QR email and receipt, duplicate webhooks, admission and full refund',async()=>{
 const {open,book,webhook,request,get,controls,mail}=setup()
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
 const pin='617283',scan=(id,undo=false)=>get('checkin',{pin,id,undo})
 const code=(await get('checkin',{pin})).guests[0].code
 assert.equal((await scan(paid.ids[0])).result,'notfound')
 for(const [undo,want] of [[false,'ok'],[false,'already'],[true,'undone']])assert.equal((await scan(code,undo)).result,want)
 controls.payment={...payment,refunded_money:payment.amount_money}
 assert.ok((await webhook(controls.payment,true)).ok)
 await webhook(payment)
 assert.equal((await scan(code)).result,'notfound')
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
 const {open,book,webhook,get}=setup()
 await open()
 const [a,b]=await Promise.all([book(2,2),book(2,2)])
 await Promise.all([webhook(a.payment),webhook(b.payment)])
 const ids=[...(await a.status()).ids,...(await b.status()).ids]
 assert.equal(new Set(ids).size,4)
 const pin='617283'
 const id=(await get('checkin',{pin})).guests[0].code
 const results=await Promise.all([get('checkin',{pin,id}),get('checkin',{pin,id})])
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

test('Candlelight one and two ticket checkout, signed settlement, email and QR admission',async()=>{
 const {get,book,order,request,advance,mail,webhook,links,env}=setup()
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
   assert.equal((await get('checkin',{pin,id:code})).result,'ok')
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
