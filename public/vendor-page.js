const $=id=>document.getElementById(id)
const preview=document.body.hasAttribute('data-tour')
const code=preview?'':location.hash.slice(1)
const statusLine=$('response')
if(code){
 $('intro').hidden=true
 $('invitation').hidden=false
 $('reserve').onclick=()=>booking('reserve')
 booking('view')
}else{
 $('intro').hidden=false
 $('apply').onclick=()=>{
  $('pitch').hidden=false
  $('apply').hidden=$('message').hidden=true
  $('pitch').elements.brand.focus()
 }
 $('pitch').onsubmit=async e=>{
  e.preventDefault()
  if(preview){$('pitch').reset();$('pitch').hidden=true;statusLine.textContent='Preview only · Your application was not sent.';return}
  const submit=$('pitch').querySelector('button')
  submit.disabled=true
  try{
   const r=await fetch('/api/vendors',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData($('pitch'))))})
   if(!r.ok||!(await r.json()).received)throw Error()
   $('pitch').hidden=true
   $('pitch').reset()
   statusLine.textContent='Application received. If approved for a pop-up, look for a private invitation from your host.'
  }catch{statusLine.textContent='We couldn’t confirm your application. Check your details and try again.'}
  finally{submit.disabled=false}
 }
}
async function booking(action){
 $('reserve').disabled=true
 statusLine.textContent=''
 try{
  const r=await fetch('/api/vendor-booking',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,action})})
  const v=await r.json()
  if(!r.ok)throw Error(v.error)
  $('brand').textContent=v.booked?'You’re booked!':v.brand
  const date=new Date(v.date+'T12:00:00').toLocaleDateString('en-US',{dateStyle:'long'})
  $('details').textContent=[v.booked?v.brand:'',v.title,date,v.venue].filter(Boolean).join(' · ')
  $('terms').textContent=v.booked?'Your vendor spot is reserved. Save this link for your records. No payment was collected.':'Reserve one vendor spot. Any fees are arranged separately with your host.'
  $('reserve').hidden=v.booked
 }catch(e){
  $('brand').textContent='Vendor invitation'
  statusLine.textContent=e.message||'Please reopen your invitation.'
 }
 finally{$('reserve').disabled=false}
}
