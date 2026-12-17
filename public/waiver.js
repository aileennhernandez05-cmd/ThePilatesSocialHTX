import {downloadCopy} from './waiver-copy.js?v=1'
const $=id=>document.getElementById(id)
const token=location.hash.slice(1)
const key='waiver:'+token.slice(-32)
let terms,device=crypto.randomUUID()
try{
 device=sessionStorage.getItem(key)||device
 sessionStorage.setItem(key,device)
}catch{ /* Downloads still work in the current page. */ }
const form=$('sign'),input=$('attendee'),agree=$('consent')
async function request(action,data={}){
 const r=await fetch('/api/attendee',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,device,action,...data}),signal:AbortSignal.timeout(18000)})
 const result=await r.json()
 if(!r.ok)throw Object.assign(Error(result.error||'Please try again.'),{code:r.status})
 return result
}
function show(data){
 $('message').hidden=true
 $('problem').textContent=''
 $('event').hidden=false
 $('name').textContent=data.title
 $('when').textContent=data.date+' · '+data.time
 $('place').textContent=[data.venue,data.address].filter(Boolean).join(' · ')
 $('number').textContent=data.id
 if(data.signed){
  form.reset()
  form.hidden=true
  $('ready').hidden=false
  $('title').innerHTML='Your <em>Ticket</em>'
  $('pass').src=data.qr
  $('download').hidden=!data.canDownload
  window.scrollTo(0,0)
 }else{
  terms={id:data.id,agreement:data.agreement}
  $('agreement').textContent=data.waiver
  $('consentText').textContent=data.declaration
  $('version').textContent='Version '+data.waiverVersion
  form.hidden=false
 }
}
function failed(e){
 $('message').hidden=true
 $('problem').textContent=e.code?e.message:'We couldn’t confirm your ticket. Check your connection and reopen it.'
 $('retry').hidden=e.code===400
}
input.oninput=()=>{agree.checked=false;input.setCustomValidity('')}
form.onsubmit=async e=>{
 e.preventDefault()
 const name=input.value.trim()
 if(!/\p{L}/u.test(name)){input.setCustomValidity('Enter your full name.');input.reportValidity();return}
 const button=form.querySelector('button')
 if(button.disabled||!agree.checked)return
 button.disabled=input.disabled=agree.disabled=true
 button.textContent='Saving signature…'
 $('retry').hidden=true
 try{show(await request('sign',{...terms,name,consent:true}))}
 catch(e){failed(e)}
 finally{button.disabled=input.disabled=agree.disabled=false;button.textContent='Sign & view ticket'}
}
$('download').onclick=async()=>{
 $('download').disabled=true
 try{downloadCopy(await request('copy'))}catch(e){failed(e)}
 finally{$('download').disabled=false}
}
$('retry').onclick=()=>location.reload()
addEventListener('hashchange',()=>location.reload())
addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
if(/^[RS][a-f0-9]{32}\.\d{1,2}\.[a-f0-9]{64}$/.test(token))request('open').then(show).catch(failed)
else $('message').textContent='Open the private link for your ticket, or ask a host for your waiver at check-in.'
