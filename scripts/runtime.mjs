import {Miniflare} from 'miniflare-v4'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
const site='https://local.invalid',pass='Local-only-runtime-fixture'
let ref,checkout,mail
const mf=new Miniflare({
 modules:true,scriptPath:'.wrangler/build/worker.js',compatibilityDate:'2026-04-01',compatibilityFlags:['nodejs_compat'],
 d1Databases:['DB'],
 serviceBindings:{ASSETS:async req=>new Response(readFileSync('public'+new URL(req.url).pathname))},
 bindings:{SANDBOX_RESEND_API_KEY:'mock',SANDBOX_EMAIL_FROM:'tickets@example.com',SANDBOX_INBOX:'test@example.com',PSHTX_CONTEXT:'sandbox',SANDBOX_ID:'test',SANDBOX_URL:site,SANDBOX_OWNER_PASSWORD:pass,SANDBOX_CHECKIN_PIN:'123456',SANDBOX_SQUARE_LOCATION_ID:'venue',SANDBOX_SQUARE_ACCESS_TOKEN:'test',SANDBOX_SQUARE_WEBHOOK_SIGNATURE_KEY:'fake',SANDBOX_SQUARE_WEBHOOK_URL:site+'/api/webhook'},
 outboundService:async req=>{
  if(req.url==='https://api.resend.com/emails'){
   mail=await req.json()
   return Response.json({id:'simulated'})
  }
  if(req.url==='https://connect.squareupsandbox.com/oauth2/token/status'){
   assert.equal(req.method,'POST')
   assert.equal(req.headers.get('authorization'),'Bearer test')
   return Response.json({scopes:['CUSTOMERS_READ','CUSTOMERS_WRITE']})
  }
  if(req.url==='https://connect.squareupsandbox.com/v2/locations'){
   assert.equal(req.method,'GET')
   return Response.json({locations:[{id:'venue',status:'ACTIVE',currency:'USD'}]})
  }
  assert.equal(req.url,'https://connect.squareupsandbox.com/v2/online-checkout/payment-links')
  const o=await req.json()
  ref=o.idempotency_key
  checkout=o.checkout_options.redirect_url
  return Response.json({payment_link:{order_id:'order',id:'link',url:'https://sandbox.square.link/u/test'}})
 }
})
try{
 const db=await mf.getD1Database('DB')
 for(const file of ['0001_records','0002_ideas']){
  const sql=readFileSync('migrations/'+file+'.sql','utf8').replaceAll('--> statement-breakpoint','')
  await db.exec(sql.split(';').filter(s=>s.trim()).map(s=>s.replace(/\s+/g,' ')+';').join('\n'))
 }
 const call=async(path,data,h={})=>{
  const res=await mf.dispatchFetch(site+path,{method:data?'POST':'GET',headers:{authorization:'Basic '+Buffer.from('owner:'+pass).toString('base64'),'content-type':'application/json','x-studio':'1',...h},body:data?JSON.stringify(data):undefined})
  if(!res.ok)throw Error(path+' '+res.status+' '+(await res.text()).slice(0,140))
  return path.startsWith('/api/')?res.json():res.text()
 }
 assert.equal((await mf.dispatchFetch(site+'/')).status,401)
 for(const path of ['/','/admin','/links','/tickets','/thanks.html','/vendor.html','/checkin.html'])assert.ok((await call(path)).length>200)
 assert.equal((await mf.dispatchFetch(site+'/api/admin')).status,401)
 assert.equal((await mf.dispatchFetch(site+'/api/admin/verify-square',{method:'POST'})).status,401)
 assert.deepEqual(await call('/api/admin/verify-square',{}),{verified:true})
 // Exercise the Worker's actual fetch implementation as well as Node mocks.
 assert.deepEqual(await call('/api/admin/customer-access',{},{origin:site}),{access:'both'})
 assert.equal((await call('/api/admin')).stats.sold,0)
 assert.equal((await mf.dispatchFetch(site+'/admin')).status,401)
 const home=await call('/')
 assert.match(home,/<a href="\/admin"[^>]*aria-label="Dashboard"/)
 assert.match(home,/<footer>[\s\S]*?<a href="\/about">Meet the hosts<\/a>/)
 for(const path of ['/','/about','/contact','/events','/events/mats-and-mistletoe','/vendors']){
  const html=path==='/'?home:await call(path)
  assert.doesNotMatch(html,/\b(?:lead|primary|head|co)[ -]?host\b/i,path)
  if(path!=='/')assert.ok(html.includes('Hosted by Aileen &amp; Analie'),path)
  const schema=JSON.parse(html.match(/<script type="application\/ld\+json">(.+?)<\/script>/)[1])
  const hosts=schema['@graph'].filter(node=>node['@type']==='Person')
  for(const name of ['Aileen','Analie']){
   assert.equal(hosts.find(person=>person.name===name)?.jobTitle,'Host',path+' '+name)
  }
 }
 assert.match(await call('/events'),/Houston Pilates events/)
 assert.match(await call('/vendors'),/canonical/)
 assert.match(await call('/sitemap.xml'),/mats-and-mistletoe/)
 assert.doesNotMatch(await call('/sitemap.xml'),/admin|checkin|thanks|api\//)
 const data={author:'Test',topic:'The class',idea:'Some music'}
 await call('/api/ideas',data)
 assert.equal((await call('/api/admin/ideas/draw',{key:crypto.randomUUID()})).note.author,'Test')
 const e={id:'test',title:'Test mat',when:'February',date:'2098-02-10',venue:'Studio',price:4000,fee:150,limit:4,opens:'2026-01-01T08:00',closes:'2098-02-10T08:00',sessions:[{at:'10:00',duration:45,capacity:4}],state:'featured',address:'Private location',waiver:'Sample',waiverVersion:'1',accepted:true}
 await call('/api/admin/event',{event:e,revision:0})
 const event=await call('/api/ticket-event')
 assert.equal(event.mode,'sandbox')
 await call('/api/checkout',{type:'ticket',qty:2,cls:1,total:8300,eventId:'test',revision:1,consent:true,attending:true,signatureName:'Test',waiverVersion:'1',key:crypto.randomUUID(),name:'Test',email:'test@example.com',phone:'555-0100'})
 assert.ok(ref)
 const eventBody={type:'payment.updated',data:{object:{payment:{id:'payment',order_id:'order',location_id:'venue',status:'COMPLETED',amount_money:{currency:'USD',amount:8300}}}}}
 const sig=createHmac('sha256','fake').update(site+'/api/webhook'+JSON.stringify(eventBody)).digest('base64')
 await call('/api/webhook',eventBody,{'x-square-hmacsha256-signature':sig})
 const dashboard=await call('/api/admin')
 assert.equal(dashboard.stats.sold,2)
 assert.equal(dashboard.stats.gross,8300)
 assert.equal(dashboard.stats.classes[0].occupied,2)
 const paid=await call('/api/status'+new URL(checkout).search)
 assert.equal(paid.status,'paid')
 assert.equal(paid.qrs.length,2)
 assert.equal(mail.attachments.at(-1).filename,'Pilates-Social-Waiver.pdf')
 assert.equal(Buffer.from(mail.attachments.at(-1).content,'base64').subarray(0,5).toString(),'%PDF-')
 console.log('Cloudflare Worker runtime and D1 passed • password, pages, notes, approved fixture, signed Square stub, two PNG tickets')
}finally{await mf.dispose()}
