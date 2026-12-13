const $=id=>document.getElementById(id)
let pin='',guests=[],scanner,busy=false,delay,epoch=0
async function call(data={}){
 const version=epoch
 const res=await fetch('/api/checkin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pin,...data})})
 if(version!==epoch)throw Error('Locked')
 if(!res.ok)throw Error(res.status===403?'Check your PIN.':res.status===429?'Too many attempts. Try later.':'Unable to reach check-in.')
 return res.json()
}
function render(){
 const q=$('search').value.toLowerCase()
 $('rows').replaceChildren()
 for(const g of guests.filter(v=>(v.name+' '+v.id).toLowerCase().includes(q))){
  const button=document.createElement('button')
  button.textContent=g.name+' · '+g.time+' · '+g.id+' · '+(g.in?'Undo entry':'Check in')
  button.onclick=()=>{if(confirm(button.textContent+'?'))scan(g.code,g.in)}
  $('rows').append(button)
 }
}
async function refresh(){
 const version=epoch
 const data=await call()
 if(version!==epoch)return
 guests=data.guests
 $('login').hidden=true
 $('guestList').hidden=false
 render()
}
function error(e){$('result').textContent=e.message}
async function scan(id,undo=false){
 if(busy||!pin||!id)return
 busy=true
 try{
  const r=await call({id,undo})
  $('result').textContent=({ok:'Welcome',undone:'Entry undone',already:'Already checked in',notfound:'No active ticket'})[r.result]+(r.name?' · '+r.name+' · '+r.time:'')
  await refresh()
 }catch(e){error(e)}finally{clearTimeout(delay);delay=setTimeout(()=>{busy=false},1800)}
}
$('login').onsubmit=async e=>{
 e.preventDefault()
 pin=$('pin').value
 $('pin').value=''
 $('result').textContent=''
 try{await refresh()}catch(e){error(e);pin=''}
}
$('refresh').onclick=()=>refresh().catch(error)
$('search').oninput=render
async function stop(){
 if(scanner?.isScanning)await scanner.stop()
 scanner=null
 $('toggle').textContent='Scan ticket'
}
$('toggle').onclick=async()=>{
 if(scanner)return stop()
 try{
  scanner=new Html5Qrcode('camera')
  await scanner.start({facingMode:'environment'},{fps:7},text=>scan(text))
  $('toggle').textContent='Stop camera'
 }catch{await stop();error(Error('Use the guest list or allow camera access.'))}
}
function lock(){
 epoch++
 pin='';guests=[]
 $('search').value=''
 $('result').textContent=''
 $('guestList').hidden=true
 $('login').hidden=false
 render();stop().catch(()=>{})
}
$('lock').onclick=lock
addEventListener('pagehide',lock)
