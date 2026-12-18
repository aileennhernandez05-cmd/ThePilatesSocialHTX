import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {hostedStore} from '../lib/store.mjs'
import {tickets,calendar} from '../lib/core.mjs'

function fixture(){
 const db=new DatabaseSync(':memory:')
 db.exec(readFileSync('migrations/0001_records.sql','utf8'))
 const store=hostedStore({prepare(sql){
  const stmt=db.prepare(sql)
  return {bind:(...args)=>({first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)}),run:()=>({meta:stmt.run(...args)})})}
 }},'pshtx-v2-sandbox-unit')
 const ref='R'+'a'.repeat(32),codes=['b'.repeat(40),'c'.repeat(40)]
 const ids=['PSHTX-C1-1001','PSHTX-C1-1002'],day='2027-01-22'
 const event={id:'night',date:day,title:'Movement',state:'featured',sessions:[{at:'19:00'}]}
 const sale={eventId:event.id,day,at:'19:00',status:'paid',paymentId:'one',ids,cls:1,qty:2,total:8300,
  signatures:{[ids[0]]:{name:'Signed Guest',consentAt:'2026-12-17'}},checked:{}}
 let now=Date.parse('2027-01-22T05:59:00Z')
 const service=tickets(store,{site:'https://example.invalid'},()=>{throw Error('No network')},()=>now)
 const ready=Promise.all([store.setJSON('meta:calendar',{events:[event],claims:{[ref]:sale}},{onlyIfNew:true}),
  store.setJSON('reg:'+ref,{ref,name:'Gift Buyer',codes,phone:'+17135550123',email:'private@example.invalid'},{onlyIfNew:true})])
 return {ready,store,service,ref,ids,id:'PS2.'+ref+'.'+codes[0],tick:ms=>now+=ms,now:()=>now}
}
test('Server uses Houston date, explicit host exception and signed attendance, never client flags',async()=>{
 const {ready,id,service:t,store,now,tick}=fixture()
 await ready
 const enter={id,confirm:'present',version:0}
 const check=(d={},host=false)=>t.checkin({...enter,...d},host)
 assert.equal((await t.checkin({id})).result,'confirm')
 assert.equal((await check({inspect:true},true)).result,'ready')
 assert.equal((await check({host:true,overrideDay:'2027-01-21'})).result,'date')
 assert.equal((await check({overrideDay:'2027-01-22'},true)).result,'date')
 assert.equal((await check({},true)).result,'date')
 assert.equal((await calendar(store,null,now())).stats.checked,0)
 const r=await check({overrideDay:'2027-01-21',via:'scan'},true)
 assert.equal(r.result,'ok')
 assert.equal(r.enteredAt,now())
 assert.equal((await t.checkin({undo:true,id})).result,'confirm')
 assert.equal((await check({undo:true,confirm:'undo',version:1},true)).result,'undone')
 assert.equal((await calendar(store,null,now())).stats.checked,0)
 tick(60000)
 assert.equal((await check({version:2})).result,'ok')
 assert.equal((await calendar(store,null,now())).stats.checked,1)
})
test('Two phones, undo after an early tap, stale replay, separate buyer and guest and time in Orders',async()=>{
 const {ready,id,service:t,store,now,tick,ref,ids}=fixture()
 await ready
 tick(3600000)
 const enter={id,confirm:'present',version:0,via:'list'}
 const results=await Promise.all([t.checkin(enter),t.checkin(enter,true)])
 assert.deepEqual(results.map(r=>r.result).sort(),['already','ok'])
 const undo={id,undo:true,version:1,confirm:'undo'}
 assert.equal((await t.checkin({...undo,inspect:true})).result,'already')
 assert.equal((await t.checkin(undo)).result,'undone')
 assert.equal((await t.checkin(enter)).result,'changed')
 assert.equal((await t.checkin({})).guests[0].in,false)
 tick(17*3600000)
 assert.equal((await t.checkin({...enter,version:2,via:'scan'})).result,'ok')
 assert.equal((await t.checkin(undo)).result,'changed')
 const {orders:[order]}=await t.orders()
 assert.equal(order.name,'Gift Buyer')
 assert.equal(order.waivers[0].name,'Signed Guest')
 assert.equal(order.waivers[0].enteredAt,now())
 assert.equal(order.waivers[0].via,'scan')
 assert.equal(order.waivers[1].entered,false)
 assert.doesNotMatch(JSON.stringify(order),/5550123|private@|PS2\./)
 const sale=(await store.get('meta:calendar')).claims[ref]
 assert.deepEqual(sale.doorLog[ids[0]].map(x=>x.action),['in','undo','in'])
 assert.equal((await calendar(store,null,now())).stats.checked,1)
})
