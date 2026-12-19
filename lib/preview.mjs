import {saleEmail} from './owner-sale.mjs'
import {confirmation,studioMail} from './mail.mjs'
import {passQR} from './admission.mjs'
import {initial} from './rules.mjs'
import {declaration} from './waiver.mjs'

const inbox='/tickets/email-preview'
const door='/checkin/preview'
const codes=['READY','UNSIGNED','REFUNDED','ALREADY']
const headers={'Content-Type':'text/html;charset=utf-8','X-Robots-Tag':'noindex, nofollow','Cache-Control':'private,no-store','Referrer-Policy':'no-referrer',
 'Content-Security-Policy':"default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'none'; font-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; form-action 'none'; frame-ancestors 'none'; base-uri 'none'"}
const response=html=>new Response(html,{headers})
const demoQR=state=>passQR('PS-DEMO.'+state)
const style=`<style>
 *{box-sizing:border-box}body{margin:0;color:#4f1828;background:#f5ece7;text-align:center;font:15px/1.45 Arial,sans-serif}
 nav,main{max-width:540px;margin:auto;padding:16px 12px 18px}
 nav p{margin:0 0 10px;font-size:12px;color:#743e4b}nav div{display:flex;flex-wrap:wrap;justify-content:center;gap:5px}
 a,button,label{color:#5b122c;cursor:pointer;font:600 13px/18px Arial,sans-serif;background:#fffbf6;border:1px solid #e3cbc8;border-radius:40px;padding:12px;display:inline-block;text-decoration:none}
 nav a{flex:auto;padding:11px 2px}a[aria-current],.primary{background:#571229;color:white}
 h1{font:normal 38px/1 Georgia,serif;letter-spacing:-1px;margin:14px 0}
 small{font-size:11px;letter-spacing:2px;text-transform:uppercase}
 aside{margin:12px auto 0;font:13px/1.4 Arial;color:#6c3544;overflow-wrap:anywhere}
 aside a{margin-top:10px;padding:9px 16px}
 #samples{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:14px auto}
 #samples button{border-radius:16px;padding:12px 6px 16px}#samples img{display:block;margin:0 auto 6px;width:100%;max-width:180px}
 #message{padding:18px 12px;background:#59142b;color:white;border-radius:14px;position:sticky;top:5px;z-index:2;margin-top:14px}
 #message b{display:block;font:22px/1.4 Georgia,serif}#message[data-pass="yes"]{background:#215344}
 #camera{overflow:hidden;border-radius:16px;margin:12px 0}main p{margin:10px auto 18px;text-wrap:balance}
 </style>`
const html=(title,body)=>response(`<!doctype html><html lang="en"><head><title>${title} · The Pilates Social HTX</title><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${style}</head><body><main>${body}</main></body></html>`)
async function scanner(){
 const samples=await Promise.all(codes.map(async(state,i)=>`<button data-case="${state}"><img alt="Demo QR" src="${await demoQR(state)}">${['Signed Ticket','Waiver Needed','Refunded','Already Checked In'][i]}</button>`))
 return html('Test Scanner',`<small>The Pilates Social HTX</small><h1>Test Scanner</h1>
 <p>Tap a sample to read its QR, or scan a sample from a second screen. Nothing here affects the guest list.</p>
 <button id="start" class="primary">Use Camera</button> <label>Choose Photo<input id="photo" type="file" accept="image/*" hidden></label>
 <div id="message" role="status">Ready for a sample ticket.</div><div id="camera"></div>
 <div id="samples">${samples.join('')}</div>
 <button id="reset">Reset Test</button> <a href="${inbox}">Preview Emails</a>
 <p>Checking a real ticket? Open the <a href="/checkin">Host Scanner</a> and select Verify Only.</p>
 <script src="/html5-qrcode.min.js"></script><script src="/jsQR.min.js"></script><script type="module" src="/scan-demo.js?v=1"></script>`)
}
const options=[['one','1 Ticket'],['group','3 Tickets'],['gift','Gift'],['owner','Sale'],['studio','Host'],['scanner','Scanner']]
function bar(which,mail){
 const links=options.map(([id,label])=>`<a href="${id==='scanner'?door:inbox+'?case='+id}"${id===which?' aria-current="page"':''}>${label}</a>`)
 const file=mail.attachments?.find(f=>!f.content_id)
 return `<nav><p>Email Preview · Sample Data Only</p><div>${links.join('')}</div>
 <aside><strong>The Pilates Social HTX</strong><br>${mail.subject.replaceAll('&','&amp;')}
 ${file?'<br><a href="'+inbox+'/waiver.pdf?case='+which+'">Open '+(which==='gift'?'Purchase Agreement':'Signed Waiver')+' PDF ↗</a>':''}</aside></nav>`
}
// These routes have no store, secrets, recipient or transport. Never accept a live ticket token.
export async function preview(path,url){
 if(path===door)return scanner()
 const which=options.slice(0,-1).find(([id])=>id===url.searchParams.get('case'))?.[0]||'one'
 const n=which==='group'?3:1,gift=which==='gift'
 const ids=Array.from({length:n},(_,i)=>'DEMO-'+(1001+i))
 const a={ids,eventId:initial.id,day:initial.date,at:initial.sessions[0].at,title:initial.title,qty:n,total:n*(initial.price+initial.fee),signatures:gift?{}:{[ids[0]]:{source:'checkout'}}}
 const r={name:'Jamie Lane',venue:initial.venue,address:'Houston, TX · Sample Address',signature:{name:'Jamie Lane (Sample)',declaration},waiver:initial.waiver,waiverVersion:initial.waiverVersion,consentAt:'2026-12-17T17:00:00Z'}
 const seats=ids.map((id,i)=>({id,signed:!gift&&i===0,url:inbox+'/guest?case='+which+'&seat='+(i+1)}))
 if(path===inbox+'/guest'){
  const seat=seats[Number(url.searchParams.get('seat'))-1]||seats[0]
  if(seat.signed)return html('Guest Ticket Preview',`<small>Sample Ticket · ${seat.id}</small><h1>Waiver Signed</h1><p>${a.title.replaceAll('&','&amp;')} · ${r.venue}</p>
   <img width="220" src="${await demoQR('READY')}" alt="Sample ticket QR"><p>This code works only in the test scanner.</p>
   <a href="${inbox}?case=${which}">Back to Email</a> <a href="${door}" class="primary">Test Scanner</a>`)
  return html('Guest Waiver Preview',`<small>Guest Preview · ${seat.id}</small><h1>Liability Waiver</h1>
   <p>${a.title.replaceAll('&','&amp;')} · ${initial.venue}</p><p style="text-align:left;padding:26px;background:#fffcf7;border-radius:14px">${r.waiver}</p>
   <p>On a real ticket, this guest would sign here to receive their pass. This preview collects no signatures.</p>
   <a href="${inbox}?case=${which}">Back to Email</a> <a class="primary" href="${door}">Test Scanner</a>`)
 }
 const mail=which==='owner'?saleEmail({...a,qty:2,total:2*a.total},{...r,ref:'DEMO72AC41'}):which==='studio'?studioMail('000000'):await confirmation(a,r,seats,await Promise.all(seats.map((t,i)=>demoQR(t.signed?'READY':i?'UNSIGNED.'+(i+1):'UNSIGNED'))))
 if(path.endsWith('.pdf')){
  const file=mail.attachments?.find(f=>f.content_type==='application/pdf')
  if(!file)return new Response(null,{status:404,headers})
  return new Response(Buffer.from(file.content,'base64'),{headers:{...headers,'Content-Type':'application/pdf','Content-Disposition':'inline; filename="Sample-'+file.filename+'"'}})
 }
 let page=mail.html.replace('</head>','<title>Email Preview · The Pilates Social HTX</title>'+style+'</head>').replace(/<body[^>]*>/,tag=>tag+bar(which,mail))
 for(const f of mail.attachments||[])if(f.content_id)page=page.replaceAll('cid:'+f.content_id,'data:'+f.content_type+';base64,'+f.content)
 return response(page)
}
