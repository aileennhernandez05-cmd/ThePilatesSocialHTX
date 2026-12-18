// The calendar is the sole seat ledger. Calls that change it run inside one
// conditional D1 write. Keep original ticket indices and payment totals intact.
import {houston} from './rules.mjs'

export const released=(a,id)=>a.adjustments?.some(entry=>entry.ids.includes(id))??false
export const remaining=a=>a.qty-(a.adjustments||[]).reduce((n,row)=>n+row.ids.length,0)
// Preserve historical paid attendance. Once a booking leaves paid status,
// only a timestamp for an actual issued pass can still occupy a mat.
export function checked(a){
 if(a.status==='paid')return Object.keys(a.checked||{}).length
 if(a.status!=='refunded'&&a.status!=='review')return 0
 return a.ids?.filter(id=>!released(a,id)&&Number.isFinite(a.checked?.[id])&&a.checked[id]>0).length||0
}
export function seatsHeld(a,now){
 if(a.status==='paid'||a.status==='review'&&a.reserved)return remaining(a)
 // A post-entry refund cannot make a physically occupied mat available.
 if(a.status==='refunded')return checked(a)
 if(a.status!=='pending'||a.closed)return 0
 // A timer alone cannot prove an external link or a charge is dead.
 return a.charging||a.linked||a.expires>now?a.qty:0
}
export function orderState(a,now){
 if(a.status==='paid'&&!remaining(a))return 'released'
 if(a.status!=='pending')return a.status
 if(a.closed)return 'expired'
 if(a.charging||a.linked&&a.expires<=now)return 'processing'
 return a.expires>now?'held':'expired'
}

// Process Square's cumulative amount, never add individual webhook amounts.
// A monetary credit alone cannot identify which guest is giving up a mat.
export function applyRefund(a,p,fromRefund,matching,now){
 const amount=p.refunded_money?.amount??0
 const valid=matching&&Number.isSafeInteger(amount)&&amount>=0&&amount<=a.total&&
  (!amount||p.refunded_money.currency==='USD')
 if(a.status==='refunded')return true
 const reserved=seatsHeld(a,now)>0
 if(!valid){
  a.status='review';a.reserved=reserved;a.refundReview=false
  return true
 }
 if(amount===a.total){
  a.refunded=amount;a.status='refunded';a.reserved=false;a.refundReview=false
  return true
 }
 if(amount<(a.refunded||0))return true
 if(!amount&&!fromRefund)return false
 if(amount>0&&amount===a.refunded)return true
 // Never clear a previous unrelated payment mismatch through a seat edit.
 const eligible=a.status==='paid'||a.refundReview===true||a.awaitingRefund===true
 a.awaitingRefund=eligible&&!amount
 a.refundReview=eligible&&amount>0&&!!a.ids?.length
 a.refunded=amount;a.status='review';a.reserved=reserved
 return true
}

export function canAdjust(a,now){
 return !!(a.paymentId&&a.ids?.length&&houston(now)<a.day+'T'+a.at&&
  (a.status==='paid'&&remaining(a)>0||a.status==='review'&&a.refundReview))
}

export function adjustSeats(a,d,now,requireOK){
 requireOK(a&&canAdjust(a,now),409,'Refresh this order before changing tickets.')
 const review=a.status==='review'
 requireOK(d.version===(a.adjustments?.length||0)&&d.refunded===(a.refunded||0)&&
  d.confirm===(review?'resolve refund':'release seats'),409,'This booking changed. Refresh it first.')
 requireOK(Array.isArray(d.ids)&&d.ids.length<=a.ids.length&&new Set(d.ids).size===d.ids.length&&
  (d.ids.length>0||review&&d.keepAll===true)&&!(d.ids.length&&d.keepAll),400,'Select the tickets to release.')
 for(const id of d.ids){
  requireOK(a.ids.includes(id)&&!released(a,id)&&!a.checked?.[id],409,'This ticket is unavailable or already checked in.')
 }
 a.adjustments??=[]
 a.adjustments.push({at:now,action:review?'partial refund':'guest cancellation',ids:d.ids,refunded:d.refunded})
 a.status='paid';a.refundReview=false
 return {released:d.ids.length,active:remaining(a)}
}
