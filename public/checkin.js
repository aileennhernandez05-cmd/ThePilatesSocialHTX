import {photoCode} from './scan-file.js'
const $=id=>document.getElementById(id)
let pin='',guests=[],scanner,busy=false,epoch=0,lastCode=null,lastSeen=0,refreshId=0
let studio=false,timer,syncing=false,pending=null
const active=()=>studio||!!pin
async function call(data={}){
 const version=epoch
 const res=await fetch(studio?'/api/admin/checkin':'/api/checkin',{
  method:'POST',cache:'no-store',credentials:'same-origin',
  headers:{'Content-Type':'application/json',...(studio?{'X-Studio':'1'}:{})},
  body:JSON.stringify(studio?data:{pin,...data})
 })
 if(version!==epoch)throw Error('Locked')
 if(studio&&[401,403].includes(res.status)){
  lock()
  message('Dashboard locked','Sign in again or use the door PIN.','attention')
  throw Error('Dashboard locked')
 }
 if(!res.ok)throw Error(res.status===403?'Check your PIN.':res.status===429?'Too many attempts. Try later.':'Unable to reach check-in.')
 return res.json()
}
function signedTime(time){
 const [hour,minute]=time.split(':')
 return (+hour%12||12)+':'+minute+(+hour<12?' AM':' PM')
}
function detailFor(g){
 if(g.external)return 'Square '+(g.receipt?'#'+g.receipt:'')+' · Guest '+g.seat+' of '+g.quantity
 return g.id+(g.quantity>1?' · Ticket '+g.seat+' of '+g.quantity:'')
}
function groupTickets(rows){
 // Group by opaque order reference. Two orders with the same buyer stay separate.
 const groups=new Map()
 for(const g of rows){
  const ref=g.code.split('.')[1]
  if(!groups.has(ref))groups.set(ref,[])
  groups.get(ref).push(g)
 }
 for(const order of groups.values())order.forEach((g,i)=>{
  if(!g.external){g.seat=i+1;g.quantity=order.length}
  g.checked=order.filter(t=>t.in).length
 })
 return rows
}
function shortDate(day){
 return day?new Date(day+'T12:00:00Z').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric',timeZone:'UTC'}):''
}
function stamp(ms){
 return ms?new Date(ms).toLocaleString('en-US',{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'America/Chicago'})+' CT':''
}
function render(){
 const q=$('search').value.trim().replace(/^#/,'').toLowerCase()
 $('rows').replaceChildren()
 const count=guests.filter(g=>g.in).length
 $('attendance').textContent=count+' of '+guests.length+' checked in'
 for(const g of guests.filter(v=>(v.name+' '+(v.buyer||'')+' '+v.id+' '+(v.receipt||'')).toLowerCase().includes(q))){
  const button=document.createElement('button')
  const who=document.createElement('strong'),line=document.createElement('small'),action=document.createElement('span')
  who.textContent=g.name
  line.textContent=detailFor(g)+' · '+signedTime(g.time)
  if(g.buyer&&g.buyer!==g.name)line.textContent+=' · Booked by '+g.buyer
  if(g.in&&g.enteredAt)line.textContent+=' · '+stamp(g.enteredAt)+' · Tap to undo'
  else if(g.correctedAt)line.textContent+=' · Entry undone'
  else if(g.signed)line.textContent+=' · Signed'
  action.textContent=$('inspect').checked?'Verify':g.in?'Checked in':g.signed?'Check in':'Get waiver'
  button.classList.toggle('entered',g.in)
  button.disabled=busy
  button.append(who,action,line)
  button.onclick=()=>reviewTicket(g.code,'list',$('inspect').checked,g)
  $('rows').append(button)
 }
 if(!$('rows').children.length)$('rows').textContent=q?'No matching guests.':'No paid tickets yet.'
}
async function refresh(background=false){
 const version=epoch
 const id=++refreshId
 const data=await call()
 if(version!==epoch||id!==refreshId||background&&busy)return
 const next=groupTickets(data.guests)
 if(background&&JSON.stringify(next)===JSON.stringify(guests))return
 guests=next
 $('eventInfo').textContent=[data.title,shortDate(data.day)].filter(Boolean).join(' · ')
 $('lock').hidden=false
 $('access').hidden=true
 $('guestList').hidden=false
 $('dashboard').hidden=!studio
 $('lock').setAttribute('aria-label',studio?'Lock dashboard and scanner':'Lock scanner')
 render()
}
// Keep both phones current without replacing a host's in-progress scan.
async function sync(){
 if(!active()||busy||syncing||pending||document.hidden||$('guestList').hidden)return
 const version=epoch
 syncing=true
 try{await refresh(true)}
 catch{if(epoch===version&&!busy)message('Guest list may be out of date','Refresh before manual entry.','attention')}
 finally{syncing=false}
}
document.addEventListener('visibilitychange',sync)
function message(title,detail='',state='notice'){
 const result=$('result')
 result.dataset.state=state
 const headline=document.createElement('strong')
 headline.textContent=title
 result.replaceChildren(headline)
 if(detail){
  const extra=document.createElement('span')
  extra.textContent=detail
  result.append(extra)
 }
}
function error(e){message(e.message,'','attention')}
function outcome(r,stale=false,refreshing=false){
 const guest=guests.find(g=>g.id===r.id)
 const label={date:'Check the event date and try again',confirm:'Refresh before confirming attendance',changed:'Attendance changed · Check the guest list',ready:'Valid · No entry recorded',released:'Ticket released · No entry',refunded:'Refunded · No entry',review:'Payment under review · No entry',signed:'Signed · Confirm entry in the guest list',waiver:'Signature needed',verify:'Verify the Square receipt in the guest list',ok:'Welcome',undone:'Entry undone',already:'Already checked in',notfound:'No active ticket'}[r.result]
 const title=label+(r.name?' · '+r.name:'')
 const count=guest&&guest.quantity>1&&!stale&&!refreshing?' · '+guest.checked+' of '+guest.quantity+' checked in':''
 const info=(guest?detailFor(guest)+count:r.id||'')+(r.result==='already'?' · Tap the guest to undo':'')
 message(title,info+(r.enteredAt?' · '+stamp(r.enteredAt):'')+(stale?' · Refresh the guest list.':''),r.result==='ok'?'ok':r.result==='undone'?'notice':'attention')
}
function displayWaiver(r){
 const sheet=$('waiverSheet')
 $('waiverTicket').textContent=r.id
 $('signCode').src=r.qr
 $('sendWaiver').textContent='Share private link'
 $('sendWaiver').onclick=async()=>{
  try{
   if(navigator.share)await navigator.share({title:'Your Pilates Social waiver',url:r.url})
   else{
    await navigator.clipboard.writeText(r.url)
    $('sendWaiver').textContent='Link copied'
   }
  }catch(e){if(e.name!=='AbortError')window.prompt('Copy private link',r.url)}
 }
 sheet.showModal()
}
function clearWaiver(){
 $('signCode').removeAttribute('src')
 $('sendWaiver').onclick=null
 $('waiverTicket').textContent=''
}
$('waiverSheet').onclose=()=>{
 clearWaiver()
 lastCode=null
 if(active())refresh().catch(error)
}
// Both camera and manual entry start with a read. Only the confirmation
// sheet can submit an arrival. A photo or Verify only never opens that sheet.
function ask(r,id,via,undo){
 const offDate=r.day!==r.local.slice(0,10)&&!undo
 const early=!offDate&&!undo&&r.local<r.day+'T'+r.time
 const restricted=offDate&&!studio
 const external=r.result==='verify'
 $('entryType').textContent=undo?'Correct attendance':offDate?'Outside event date':early?'Early arrival':'Confirm arrival'
 $('entryHeading').textContent=r.name||r.id
 $('entryDetail').textContent=shortDate(r.day)+' · '+signedTime(r.time)+' CT · '+r.id
 $('entryHint').textContent=undo?'Checked in'+(r.enteredAt?' '+stamp(r.enteredAt):'')+'. Undo to let this guest check in again. Their ticket and waiver stay valid.':
  restricted?'Verification only today. A host can confirm an exception through Studio.':
  (offDate?'Today is '+shortDate(r.local.slice(0,10))+' in Houston. ':early?'Class hasn’t started yet. ':'')+
  (external?'Check the Square receipt first. ':'')+'Is this guest here in person?'
 $('exception').hidden=!offDate||restricted
 $('override').checked=false
 $('mark').hidden=restricted
 $('mark').disabled=offDate
 $('mark').textContent=undo?'Undo check-in':external?'Receipt verified · Guest is here':'Confirm arrival'
 $('dismiss').textContent=restricted?'Close':'Cancel'
 pending={id,via,undo,verified:external,version:r.version,confirm:undo?'undo':'present',
  ...(offDate?{overrideDay:r.local.slice(0,10)}:{})}
 $('result').textContent=''
 $('confirmEntry').showModal()
}
$('override').onchange=()=>{$('mark').disabled=!$('override').checked}
function dismissEntry(){
 pending=null
 lastCode=null
 $('confirmEntry').close()
}
$('dismiss').onclick=dismissEntry
$('confirmEntry').oncancel=e=>{e.preventDefault();dismissEntry()}
$('mark').onclick=()=>{
 if(!pending||busy||$('mark').disabled||$('mark').hidden||!active())return
 const intent=pending
 pending=null
 $('confirmEntry').close()
 run(async()=>call(intent))
}
async function run(operation){
 if(busy||pending||!active())return
 const version=epoch
 busy=true
 refreshId++
 $('refresh').disabled=true
 $('rows').inert=true
 message('Checking ticket…')
 try{
  const r=await operation(version)
  if(epoch!==version||!r)return
  if(r.result==='waiver'&&r.qr){
   await stop().catch(()=>{})
   if(epoch!==version)return
   displayWaiver(r)
  }
  outcome(r,false,true)
  try{
   await refresh()
   if(epoch===version)outcome(r)
  }catch{if(epoch===version)outcome(r,true)}
 }catch(e){if(epoch===version){lastCode=null;error(e)}}
 finally{
  if(epoch===version){
   busy=false
   $('refresh').disabled=false
   $('rows').inert=false
   render()
  }
 }
}
function reviewTicket(id,via,inspect,expected){
 if(!id)return
 return run(async version=>{
  const r=await call({id,inspect:true})
  if(version!==epoch||inspect)return r
  if(r.result==='waiver')return call({id,waiverOnly:true})
  if(r.result==='already'&&via==='scan')return r
  if(!['already','ready','verify'].includes(r.result))return r
  if(expected&&expected.version!==r.version)return {...r,result:'changed'}
  await stop().catch(()=>{})
  if(version===epoch)ask(r,id,via,r.result==='already')
 })
}
function onCode(text){
 if(pending)return
 if(!/^PS2\.[RS][0-9a-f]{32}\.[0-9a-f]{40}$/.test(text)){
  if(!busy&&active()&&!$('waiverSheet').open)message('No active ticket','Check the guest list by name or receipt.','attention')
  return
 }
 const now=performance.now()
 if(text===lastCode&&now-lastSeen<1350){lastSeen=now;return}
 if(busy||!active()||$('waiverSheet').open)return
 lastCode=text;lastSeen=now
 reviewTicket(text,'scan',$('inspect').checked)
}
function mode(){
 $('toggle').textContent=$('inspect').checked?'Scan to verify':'Scan Ticket'
 $('modeHint').textContent=$('inspect').checked?'Verify Only · No entries or changes.':'Confirm arrival after scanning.'
 render()
}
$('inspect').onchange=async()=>{
 await stop().catch(()=>{})
 mode()
}
$('pick').onclick=()=>$('photo').click()
$('photo').onchange=async()=>{
 const version=epoch
 if(!active()||busy)return
 await stop().catch(()=>{})
 try{
  const value=await photoCode($('photo'))
  if(!active()||version!==epoch)return
  if(!/^PS2\.[RS][0-9a-f]{32}\.[0-9a-f]{40}$/.test(value))return message('Unrecognized ticket','Look up the name or receipt in the guest list.','attention')
  await reviewTicket(value,'photo',true)
 }catch(e){if(epoch===version)error(e)}
}
async function openList(fromDashboard){
 const version=++epoch
 studio=fromDashboard
 pin=studio?'':$('pin').value
 $('pin').value=''
 $('access').hidden=true
 message('Opening guest list…')
 try{
  await refresh()
  if(version!==epoch)return
  $('result').textContent=''
  timer=setInterval(sync,15000)
 }catch(e){
  if(version!==epoch)return
  lock()
  error(e)
 }
}
$('login').onsubmit=e=>{e.preventDefault();openList(false)}
$('refresh').onclick=async()=>{
 const version=epoch
 try{await refresh();if(version===epoch&&!busy)$('result').textContent=''}
 catch(e){if(version===epoch)error(e)}
}
$('search').oninput=render
// On a missed frame, retry with a different reader locally. Only a decoded
// ticket string goes to check-in. Never store or upload a camera image.
let lastFrame=0,frame
function readFrame(){
 if(!active()||!scanner||busy||!window.jsQR||performance.now()-lastFrame<280)return
 const video=$('camera').querySelector('video')
 if(!video||video.readyState<2||!video.videoWidth)return
 lastFrame=performance.now()
 const scale=Math.min(1,800/Math.max(video.videoWidth,video.videoHeight))
 const w=Math.round(video.videoWidth*scale),h=Math.round(video.videoHeight*scale)
 try{
  frame??=document.createElement('canvas')
  if(frame.width!==w||frame.height!==h){frame.width=w;frame.height=h}
  const ctx=frame.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(video,0,0,w,h)
  const code=window.jsQR(ctx.getImageData(0,0,w,h).data,w,h,{inversionAttempts:'dontInvert'})
  if(code)onCode(code.data)
 }catch{ /* The primary scanner remains active. */ }
}
async function stop(){
 const current=scanner
 scanner=null;lastCode=null
 if(frame){frame.width=0;frame=null}
 if(current?.isScanning)await current.stop()
 $('toggle').textContent=$('inspect').checked?'Scan to verify':'Scan Ticket'
}
$('toggle').onclick=async()=>{
 if(scanner)return stop()
 try{
  const camera=scanner=new Html5Qrcode('camera')
  await camera.start({facingMode:'environment'},{fps:7},text=>{if(scanner===camera)onCode(text)},readFrame)
  if(scanner!==camera||!active()){await camera.stop();return}
  $('toggle').textContent='Stop Camera'
 }catch{await stop();error(Error('Use the guest list or allow camera access.'))}
}
function lock(){
 epoch++;busy=false;lastCode=null;studio=false;clearInterval(timer)
 $('refresh').disabled=false
 $('rows').inert=false
 pin='';guests=[];pending=null
 $('confirmEntry').close()
 for(const key of ['entryHeading','entryHint','entryDetail','eventInfo'])$(key).textContent=''
 $('lock').hidden=true
 $('dashboard').hidden=true
 $('tools').open=false
 $('waiverSheet').close();clearWaiver()
 $('search').value=''
 $('photo').value=''
 $('inspect').checked=false
 mode()
 $('result').textContent=''
 $('guestList').hidden=true
 $('access').hidden=false
 render();stop().catch(()=>{})
}
$('lock').onclick=async()=>{
 const closeSession=studio
 lock()
 if(!closeSession)return
 const version=epoch
 $('access').hidden=true
 try{
  const res=await fetch('/api/admin/session',{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'1'},body:JSON.stringify({action:'lock'}),keepalive:true})
  if(!res.ok)throw Error()
  if(version===epoch)message('Dashboard locked')
 }catch{if(version===epoch)message('Scanner closed','Dashboard could still be open. Reconnect and lock it before sharing this phone.','attention')}
 finally{if(version===epoch)$('access').hidden=false}
}
addEventListener('pagehide',lock)
// This fragment only chooses a sign-in method. The server validates every request.
if(location.hash==='#studio'){
 history.replaceState(null,'',location.pathname)
 openList(true)
}
