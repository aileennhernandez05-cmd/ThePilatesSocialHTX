import {decode,photoCode} from './scan-file.js'
const $=id=>document.getElementById(id)
let scanned=false,scanner
function show(title,detail='',pass=false){
 const headline=document.createElement('b')
 headline.textContent=title
 $('message').dataset.pass=pass?'yes':'no'
 $('message').replaceChildren(headline,detail)
}
function read(value){
 const again=()=>show('Already Checked In','One guest, one entry. Check the guest list.')
 switch(value){
  case 'PS-DEMO.READY':
   if(scanned)return again()
   scanned=true
   return show('Welcome, Jamie','Sample checked in. Scan again to test a duplicate.',true)
  case 'PS-DEMO.UNSIGNED.2':
  case 'PS-DEMO.UNSIGNED.3':
  case 'PS-DEMO.UNSIGNED':return show('Signature Needed','Hold entry. Share the private waiver for this ticket.')
  case 'PS-DEMO.REFUNDED':return show('Refunded','No entry. Ask a host to review the order.')
  case 'PS-DEMO.ALREADY':return again()
  default:show('Sample Codes Only','Use Verify Only in the host scanner for a real ticket.')
 }
}
for(const b of document.querySelectorAll('[data-case]'))b.onclick=()=>{
 try{read(decode(b.querySelector('img')))}catch(e){show(e.message)}
}
$('photo').onchange=async()=>{try{read(await photoCode($('photo')))}catch(e){show(e.message)}}
$('reset').onclick=()=>{scanned=false;show('Ready for a sample ticket.')}
async function stop(){
 const current=scanner
 scanner=null
 if(current?.isScanning)await current.stop()
 $('start').textContent='Use Camera'
}
$('start').onclick=async()=>{
 if(scanner)return stop()
 try{
  const camera=scanner=new Html5Qrcode('camera')
  await camera.start({facingMode:'environment'},{fps:7},async value=>{
   if(scanner!==camera)return
   read(value)
   await stop()
  })
  if(scanner!==camera){if(camera.isScanning)await camera.stop();return}
  $('start').textContent='Stop Camera'
 }catch{await stop();show('Camera Unavailable','Allow camera access, choose a screenshot or tap a sample.')}
}
addEventListener('pagehide',stop)
