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
 const q=$('search').value.trim().replace(/^#/,'').toLowerCase()
 $('rows').replaceChildren()
 for(const g of guests.filter(v=>(v.name+' '+v.id+' '+(v.receipt||'')).toLowerCase().includes(q))){
  const button=document.createElement('button')
  const detail=g.external?'Square '+(g.receipt?'#'+g.receipt:'')+' · Guest '+g.seat+' of '+g.quantity:g.time+' · '+g.id
  button.textContent=g.name+' · '+detail+' · '+(g.in?'Undo entry':'Check in')
  button.onclick=()=>{if(confirm((g.external&&!g.in?'Check the Square receipt and confirm the waiver is complete.\n\n':'')+button.textContent+'?'))scan(g.code,g.in,g.external)}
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
async function scan(id,undo=false,verified=false){
 if(busy||!pin||!id)return
 busy=true
 try{
  const r=await call({id,undo,verified})
  $('result').textContent=({verify:'Use the guest list to verify the receipt and waiver',ok:'Welcome',undone:'Entry undone',already:'Already checked in',notfound:'No active ticket'})[r.result]+(r.name?' · '+r.name+' · '+r.time:'')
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
