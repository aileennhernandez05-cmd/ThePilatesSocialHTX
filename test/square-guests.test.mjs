import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {tickets,calendar,sold,publicEvent} from '../lib/core.mjs'
import {initial} from '../lib/rules.mjs'
import {hostedStore} from '../lib/store.mjs'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'

function setup(){
 const db=new DatabaseSync(':memory:')
 db.exec(readFileSync('migrations/0001_records.sql','utf8'))
 const store=hostedStore({prepare(sql){
  const stmt=db.prepare(sql)
  return {bind:(...args)=>({first:()=>stmt.get(...args),run:()=>({meta:stmt.run(...args)})})}
 }},'pshtx-v2-sandbox-unit')
 const event={...initial,address:'Private fixture',sessions:[{at:'19:00',capacity:3,duration:45}],accepted:true,opens:'2026-12-15T00:00',closes:'2027-01-22T19:00'}
 const now=Date.parse('2027-01-05T00:00:00Z')
 const money={amount:8000,currency:'USD'}
 const p={id:'pay',created_at:'2026-12-16T20:00:00Z',order_id:'ord',status:'COMPLETED',amount_money:money,location_id:'here',receipt_number:'AB123'}
 const order={id:'ord',location_id:'here',total_money:money,line_items:[{name:'Candlelight with a View',quantity:'2'}]}
 const transport=async(url,init)=>{
  if(url.includes('/payments?'))return Response.json({payments:[p],cursor:'next'})
  if(url.endsWith('/orders/batch-retrieve'))return Response.json({orders:[order]})
  assert.equal(init.method,'GET')
  if(url.includes('/payments/'))return Response.json({payment:p})
  assert.ok(url.includes('/orders/'))
  return Response.json({order})
 }
 const cfg={site:'https://example.invalid',signing:'key',webhook:'https://example.invalid/api/webhook',token:'mock',location:'here',ready:true,enable:true}
 const t=tickets(store,cfg,transport,()=>now)
 const add=()=>t.squareGuests({action:'add',name:'Guest',payment:'pay',qty:2,total:8000,review:false})
 const init=store.setJSON('meta:calendar',{events:[event],claims:{},revision:1,next:{}},{onlyIfNew:true})
 const notify=async()=>{
  const raw=JSON.stringify({type:'payment.updated',data:{object:{payment:p}}})
  return t.webhook(raw,createHmac('sha256',cfg.signing).update(cfg.webhook+raw).digest('base64'))
 }
 return {t,init,store,cfg,now,p,order,add,notify}
}
test('Square import is atomic, costs no second charge and supports separate arrivals',async()=>{
 const {init,store,cfg,now,t,add,p,notify}=setup()
 await init
 const list=await t.squareGuests({action:'find'})
 assert.equal(list.matches[0].qty,2)
 assert.equal(list.cursor,'next')
 assert.equal((await Promise.allSettled([add(),add()])).filter(x=>x.status==='fulfilled').length,1)
 assert.equal((await t.squareGuests({action:'find'})).matches.length,0)
 assert.equal((await sold(store,now))[1],2)
 assert.equal((await calendar(store,cfg,now)).stats.gross,8000)
 const pub=await publicEvent(store,cfg,now)
 assert.equal(pub.sessions[0].maxOrder,1)
 assert.doesNotMatch(JSON.stringify(pub),/AB123|Guest/)
 const {guests}=await t.checkin({})
 assert.equal(guests.length,2)
 assert.equal(guests[0].receipt,'AB123')
 const id=guests[0].code
 const block=await t.checkin({id,verified:true})
 assert.equal(block.result,'waiver')
 const token=block.url.split('#')[1]
 const opened=await t.waivers.guest({token,action:'open'})
 await t.waivers.guest({token,action:'sign',agreement:opened.agreement,id:opened.id,name:'Morgan Smith',consent:true,device:crypto.randomUUID()})
 assert.equal((await t.checkin({id})).result,'verify')
 for(const expected of ['ok','already'])assert.equal((await t.checkin({id,verified:true,confirm:'present',version:0,overrideDay:'2027-01-04'},true)).result,expected)
 assert.equal((await t.checkin({})).guests[1].in,false)
 assert.equal((await t.checkin({id,undo:true,confirm:'undo',version:1})).result,'undone')
 await notify()
 p.refunded_money={amount:4000,currency:'USD'}
 await notify()
 assert.equal((await sold(store,now))[1],2)
 assert.equal((await t.checkin({})).guests.length,0)
 assert.equal((await t.orders()).orders[0].status,'review')
 p.refunded_money.amount=8000
 await t.reconcile((await t.orders()).orders[0].ref)
 assert.equal((await sold(store,now))[1],0)
 delete p.refunded_money
 await notify()
 assert.equal((await t.orders()).orders[0].status,'refunded')
})
test('Square imports reject unrelated, duplicate site, changed and over-capacity bookings',async()=>{
 const {init,store,t,add,p,order,now}=setup()
 await init
 for(const [obj,key,value] of [[p,'status','FAILED'],[p,'location_id','elsewhere'],[order,'reference_id','R'+'a'.repeat(32)],[order.line_items[0],'name','Vendor'],[order.line_items[0],'quantity','4'],[p,'refunded_money',{amount:8000,currency:'USD'}]]){
  const prev=obj[key];obj[key]=value
  await assert.rejects(add)
  obj[key]=prev
 }
 await add()
 p.order_id=order.id='another';p.id='other'
 await assert.rejects(t.squareGuests({action:'add',payment:'other',name:'Guest',qty:2,total:8000,review:false}))
 assert.equal((await sold(store,now))[1],2)
})

test('Old event labels require host confirmation and never import a refunded payment',async()=>{
 const {init,t,order,p,add}=setup()
 await init
 order.line_items[0].name='Midnight Pilates'
 assert.equal((await t.squareGuests({action:'find'})).matches[0].legacy,true)
 await assert.rejects(add,/Confirm/)
 p.refunded_money=p.amount_money
 assert.deepEqual((await t.squareGuests({action:'find'})).matches,[])
 const d={action:'add',name:'Guest',payment:'pay',qty:2,total:8000,review:false,confirmEvent:true}
 await assert.rejects(t.squareGuests(d))
 delete p.refunded_money
 assert.equal((await t.squareGuests(d)).added,2)
})
