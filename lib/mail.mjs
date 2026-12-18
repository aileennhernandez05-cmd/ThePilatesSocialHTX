import {initial,eventTitle} from './rules.mjs'
import {schedule} from './admission.mjs'
import {waiverPDF} from './waiver.mjs'
import {skyline} from './mail-art.mjs'

const brand='The Pilates Social HTX'
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
export function sender(value){
 const address=String(value||'').trim().match(/^(?:[^<>\r\n]*<([^<>\s]+)>|([^<>\s]+))$/)
 if(!address)throw Error('Check the sender mailbox.')
 return brand+' <'+(address[1]||address[2])+'>'
}
const night=a=>a.eventId===initial.id&&a.day===initial.date
const serif='Georgia,Times New Roman,serif'
const label='font:600 11px/17px Arial,sans-serif;letter-spacing:2px;text-transform:uppercase;color:#80344b'
const heading='font:normal 27px/32px '+serif+';letter-spacing:-.6px;margin:0;color:#57132b'
const row=(content,style='',theme='mail-section')=>`<tr><td class="${theme}" align="center" style="${style}">${content}</td></tr>`
const wordmark=`<div style="font:italic 30px/34px ${serif};color:#fff2e9">The Pilates Social</div><div style="font:10px Arial;letter-spacing:5px;margin-top:8px;color:#ffe1de">HOUSTON &nbsp; TX</div>`
// The lettering remains live even when an inbox recompresses or hides photos.
// Keep a solid background for clients with no support for inline background images.
function nightHeader(title){
 const [lead,rest]=title.split(/ (.+)/)
 const display=rest?esc(lead)+'<br>'+esc(rest):esc(lead)
 return `<tr><td class="mail-sky" align="center" valign="middle" bgcolor="#1c101b" background="cid:skyline" style="background-color:#1c101b;background-image:url('cid:skyline');background-size:cover;background-position:center 74%;background-repeat:no-repeat;text-align:center;padding:22px 8px 30px">
 <div style="font:500 10px/15px Arial,sans-serif;letter-spacing:3px;color:#fff2eb;text-transform:uppercase;margin:0 0 17px">The Pilates Social HTX</div>
 <table role="presentation" align="center" cellpadding="0" cellspacing="0" style="margin:auto;transform:rotate(-5deg)"><tr>
 <td aria-hidden="true" valign="middle" style="font:24px Georgia,serif;color:#ff9dad;padding:13px 3px 0 0">✦</td>
 <td align="center"><h1 style="margin:0 auto;font:italic 700 54px/51px Georgia,'Times New Roman',serif;letter-spacing:-2.5px;word-spacing:2px;color:#ff98aa;text-align:center;text-shadow:0 3px #831332,0 4px 8px #180415;word-break:normal;overflow-wrap:normal">${display}</h1></td>
 <td aria-hidden="true" valign="top" style="font:20px Georgia,serif;color:#ff9dad;padding:4px 0 0 3px">✦</td>
 </tr></table></td></tr>`
}
function venueLines(a){
 const venue=String(a.venue??'').trim()
 const address=String(a.address??'').trim()
 if(!venue||!address)return {venue,address}
 // Strip a repeated venue prefix only at a delimiter. Preserve unit and floor details.
 const prefix=address.slice(0,venue.length)
 const tail=address.slice(venue.length)
 if(prefix.toLowerCase()===venue.toLowerCase()&&(!tail||/^\s*[,·|–—\n]/.test(tail))){
  return {venue,address:tail.replace(/^[\s,·|–—]+/,'')}
 }
 return {venue,address}
}
function envelope(preheader,content,artTitle=''){
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">${artTitle?`<meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark">
 <style>
 @media only screen and (max-width:360px){.mail-sky h1{font-size:46px!important;line-height:44px!important}}
 @media (prefers-color-scheme:dark){
  .mail-surface{background-color:#130e13!important}
  .mail-card,.mail-card td.mail-section{background-color:#22151e!important;color:#fcece9!important}
  .mail-card td.mail-tint{background-color:#341c29!important;color:#fcece9!important;border-color:#623849!important}
  .mail-section h1,.mail-section h2,.mail-tint h2,.mail-section div,.mail-tint div,.mail-section a.ticket-link,.mail-section p,.mail-tint p{color:#ffd5df!important}
 }
 </style>`:'<meta name="color-scheme" content="light">'}</head>
 <body class="mail-surface" style="margin:0;background:#f5ece7;color:#40242b;font:15px/23px Arial,sans-serif">
 <div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${esc(preheader)}</div>
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="mail-surface" style="background:#f5ece7"><tr><td align="center">
 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="mail-card" style="table-layout:fixed;max-width:540px;background:#fffcf7;color:#40242b;font:15px/23px Arial,sans-serif;overflow-wrap:anywhere">
 ${artTitle?nightHeader(artTitle):row(wordmark,'background:#59142b;padding:30px 15px','mail-brand')}
 ${content}
 ${row(brand+' &nbsp; · &nbsp; Houston, Texas','background:#53122c;color:#fff2ec;font:12px/19px Arial,sans-serif;letter-spacing:.7px;padding:19px 10px','mail-brand')}
 </table></td></tr></table></body></html>`
}
export function studioMail(code){
 const note='Only enter it on the device where you just chose a PIN. Never share this code. Ignore this email if you did not request it.'
 const text='Your Pilates Social Studio code is '+code+'. It expires in 5 minutes. '+note
 const html=envelope('Confirm your sign-in to the host dashboard.',row(`<div style="${label}">Host Dashboard</div><h1 style="${heading};margin-top:10px">Verify Your Device</h1>
 <div style="background:#fae9e5;font:36px/48px ${serif};color:#59142b;letter-spacing:6px;padding:15px;margin:24px 0">${esc(code)}</div>
 <strong>This code expires in 5 minutes.</strong><p style="margin:10px 0 0">${note}</p>`,'padding:38px 24px'))
 return {subject:brand+' · Verify Your Device',text,html}
}

// Use the same renderer for delivery, resends and the synthetic preview.
export async function confirmation(a,r,seats,png){
 const {date,time}=schedule(a),title=eventTitle(a),art=night(a)&&title===initial.title
 const {venue,address}=venueLines(r)
 const event=title
 const count=seats.length,paid='$'+(a.total/100).toFixed(2)
 const summary=count+(count===1?' Ticket':' Tickets')+' · '+paid+' Paid'+(a.refunded?' · $'+(a.refunded/100).toFixed(2)+' Refunded':'')
 const pending=seats.filter(t=>!t.signed).length
 const participant=!!r.signature&&seats[0]?.id===a.ids[0]&&a.signatures?.[a.ids[0]]?.source==='checkout'
 const attachments=png.map((data,i)=>({filename:'ticket-'+(i+1)+'.png',content:data.split(',')[1],content_id:'qr'+i,content_type:'image/png'}))
 if(art)attachments.push({filename:'pilates-and-rnb.jpg',content_id:'skyline',content:skyline,content_type:'image/jpeg'})
 let copy='',attachment='',signedBy='',fallback=''
 if(r.signature){
  const file=participant?'Pilates-Social-Waiver':'Pilates-Social-Purchase'
  signedBy=(participant?'Signed by ':'Purchased by ')+r.signature.name+' · '+new Date(r.consentAt).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'America/Chicago'})
  try{
   const content=await waiverPDF({...a,title,ids:[a.ids[0]]},{...r,orderOnly:!participant},date,time)
   attachment='PDF'
   attachments.push({filename:file+'.pdf',content,content_type:'application/pdf'})
  }catch{
   // Preserve the original agreement and Unicode signature if the PDF font cannot render them.
   fallback=[brand,event,date,time,participant?a.ids[0]:'Purchase agreement only',r.waiver,r.signature.declaration,r.signature.name,r.consentAt,r.waiverVersion].join('\n\n')
   attachment='text'
   attachments.push({filename:file+'.txt',content:Buffer.from(fallback).toString('base64'),content_type:'text/plain'})
  }
  copy=participant?'Your signed liability waiver is attached as a '+(attachment==='PDF'?'PDF.':'text file.'):'Your purchase agreement is attached. Each guest signs their own waiver.'
 }
 const action=pending?(count===1?'Send the ticket link below to the guest attending class. They must sign before entry.':'Send each guest only their own ticket link. Each guest must sign before entry.'):''
 const status=participant?'Signed · Ticket 1':pending?'Signature Required':'Signatures Complete'
 const waiver=`<div style="${label}">${status}</div>
 <h2 style="${heading};margin:6px 0 10px">Liability Waiver</h2>
 ${copy?'<div>'+esc(copy)+'</div>':''}${signedBy?'<div style="font:13px/20px Arial,sans-serif;color:#764457;margin-top:5px">'+esc(signedBy)+'</div>':''}
 ${action?'<p style="margin:12px 0 0">'+action+'</p>':''}
 ${fallback?'<p style="white-space:pre-wrap;text-align:left">'+esc(fallback)+'</p>':''}`
 const bring='Bring your own mat if you have one. If not, we have a few you can borrow.'
 const intro=`<div style="${label}">Reservation Confirmed</div>
 ${art?'':'<h1 style="'+heading+';font-size:31px;line-height:37px;margin:9px 0 14px">'+esc(title)+'</h1>'}
 ${art?'<div style="font:normal 24px/30px Georgia,serif;letter-spacing:-.45px;color:#57132b;margin:10px 0 4px">'+date+'</div>':'<strong>'+date+'</strong><br>'}
 <strong>${time}${venue?' &nbsp; · &nbsp; '+esc(venue):''}</strong>
 ${address?'<div style="font-size:14px;line-height:21px;margin-top:3px">'+esc(address)+'</div>':''}
 <div style="color:#794051;margin-top:12px;font-size:14px">${summary}</div>`
 const tickets=seats.map(({id,signed,url},i)=>{
  const cta=signed?'<a class="ticket-link" href="'+esc(url)+'" style="display:inline-block;text-decoration:underline;color:#752c42;font:14px/22px Arial,sans-serif;padding:4px">Open Ticket '+(i+1)+'</a>':'<a href="'+esc(url)+'" style="display:inline-block;background:#5b122c;color:#fff8ee;border-radius:40px;text-decoration:none;font:bold 14px/20px Arial,sans-serif;padding:14px 21px;margin:12px 0 4px">Sign Waiver &amp; View Ticket '+(i+1)+'</a>'
  return row(`<div style="${label}">Ticket ${i+1} of ${count}</div>
  <h2 style="${heading};margin:6px 0">${signed?'Waiver Signed':'Waiver Required'}</h2>${cta}
  <img alt="Ticket ${i+1} QR Code" src="cid:qr${i}" width="184" height="184" style="display:block;margin:14px auto 8px">
  <div style="font:13px/22px Courier New,monospace;letter-spacing:1px;color:#69203a">${esc(id)}</div>
  <div style="font-size:14px;margin-top:5px">Show this QR at check-in${signed?'':' after signing'}.</div>`,'padding:27px 16px;border-bottom:1px dashed #d7b6b4')
 }).join('')
 const terms=participant&&!fallback?row(`<div style="${label}">Signed Agreement</div>
  <p style="margin:12px 0;white-space:pre-wrap">${esc(r.waiver)}</p>
  <p style="margin:10px 0">${esc(r.signature.declaration)}</p>
  <div style="font:italic 22px/28px ${serif};color:#59142b;margin-top:16px">${esc(r.signature.name)}</div>
  <div style="font-size:12px;margin-top:4px">${esc(a.ids[0])} · ${esc(r.waiverVersion)}</div>`,'font:14px/21px Arial,sans-serif;padding:24px;text-align:left;color:#623948;background:#fcf2eb','mail-tint'):''
 const footer=`<h2 style="${heading}">Before You Arrive</h2><p style="margin:12px 0 8px">${bring}</p>
 <p style="margin:0 0 20px;font-size:13px">Keep your codes and the venue address private.<br>Need help? Reply to this email.</p>
 <div style="font:italic 26px/32px ${serif};color:#59142b">Aileen &amp; Analie</div><div style="${label};margin-top:5px">Your Hosts</div>`
 const html=envelope(summary+' · '+(action||copy),row(intro,'padding:26px 15px')+row(waiver,'padding:23px 20px;background:#fae9e5;border-top:1px solid #efd3cf;border-bottom:1px solid #efd3cf','mail-tint')+tickets+terms+row(footer,'padding:30px 24px'),art?title:'')
 const text=[brand,event,'Reservation Confirmed',date+' · '+time,venue,address,summary,'Liability Waiver',status,copy,signedBy,action,fallback,
 ...seats.map(({id,signed,url},i)=>'Ticket '+(i+1)+' of '+count+' · '+id+' · '+(signed?'Waiver Signed':'Sign Waiver & View Ticket')+'\n'+url),
 'Show one QR per person at check-in.',...(terms?['Signed Agreement',r.waiver,r.signature.declaration,signedBy,a.ids[0],r.waiverVersion]:[]),'Before You Arrive',bring,'Keep your codes and the venue address private. Reply to this email for help.','Aileen & Analie · Your Hosts'].filter(Boolean).join('\n\n')
 return {subject:event+' · '+(participant?'Your ':'Guest ')+(count===1?'Ticket & Waiver':'Tickets & Waivers'),html,text,attachments}
}
