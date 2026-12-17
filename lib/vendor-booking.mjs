import {randomBytes} from 'node:crypto'
import {change} from './store.mjs'
import {calendar,requireOK,hash,same} from './core.mjs'
import {houston} from './rules.mjs'

const validId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id)
const upcoming=(e,now)=>e?.date>'2026-12-12'&&houston(now)<e.date+'T'+e.sessions[0].at
const current=async(store)=> (await calendar(store)).events.find(e=>e.state==='featured')
export async function invite(store,d,now){
 requireOK(validId(d.id)&&['issue','revoke'].includes(d.action))
 const e=await current(store)
 const key=randomBytes(32).toString('hex')
 return change(store,'app:'+d.id,null,v=>{
  requireOK(v?.status==='approved'&&v.interest!=='Website feature only',409)
  v.spots??=[]
  const old=v.spots.find(s=>s.event===d.event)
  requireOK((old?.version||0)===d.version&&!old?.booked,409,'Refresh to see the latest reservation.')
  if(d.action==='revoke'){
   requireOK(old?.digest,409)
   delete old.digest
   old.version++
   return {revoked:true}
  }
  requireOK(e.id===d.event&&upcoming(e,now),409,'Set a future featured event date first.')
  const spot=old||{event:e.id}
  if(!old)v.spots.push(spot)
  Object.assign(spot,{title:e.title,date:e.date,venue:e.venue,digest:hash(key),version:d.version+1})
  return {code:d.id+'.'+key,version:spot.version}
 })
}
export async function reserveVendor(store,d,now){
 const [id,key,...rest]=String(d.code).split('.')
 const message='This invitation is unavailable. Please contact the hosts for a new link.'
 requireOK(validId(id)&&validId(key)&&!rest.length&&['view','reserve'].includes(d.action),404,message)
 const e=await current(store)
 function apply(v){
  const spot=v?.spots?.find(s=>same(s.digest,hash(key)))
  requireOK(spot&&v.status==='approved',404,message)
  if(!spot.booked){
   requireOK(spot.event===e.id&&spot.date===e.date&&spot.title===e.title&&spot.venue===e.venue&&upcoming(e,now),410,message)
   if(d.action==='reserve')spot.booked=new Date(now).toISOString()
  }
  return {brand:v.brand,title:spot.title,date:spot.date,venue:spot.venue,booked:!!spot.booked}
 }
 return d.action==='view'?apply(await store.get('app:'+id)):change(store,'app:'+id,null,apply)
}
