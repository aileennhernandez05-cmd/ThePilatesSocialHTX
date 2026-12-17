const $=id=>document.getElementById(id)
let pin='',guests=[],scanner,busy=false,epoch=0,lastCode=null,lastSeen=0,refreshId=0
let studio=false,timer,syncing=false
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
function render(){
 const q=$('search').value.trim().replace(/^#/,'').toLowerCase()
 $('rows').replaceChildren()
 for(const g of guests.filter(v=>(v.name+' '+v.id+' '+(v.receipt||'')).toLowerCase().includes(q))){
  const button=document.createElement('button')
  const who=document.createElement('strong'),line=document.createElement('small'),action=document.createElement('span')
  who.textContent=g.name
  line.textContent=detailFor(g)+' · '+signedTime(g.time)
  action.textContent=g.in?'Undo entry':'Check in'
  button.classList.toggle('entered',g.in)
  button.disabled=busy
  button.append(who,action,line)
  button.onclick=()=>{
   const warning=g.external&&!g.in?'Check the Square receipt and confirm the waiver is complete.\n\n':''
   if(confirm(warning+action.textContent+' · '+g.name+' · '+line.textContent+'?'))scan(g.code,g.in,g.external)
  }
  $('rows').append(button)
 }
}
async function refresh(background=false){
 const version=epoch
 const id=++refreshId
 const data=await call()
 if(version!==epoch||id!==refreshId||background&&busy)return
 const next=groupTickets(data.guests)
 if(background&&JSON.stringify(next)===JSON.stringify(guests))return
 guests=next
 $('access').hidden=true
 $('guestList').hidden=false
 $('dashboard').hidden=!studio
 $('lock').textContent=studio?'Lock dashboard and scanner':'Lock'
 render()
}
// Keep both phones current without replacing a host's in-progress scan.
async function sync(){
 if(!active()||busy||syncing||document.hidden||$('guestList').hidden)return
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
 const label={verify:'Check the receipt and waiver in the guest list',ok:'Welcome',undone:'Entry undone',already:'Already checked in',notfound:'No active ticket'}[r.result]
 const title=label+(r.name?' · '+r.name:'')
 const count=guest&&guest.quantity>1&&!stale&&!refreshing?' · '+guest.checked+' of '+guest.quantity+' checked in':''
 const info=guest?detailFor(guest)+count:r.id||''
 message(title,info+(stale?' · Refresh the guest list.':''),r.result==='ok'?'ok':r.result==='undone'?'notice':'attention')
}
async function scan(id,undo=false,verified=false){
 if(busy||!active()||!id)return
 const version=epoch
 busy=true
 $('refresh').disabled=true
 $('rows').inert=true
 message('Checking ticket…')
 try{
  const r=await call({id,undo,verified})
  if(epoch!==version)return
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
function onCode(text){
 if(!/^PS2\.[RS][0-9a-f]{32}\.[0-9a-f]{40}$/.test(text)){
  if(!busy&&active())message('No active ticket','Show a Pilates Social QR code.','attention')
  return
 }
 const now=performance.now()
 if(text===lastCode&&now-lastSeen<1350){lastSeen=now;return}
 if(busy||!active())return
 lastCode=text;lastSeen=now
 scan(text)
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
 $('toggle').textContent='Scan ticket'
}
$('toggle').onclick=async()=>{
 if(scanner)return stop()
 try{
  const camera=scanner=new Html5Qrcode('camera')
  await camera.start({facingMode:'environment'},{fps:7},text=>{if(scanner===camera)onCode(text)},readFrame)
  if(scanner!==camera||!active()){await camera.stop();return}
  $('toggle').textContent='Stop camera'
 }catch{await stop();error(Error('Use the guest list or allow camera access.'))}
}
function lock(){
 epoch++;busy=false;lastCode=null;studio=false;clearInterval(timer)
 $('refresh').disabled=false
 $('rows').inert=false
 pin='';guests=[]
 $('search').value=''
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
