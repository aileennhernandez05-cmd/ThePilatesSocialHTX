/* The host selects a checkout mode. No URL, query or local setting can enable payments. */
export function buildOrder(event,cls,qty,consent,key,guest){
 if(!event||!Number.isInteger(cls)||!event.sessions[cls-1]||!Number.isInteger(qty)||qty<1||qty>event.limit||qty>event.sessions[cls-1].maxOrder||!consent||!event.waiverVersion)throw Error('Review your class, quantity and waiver.')
 const payload={type:'ticket',cls,qty,eventId:event.id,revision:event.revision,key,waiverVersion:event.waiverVersion,consent:true,total:(event.price+event.fee)*qty}
 if(!['sandbox','live'].includes(event.mode)||!event.date||!event.opens||!event.closes||!event.sessions.every(s=>Number.isInteger(s.maxOrder)&&s.maxOrder>=0&&s.maxOrder<=event.limit))throw Error('Ticket sales are closed.')
 return {...payload,...(event.square&&guest.firstName&&guest.lastName&&{firstName:guest.firstName.trim(),lastName:guest.lastName.trim()}),attending:!guest.gift,signatureName:guest.name.trim(),name:guest.name.trim(),email:guest.email.trim(),phone:guest.phone.trim()}
}
async function request(path,payload,send=fetch){
 const r=await send(path,payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(15000)}:{cache:'no-store',signal:AbortSignal.timeout(10000)})
 const result=await r.json()
 if(!r.ok)throw Object.assign(Error(result.error||'Unable to confirm availability. Try again.'),{status:r.status})
 return result
}
export async function reserve(event,payload,send){
 if(!['sandbox','live'].includes(event.mode))throw Error('Ticket sales are closed.')
 const result=await request('/api/checkout',event.square?{...payload,embedded:true}:payload,send)
 if(event.square){
  if(!/^R[0-9a-f]{32}\.[0-9a-f]{40}$/.test(result.receipt))throw Error('Unable to confirm your reservation.')
  return {receipt:result.receipt}
 }
 const link=new URL(result.url)
 if(link.origin!==(event.mode==='live'?'https://square.link':'https://sandbox.square.link')||link.username||link.password||!link.pathname.startsWith('/u/'))throw Error('Unexpected checkout destination.')
 return {url:link.href}
}
