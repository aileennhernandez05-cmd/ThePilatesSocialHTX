// Admission is per ticket. Keep signed versions immutable and deduplicated in
// the same conditional D1 write as the signature, refund state and door checks.
import {released} from './inventory.mjs'
import {createHash,createHmac,timingSafeEqual} from 'node:crypto'
import QRCode from 'qrcode/lib/server.js'
import {houston,eventTitle} from './rules.mjs'
import {declaration,waiverPDF} from './waiver.mjs'

const digest=value=>createHash('sha256').update(value).digest('hex')
const matches=(a,b)=>typeof a==='string'&&typeof b==='string'&&a.length===64&&/^[0-9a-f]{64}$/.test(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b))
function check(ok,status=400,message='Check your name and agreement.'){
 if(!ok)throw Object.assign(Error(message),{status})
}
export function schedule(a){
 const date=new Date(a.day+'T12:00:00Z').toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long',month:'long',day:'numeric',year:'numeric'})
 const [hour,minute]=a.at.split(':')
 const time=(+hour%12||12)+':'+minute+(+hour>=12?' PM':' AM')+' CT'
 return {date,time}
}
function proofFor(ref,index,code){
 return createHmac('sha256',code).update('guest-v1:'+ref+':'+index).digest('hex')
}
export function guestLink(site,ref,index,code){
 return site+'/waiver#'+ref+'.'+index+'.'+proofFor(ref,index,code)
}
export const passQR=value=>QRCode.toDataURL(value,{margin:4,width:380,color:{dark:'#52162b'}})
export function ticketSummary(site,ref,a,r){
 return a.ids.map((id,i)=>({id,signed:!!a.signatures?.[id],url:guestLink(site,ref,i,r.codes[i])})).filter(t=>!released(a,t.id))
}
function terms(c,a,r){
 const source=a.external?c.events.find(e=>e.id===a.eventId):r
 check(source?.waiver&&source.waiverVersion,409,'Please ask a host to check the event agreement.')
 const copy={waiver:source.waiver,waiverVersion:source.waiverVersion,venue:source.venue,declaration}
 return {copy,key:digest(JSON.stringify(copy))}
}
function record(c,a,id,agreement,name,consentAt,source,proofHash){
 c.waiverTexts??={}
 c.waiverTexts[agreement.key]??=agreement.copy
 a.signatures??={}
 check(!a.signatures[id],409,'This ticket is already signed.')
 a.signatures[id]={name,consentAt,agreement:agreement.key,source,...(proofHash?{proofHash}:{})}
}
export function bindBuyer(c,a,r){
 // A historical order-level acceptance or a gift purchase does not attest
 // that the purchaser is using a seat. Never infer a guest from a payment.
 if(r.attending===true&&r.signature&&r.consentAt){
  record(c,a,a.ids[0],terms(c,a,r),r.signature.name,r.consentAt,'checkout')
 }
}
export function admission({read,modify,reg,site,clock}){
 const unavailable='This ticket is unavailable. Please check with a host.'
 function eligible(c,ref,i,r,proof){
  const a=c.claims[ref],code=(a?.external?a:r)?.codes?.[i]
  check(a?.status==='paid'&&a.ids?.[i]&&!released(a,a.ids[i])&&code&&matches(proofFor(ref,i,code),proof),404,unavailable)
  return {a,id:a.ids[i],code}
 }
 async function guest(d){
  const match=typeof d.token==='string'&&/^([RS][0-9a-f]{32})\.(0|[1-9][0-9]?)\.([0-9a-f]{64})$/.exec(d.token)
  check(match,404,unavailable)
  const [,ref,seat,proof]=match,i=Number(seat)
  const r=ref[0]==='R'?await reg(ref):null
  const secret=typeof d.device==='string'&&/^[0-9a-f-]{36}$/.test(d.device)?digest(d.device):null
  if(d.action==='sign'){
   const name=typeof d.name==='string'?d.name.trim():''
   check(d.consent===true&&secret&&name.length<=100&&/\p{L}/u.test(name)&&!/[\p{Cc}\p{Cf}\u2028\u2029]/u.test(d.name))
   await modify(c=>{
    const {a,id}=eligible(c,ref,i,r,proof)
    check(d.id===id,409,'Open the correct ticket before signing.')
    const agreement=terms(c,a,r),prior=a.signatures?.[id]
    if(prior){
     check(matches(prior.proofHash,secret)&&prior.name===name&&prior.agreement===d.agreement,409,'This ticket has already been signed. Reopen your link or ask a host for help.')
     return
    }
    check(!a.checked?.[id]&&houston(clock()).slice(0,10)<=a.day,409,'This ticket is closed for signing.')
    check(d.agreement===agreement.key,409,'The terms changed. Reopen the link to review them.')
    record(c,a,id,agreement,name,new Date(clock()).toISOString(),'guest',secret)
   })
  }else check(d.action==='open'||d.action==='copy')
  const c=await read(),{a,id,code}=eligible(c,ref,i,r,proof)
  const saved=a.signatures?.[id],canDownload=!!saved&&matches(saved.proofHash,secret)
  if(d.action==='copy'){
   check(canDownload,403,'The signed copy is available on the signing device or from a host.')
   return document(c,a,id)
  }
  const info={id,title:eventTitle(a),...schedule(a),signed:!!saved}
  if(saved){
   const venue=a.external?c.events.find(e=>e.id===a.eventId):r
   return {...info,venue:venue?.venue,address:venue?.address,canDownload,qr:await passQR('PS2.'+ref+'.'+code)}
  }
  check(!a.checked?.[id]&&houston(clock()).slice(0,10)<=a.day,409,'This ticket is closed for signing.')
  const {copy,key}=terms(c,a,r)
  return {...info,...copy,agreement:key}
 }
 async function document(c,a,id){
  const entry=a.signatures[id],copy=c.waiverTexts[entry.agreement]
  const {name,consentAt}=entry,{date,time}=schedule(a)
  const signed={...copy,consentAt,signature:{name,declaration:copy.declaration}}
  try{
   const pdf=await waiverPDF({title:eventTitle(a),ids:[id]},signed,date,time)
   return {pdf,id}
  }catch{
   // Preserve the exact Unicode name even if PDF standard fonts lack glyphs.
   return {id,text:['The Pilates Social HTX','Liability Waiver',eventTitle(a),date,time,copy.venue,id,copy.waiver,copy.declaration,name,consentAt,copy.waiverVersion].join('\n\n')}
  }
 }
 async function studio({ref,id}){
  const c=await read(),a=typeof ref==='string'&&/^[RS][a-f0-9]{32}$/.test(ref)&&c.claims[ref]
  check(a?.ids?.includes(id),404)
  if(a.signatures?.[id])return document(c,a,id)
  check(a.status==='paid'&&!released(a,id)&&!a.checked?.[id],409,unavailable)
  const row=a.external?a:await reg(ref)
  return {url:guestLink(site,ref,a.ids.indexOf(id),row.codes[a.ids.indexOf(id)])}
 }
 return {guest,studio}
}
