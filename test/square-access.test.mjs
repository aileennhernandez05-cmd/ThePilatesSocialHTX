import test from 'node:test'
import assert from 'node:assert/strict'
import {customerAccess} from '../lib/square-access.mjs'

test('Read only customer permission check uses only the configured seller token status endpoint',async()=>{
 for(const live of [true,false]){
  const host=live?'https://connect.squareup.com':'https://connect.squareupsandbox.com'
  const cfg={live,host,token:'fixture',appId:'app'}
  const requests=[]
  for(const [scopes,expected] of [
   [['CUSTOMERS_READ','CUSTOMERS_WRITE'],'both'],[['CUSTOMERS_WRITE'],'write'],
   [['CUSTOMERS_READ','PAYMENTS_WRITE'],'read'],[['PAYMENTS_READ'],'neither']
  ]){
   const actual=await customerAccess(cfg,async(url,options)=>{
    requests.push({url,options})
    return Response.json({scopes,client_id:'app',merchant_id:'test',expires_at:''})
   })
   assert.equal(actual,expected)
  }
  assert.equal(requests.length,4)
  for(const {url,options} of requests){
   assert.equal(url,host+'/oauth2/token/status')
   assert.equal(options.method,'POST')
   assert.equal(options.headers.Authorization,'Bearer fixture')
   assert.equal(options.body,undefined)
   assert.equal(options.redirect,'manual')
   assert.ok(options.signal)
  }
 }
})
test('Bad configuration, wrong app, malformed scopes, expiry and outages stay unverified',async()=>{
 const cfg={live:true,host:'https://connect.squareup.com',token:'fixture',appId:'app'}
 let attempts=0
 for(const bad of [{token:''},{prelaunch:true},{host:'https://other.invalid'},{live:false}]){
  assert.equal(await customerAccess({...cfg,...bad},async()=>{attempts++}),'unverified')
 }
 assert.equal(attempts,0)
 const valid={client_id:'app',scopes:['CUSTOMERS_READ','CUSTOMERS_WRITE']}
 for(const change of [{scopes:null},{scopes:[]},{scopes:'CUSTOMERS_READ'},{scopes:[null]},{scopes:['ALL']},
  {client_id:'not-our-app'},{expires_at:'2000-01-01T00:00:00Z'},{expires_at:'invalid'},{errors:[{detail:'private'}]}]){
  assert.equal(await customerAccess(cfg,async()=>Response.json({...valid,...change})),'unverified')
 }
 for(const transport of [async()=>new Response(null,{status:401}),async()=>new Response('not json'),async()=>{throw Error('private')}]){
  assert.equal(await customerAccess(cfg,transport),'unverified')
 }
})

test('A redirect never counts as customer permission, even with a plausible response body',async()=>{
 const cfg={live:true,host:'https://connect.squareup.com',token:'fixture',appId:'app'}
 let calls=0
 const result=await customerAccess(cfg,async(url,options)=>{
  calls++
  assert.equal(options.redirect,'manual')
  return Response.json({client_id:'app',scopes:['CUSTOMERS_READ','CUSTOMERS_WRITE']},{status:307,headers:{Location:'https://other.invalid'}})
 })
 assert.equal(result,'unverified')
 assert.equal(calls,1)
})
