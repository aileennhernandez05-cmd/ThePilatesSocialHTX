import {createHash} from 'node:crypto'
import {schedule} from './admission.mjs'
import {sender} from './mail.mjs'
import {eventTitle} from './rules.mjs'
import {change} from './store.mjs'

// Same approved destination as Studio's sign-in codes. Never use a form field.
export function studioInbox(cfg){
 if(!cfg.emailKey||!cfg.from||cfg.prelaunch)return null
 if(!cfg.live)return cfg.inbox
 const address=cfg.reply?.trim().toLowerCase()
 return address&&createHash('sha256').update(address).digest('hex')==='61f403613d307291eeac8b9b412b444d8a5163f1ca3950fc81068ac43c9fd15d'?address:null
}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
export function saleEmail(a,r){
 const {date,time}=schedule(a),title=eventTitle(a),amount='$'+(a.total/100).toFixed(2)
 const count=a.qty+(a.qty===1?' ticket':' tickets'),code='#'+r.ref.slice(-6).toUpperCase()
 const url='https://pilatessocialhtx.com/admin#orders'
 const subject='New booking · '+amount+' · '+count+' · '+code
 const rows=[['Buyer',r.name],['Tickets',String(a.qty)],['Booking',code]]
 const caption='font:600 11px/16px Arial,sans-serif;letter-spacing:2px;text-transform:uppercase'
 const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
 <body style="margin:0;background:#f6eeea;color:#4d1329">
 <div style="display:none;max-height:0;overflow:hidden">${esc(title)} · ${esc(date)} · ${time}</div>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f6eeea"><tr><td align="center" style="padding:18px 10px">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#fffaf6" style="max-width:470px;border-radius:22px;overflow:hidden">
 <tr><td align="center" bgcolor="#51122a" style="padding:26px 12px 30px;color:#ffebe1;border-radius:22px 22px 0 0">
 <div style="font:italic 23px/30px Georgia,serif">The Pilates Social</div>
 <div style="color:#f3b6be;font:10px/16px Arial,sans-serif;letter-spacing:4px">HOUSTON</div>
 <div style="margin:26px 0 3px;${caption};color:#f8c4ca">Payment received</div>
 <div style="font:normal 54px/62px Georgia,serif;letter-spacing:-1px;color:#fff5ef">${amount}</div></td></tr>
 <tr><td style="padding:25px 24px 26px" align="center">
 <h1 style="font:normal 29px/35px Georgia,serif;margin:0;color:#51122a;overflow-wrap:anywhere">${esc(title)}</h1>
 <div style="margin:7px 0 23px;font:15px/22px Arial,sans-serif;color:#78505c">${esc(date)}<br>${time} &nbsp;·&nbsp; ${esc(r.venue)}</div>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed">
 ${rows.map(([label,value])=>`<tr><td width="31%" align="left" style="font:14px/21px Arial,sans-serif;color:#78505c;padding:12px 0;border-top:1px solid #eadad8">${label}</td><td align="right" style="font:600 15px/21px Arial,sans-serif;color:#51122a;padding:12px 0;border-top:1px solid #eadad8;overflow-wrap:anywhere;word-break:break-word">${esc(value)}</td></tr>`).join('')}
 </table>
 <a href="${url}" style="display:block;margin:14px 0 0;padding:15px 5px;border:0;border-radius:30px;background:#51122a;color:#fffaf6;text-decoration:none;font:600 15px/20px Arial,sans-serif">View Studio orders</a>
 </td></tr></table></td></tr></table></body></html>`
 return {subject,html,text:[subject,title,date+' · '+time+' · '+r.venue,...rows.map(row=>row.join(' · ')),'View Studio orders '+url].join('\n')}
}

// The ledger flags only newly paid website purchases. Never backfill old sales.
export async function notifyOwner({store,cfg,ref,clock,transport,claim}){
 const to=studioInbox(cfg)
 if(!cfg.live||!to)return
 const a=await claim(ref)
 if(a?.status!=='paid'||!a.ownerNotice||a.external)return
 const key='sale-mail:'+ref,now=clock(),lease=crypto.randomUUID()
 const acquired=await change(store,key,{},row=>{
  if(row.acceptedAt||now-row.firstAttempt>=23*3600000)return 'skip'
  if(row.until>now)return 'busy'
  row.firstAttempt??=now
  row.lease=lease
  row.until=now+15000
  return 'send'
 })
 if(acquired==='skip')return
 if(acquired==='busy')throw Error('Notification in progress')
 try{
  const r=await store.get('reg:'+ref)
  if((await claim(ref))?.status!=='paid')return
  const payload={...saleEmail(a,r),from:sender(cfg.from),to:[to]}
  const res=await transport('https://api.resend.com/emails',{method:'POST',redirect:'manual',headers:{
   Authorization:'Bearer '+cfg.emailKey,'Content-Type':'application/json','Idempotency-Key':'pshtx-host-'+ref
  },body:JSON.stringify(payload),signal:AbortSignal.timeout(7000)})
  if(!res.ok)throw Error('Owner email pending')
  await change(store,key,{},row=>{row.acceptedAt=clock();delete row.lease;delete row.until})
 }catch(error){
  await change(store,key,{},row=>{if(row.lease===lease){delete row.lease;delete row.until}})
  throw error
 }
}
