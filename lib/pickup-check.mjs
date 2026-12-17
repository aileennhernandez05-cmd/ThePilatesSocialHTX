// Temporary staging smoke check. Only the timer may execute a payment.
// No Studio data, real addresses, admission passes, or email transport.
import {configuration,saveEvent,tickets} from './core.mjs'
import {hostedStore} from './store.mjs'
const active=env=>env.PSHTX_CONTEXT==='sandbox'&&env.SANDBOX_ID==='aileen-stage'&&
 Date.now()>=Date.parse('2026-12-17T22:30Z')&&Date.now()<Date.parse('2026-12-17T23:45Z')
const results=env=>hostedStore(env.DB,'pshtx-v2-sandbox-pickup-20261217')
const labels=['Waiting for timer','Starting sandbox sample','Check staging settings','Creating sandbox order','Checking sandbox payment','Checking paid order','Confirming recipient and time','Paid pickup verified by ID','Paid pickup verified in Orders search','Sandbox connection issue','Sandbox contact validation','Sandbox time validation','Sandbox order validation','Sandbox request failure','Sandbox authorization required','Order response validation','Payment response validation']
export async function sampleReport(env){
 if(!active(env))return new Response(null,{status:404})
 const row=await results(env).get('outcome-v2')
 // A fixed label only. No API response, identifiers, or request-controlled inputs.
 const text=labels[Number.isInteger(row?.step)?row.step:0]||labels[0]
 return new Response('Test data only · '+text,{headers:{'Content-Type':'text/plain; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'}})
}
function mockStore(){
 const data=new Map()
 return {
  async get(k){return structuredClone(data.get(k)??null)},
  async getWithMetadata(k){return data.has(k)?{data:await this.get(k),etag:1}:null},
  async setJSON(k,v,opts){if(opts.onlyIfNew&&data.has(k))return {modified:false}
   data.set(k,structuredClone(v));return {modified:true}}
 }
}
export async function sampleRun(env,transport=fetch){
 if(!active(env))return
 const journal=results(env)
 if((await journal.get('outcome'))?.step!==3)return
 if(!(await journal.setJSON('started-v2',{once:true},{onlyIfNew:true})).modified)return
 let step=1
 try{
  const cfg=configuration(env,env.SANDBOX_URL)
  const api='https://connect.squareupsandbox.com/v2/'
  step=2
  if(cfg.live||cfg.host+'/v2/'!==api||!cfg.ready||!cfg.embedded||cfg.maintenance||!cfg.enable)return
  const clock=Date.now()
  const store=mockStore(),name='Avery Rose Sandbox',email='avery.rose@example.com',phone='+17135550100'
  const event={id:'sample-pickup',title:'Pilates & R&B · Sandbox Test',date:'2027-01-22',when:'January',state:'featured',
   opens:'2026-12-15T00:00',closes:'2027-01-22T18:00',venue:'Sample venue',address:'Sample',accepted:true,waiver:'Test only',waiverVersion:'sample-1',
   sessions:[{at:'19:00',capacity:3,duration:45}],limit:3,price:4000,fee:150}
  await saveEvent(store,{revision:0,event},clock)
  const send=async(url,init)=>{
   if(![api+'orders',api+'payments'].includes(url)||init.method!=='POST')throw Error('Sandbox only')
   step=9
   const response=await transport(url,{...init,redirect:'manual'})
   if(!response.ok){
    const code=(await response.clone().json().catch(()=>null))?.errors?.[0]||{}
    step=[401,403].includes(response.status)?14:
     /email|phone|recipient/i.test([code.code,code.field,code.detail].join(' '))?10:
     /pickup_at|timestamp|schedule|time|date/i.test([code.field,code.detail].join(' '))?11:
     response.status===400?12:13
   }else step=url===api+'orders'?15:16
   return response
  }
  const service=tickets(store,{...cfg,inbox:null,emailKey:null,from:null},send)
  step=3
  const {receipt}=await service.createCheckout({type:'ticket',key:'9eb2e96f-d752-4974-acc9-ff97ec28b687',eventId:event.id,revision:1,cls:1,qty:1,
   total:4150,embedded:true,name,email,phone,waiverVersion:event.waiverVersion,attending:true,consent:true,signatureName:name})
  const ref=receipt.split('.')[0],id=(await store.get('reg:'+ref)).order_id
  step=4
  await service.pay({receipt,source:'cnon:card-nonce-ok'})
  const claim=(await store.get('meta:calendar')).claims[ref]
  if(claim.status!=='paid'||!claim.paymentId)return
  const read=async(path,body)=>{
   const res=await transport(api+path,{method:body?'POST':'GET',redirect:'manual',signal:AbortSignal.timeout(9000),
    headers:{Authorization:'Bearer '+cfg.token,'Square-Version':'2025-01-23','Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
   if(!res.ok)throw Error('Sandbox read failed')
   return res.json()
  }
  const paid=o=>o?.id===id&&o.reference_id===ref&&o.location_id===cfg.location&&o.total_money?.amount===4150&&
   o.total_money.currency==='USD'&&o.tenders?.some(t=>(t.payment_id||t.id)===claim.paymentId)
  const pickup=o=>{
   const fs=o.fulfillments,d=fs?.[0]?.pickup_details,r=d?.recipient
   return fs?.length===1&&fs[0].type==='PICKUP'&&d?.schedule_type==='SCHEDULED'&&
    Date.parse(d.pickup_at)===Date.parse('2027-01-23T01:00:00Z')&&r?.display_name===name&&r.email_address===email&&
    String(r.phone_number).replace(/\D/g,'').replace(/^1/,'')==='7135550100'
  }
  step=5
  const {order}=await read('orders/'+encodeURIComponent(id))
  if(!paid(order))return
  step=6
  if(!pickup(order))return
  step=7
  const filter={fulfillment_filter:{fulfillment_types:['PICKUP']},date_time_filter:{created_at:{start_at:new Date(Date.parse('2026-12-17T22:39:00Z')).toISOString()}}}
  for(const ms of [0,2000,5000,10000]){
   if(ms)await new Promise(resolve=>setTimeout(resolve,ms))
   const {orders=[]}=await read('orders/search',{location_ids:[cfg.location],query:{filter,sort:{sort_field:'CREATED_AT',sort_order:'DESC'}},limit:10})
   if(orders.some(o=>paid(o)&&pickup(o))){step=8;break}
  }
 }finally{
  await journal.setJSON('outcome-v2',{step},{onlyIfNew:true})
 }
}
