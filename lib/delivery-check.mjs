// Single, expiring release check. The commitment fixes both the authorization
// and its sole destination. It grants no Studio, order, or check-in privileges.
import {hash,same} from './core.mjs'
import {initial} from './rules.mjs'
import {confirmation,sender} from './mail.mjs'
import {passQR} from './admission.mjs'
import {declaration} from './waiver.mjs'

const commitment='f811489c43e1aa304883cda4894da92480662d2cc38e6c7a578376ff31855d29'
const job='verify-delivery-v1-'+commitment.slice(0,24)
const until=Date.parse('2026-12-17T23:00:00Z')
const headers={
 'Content-Type':'text/html;charset=utf-8','X-Robots-Tag':'noindex, nofollow','Cache-Control':'private, no-store',
 'Referrer-Policy':'same-origin','X-Content-Type-Options':'nosniff',
 'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; style-src 'unsafe-inline'"
}
const page=(body,status=200)=>new Response(`<!doctype html><html lang="en"><head><title>Confirm Test Delivery · The Pilates Social HTX</title><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{max-width:26rem;margin:11vh auto;padding:1.4rem;color:#58142a;background:#fff9f5;font:16px/1.6 Arial}h1{font:normal 34px Georgia}input,button{display:block;width:100%;box-sizing:border-box;font:inherit;padding:12px;border:1px solid #bd9998;border-radius:14px;margin:5px 0 22px}button{background:#59142b;color:white;cursor:pointer}</style></head>
<body><h1>Confirm Test Delivery</h1>${body}</body></html>`,{status,headers})
const form=`<p>One Pilates &amp; R&amp;B sample confirmation, demo QR and sample waiver PDF. No purchase, charge or admission. Only the approved recipient can receive it.</p>
<form method="post" autocomplete="off">
<label>Approved email<input name="recipient" type="email" required maxlength="160" autocomplete="off"></label>
<label>Single-use delivery code<input name="code" autocomplete="off" required type="password" minlength="48" maxlength="48"></label>
<button>Send One Test Confirmation</button></form>`
export async function deliveryCheck(req,cfg,store,transport,now){
 if(!cfg.live||now>=until||now<Date.parse('2026-12-17T21:45:00Z')||new URL(req.url).search)return page('Unavailable.',404)
 if(req.method==='GET')return page(form)
 const reject=()=>page('Unavailable.',403)
 if(req.method!=='POST'||req.headers.get('origin')!==cfg.site)return page('Please submit the form from the Pilates Social website.',403)
 if(req.headers.get('sec-fetch-site')!=='same-origin')return page('Same-site form submission required.',403)
 if(req.headers.get('content-type')!=='application/x-www-form-urlencoded'||!(Number(req.headers.get('content-length'))>0&&Number(req.headers.get('content-length'))<=512))return page('Invalid form format.',403)
 const data=new URLSearchParams(await req.text())
 const to=data.get('recipient')||'',code=data.get('code')||''
 if([...data].length!==2||!/^[a-f0-9]{48}$/.test(code)||!same(hash('verify-delivery-v1\n'+code+'\n'+to),commitment))return reject()
 if(!cfg.emailKey||!cfg.reply||!cfg.from||!/@(?:[a-z0-9-]+\.)*pilatessocialhtx\.com>$/i.test(sender(cfg.from)))return page('Sender configuration is incomplete.')
 // Only static example data. This check has no Square calls and never reads
 // the calendar, a booking, a real waiver, a ticket, or any customer information.
 const id='DEMO-1001',a={ids:[id],eventId:initial.id,day:initial.date,at:initial.sessions[0].at,title:initial.title,qty:1,total:initial.price+initial.fee,signatures:{[id]:{source:'checkout'}}}
 const r={name:'Jamie Lane',venue:initial.venue,address:'Houston, TX · Sample Address',signature:{name:'Jamie Lane (Sample)',declaration},waiver:initial.waiver,waiverVersion:initial.waiverVersion,consentAt:'2026-12-17T17:00:00Z'}
 const seats=[{id,signed:true,url:cfg.site+'/tickets/email-preview/guest?case=one&seat=1'}]
 const mail=await confirmation(a,r,seats,[await passQR('PS-DEMO.READY')])
 if(!mail.attachments.some(f=>f.content_type==='application/pdf'))return page('Sample PDF unavailable.')
 const notice='Test only · No charge or admission'
 mail.html=mail.html.replace(/(<body[^>]*>)/,'$1<div style="padding:10px;text-align:center;font:13px Arial,sans-serif;background:#f5ece7;color:#59142b">'+notice+'</div>')
 mail.text=notice+'\n\n'+mail.text
 const once=await store.setJSON('diagnostic:'+job,{attemptedAt:now},{onlyIfNew:true})
 if(!once.modified)return page('This release check has already been attempted.')
 try{
  const result=await transport('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+cfg.emailKey,'Content-Type':'application/json','Idempotency-Key':job},body:JSON.stringify({...mail,from:sender(cfg.from),reply_to:cfg.reply,to:[to]}),signal:AbortSignal.timeout(9000)})
  if(!result.ok)return page('The provider returned HTTP '+result.status+'.')
  const {id:accepted}=await result.json()
  if(accepted)return page('Test accepted by the email provider. Check the approved inbox.')
 }catch{}
 return page('Acceptance could not be confirmed. Check the approved inbox before taking further action.')
}
