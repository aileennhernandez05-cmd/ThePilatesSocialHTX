import test from 'node:test'
import assert from 'node:assert/strict'
import {calendar,verifySandbox} from '../lib/core.mjs'
test('Owner metrics exclude unrelated orders, expired holds and refunds',async()=>{
 const claims=['paid','review','pending','refunded','pending','paid'].map((status,i)=>({status,cls:1,eventId:i===5?'other':'demo',qty:2,total:9000,reserved:true,expires:i===2?11:9,checked:{one:true}}))
 const {stats}=await calendar({get:async()=>({events:[{id:'demo',state:'featured',sessions:[{}]}],claims})},null,10)
 assert.deepEqual(stats,{sold:2,gross:9000,checked:1,review:1,classes:[{paid:2,occupied:6}]})
})
test('Sandbox check is read-only and rejects production and wrong locations',async()=>{
 const c={token:'example',location:'demo',host:'https://connect.squareupsandbox.com'}
 let calls=0
 const transport=async(url,init)=>{
  calls++
  assert.equal(url,c.host+'/v2/locations')
  assert.equal(init.method,undefined)
  assert.equal(init.headers.Authorization,'Bearer example')
  return Response.json({locations:[{id:'demo',currency:'USD',status:'ACTIVE'}]})
 }
 await assert.rejects(verifySandbox({...c,live:true},transport),{status:403})
 assert.equal(calls,0)
 await assert.rejects(verifySandbox({...c,location:'other'},transport),{status:409})
 await assert.rejects(verifySandbox(c,async()=>new Response('',{status:401})),/401/)
 assert.deepEqual(await verifySandbox(c,transport),{verified:true})
})
