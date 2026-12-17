(()=>{
 const box=document.querySelector('#application'),form=document.querySelector('#pitch'),status=document.querySelector('#response')
 document.querySelector('#apply').onclick=()=>box.showModal()
 box.querySelector('.close').onclick=()=>box.close()
 form.onsubmit=async e=>{
  e.preventDefault()
  if(document.body.hasAttribute('data-tour')){form.reset();form.hidden=true;status.textContent='Preview only · Your application was not sent.';return}
  form.querySelector('button').disabled=true
  status.textContent='Sending…'
  try{
   const result=await fetch('/api/vendors',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))})
   if(!result.ok||!(await result.json()).received)throw Error(result.status)
   form.hidden=true
   form.reset()
   status.textContent='Application received. Thank you for introducing your brand.'
  }catch(err){
   status.textContent=err.message==='410'?'Vendor applications are closed for now.':err.message==='400'?'Check your email and fill in each field.':'We couldn’t confirm receipt. Try again or message @thepilatessocialhtx.'
  }finally{form.querySelector('button').disabled=false}
 }
})()
