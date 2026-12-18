import {tear,mount,tokenize,wake,chime,attachWallets,walletToken} from './checkout.js?v=paychoice1'
import {enter,updatePaper,stamp,clearStamp} from './ticket-motion.js?v=quiet1'
import {buildOrder,reserve} from './ticketing.js?v=buyer1'
const $=id=>document.getElementById(id)
const currency=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'})
const cash=n=>currency.format(n/100)
const preview=document.body.hasAttribute('data-preview')
const query=new URLSearchParams(location.search)
// One random visit per page load, never persisted in cookies or browser storage.
const visit=navigator.globalPrivacyControl||navigator.doNotTrack==='1'?null:crypto.randomUUID()
function measure(step){
 if(preview||!visit||!event?.id||ref)return
 fetch('/api/visit',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
  body:JSON.stringify({visit,step,eventId:event.id})}).catch(()=>{})
}
let ref=/^\/thanks(?:\.html)?\/?$/.test(location.pathname)?query.get('ref'):null
const form=$('guest')
function updateSigner(){
 if(!$('signer'))return
 $('whoSigns').textContent=form.elements.gift.checked?'Your signature confirms the purchase. Share each private ticket link so every attendee can sign.':qty===1?'You’re signing for your own ticket.':'Your signature covers ticket 1. After payment, share a separate link with each guest to sign.'
 const name=[form.elements.firstName,form.elements.lastName].map(x=>x.value.trim()).join(' ').trim()
 if($('signer').textContent!==name)form.elements.consent.checked=false
 $('signer').textContent=name
}
if(form.elements.gift)form.elements.gift.onchange=()=>{form.elements.consent.checked=false}
if(form){
 form.addEventListener('input',updateSigner)
 form.addEventListener('change',updateSigner)
}
let event,slots=[],qty=1,key,busy=false,serial=0,orderKey,receiptTimer
let previous=0
function time(at){
 const [h,m]=at.split(':')
 return (+h%12||12)+':'+m+(+h>=12?' PM':' AM')
}
function page(id){
 document.querySelectorAll('.stub section').forEach(s=>s.hidden=s.id!==id)
 $('message').parentElement.hidden=true
 window.scrollTo(0,0)
 enter(id)
}
function error(message,retry){
 $('message').textContent=message
 $('message').parentElement.hidden=false
 $('retry').hidden=!retry
 $('retry').onclick=retry||null
}
function label(title,when,place){
 const night=!!event?.candlelight
 document.body.classList.toggle('byNight',night)
 $('format').textContent='Mat Pilates'
 $('glass').hidden=title!=='Galentine and Mimosas'
 if(!$('glass').hidden)document.querySelector('.toast').src='/toast.webp'
 if(night){
  $('title').className=''
  $('title').innerHTML='<strong class="groove"><b>Pilates</b> <b><small>&amp;</small> R&amp;B</b></strong>'
  when=new Date(event.date+'T12:00:00').toLocaleDateString('en-US',{weekday:'short',month:'short',day:'numeric'})
 }else if(title==='Galentine and Mimosas'){
  $('title').className=''
  $('title').innerHTML='Galentine <em>&amp; Mimosas</em>'
 }else{
  $('title').className='custom'
  $('title').textContent=title
 }
 document.title=(preview?'Preview · ':'')+title+' · Tickets | The Pilates Social HTX'
 if(night){
  const date=document.createElement('span')
  date.textContent=when
  $('where').replaceChildren(date,time(event.start||'19:00').replace(':00 ',' ')+' · '+(place||'Houston'))
 }else $('where').textContent=when+' · '+(place||'Houston, TX')
}
const selected=()=>slots.findIndex(s=>s.input.checked)
function update(animateTotals){
 const prior=animateTotals?Object.fromEntries(['quantity','subtotal','fee','total'].map(id=>[id,$(id).textContent])):null
 const slot=slots[selected()],max=slot?Math.min(event.limit,slot.available):0
 qty=Math.max(0,Math.min(max,Math.max(1,qty)))
 $('minus').disabled=qty<=1
 $('plus').disabled=qty>=max
 $('quantity').textContent=qty
 $('unit').textContent=cash(event.price)+' + '+cash(event.fee)+' fee each'
 $('subtotalLabel').textContent='Mat Pilates × '+qty
 $('subtotal').textContent=cash(qty*event.price)
 $('fee').textContent=cash(qty*event.fee)
 $('total').textContent=cash(qty*(event.price+event.fee))
 $('continue').disabled=!qty
 $('continue').textContent=qty?'Get tickets · '+$('total').textContent:'Sold out'
 updatePaper(selected(),slot?.name,qty,prior)
 if(slot)$('summary').textContent=(event.sessions.length>1?slot.name+' · ':'')+qty+(qty===1?' ticket':' tickets')+' · '+$('total').textContent
}
$('minus').onclick=()=>{qty--;update(true)}
$('plus').onclick=()=>{qty++;update(true)}
async function get(path){
 const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(12000)})
 if(!r.ok)throw Error('Please try again.')
 return r.json()
}
async function load(keepReceipt=false){
 const current=++serial
 if(keepReceipt!==true)page('load')
 try{
  const next=preview?{
   title:'Pilates & R&B',date:'2027-01-22',venue:'Forme HTX',start:'19:00',candlelight:true,mode:'preview',window:'open',
   sessions:[{at:'19:00',maxOrder:4}],price:4000,fee:150,limit:4,square:true,
   waiver:'I understand Pilates involves physical activity and I participate at my own risk, and release The Pilates Social HTX, its instructors and venue from liability for injury. All sales are final unless approved by The Pilates Social.'
  }:await get('/api/ticket-event')
  if(current!==serial)return
  event=next
  measure("view")
  const when=event.date?new Date(event.date+'T12:00:00').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}):event.when
  label(event.title,when,event.venue)
  if(event.mode==='closed'||query.get('view')==='release'||event.window!=='open'){
   $('releaseTitle').textContent='Tickets coming soon'
   $('releaseMessage').textContent=event.candlelight?'Drake × Rihanna all night. Bring your own mat if you have one. If not, we have a few you can borrow.':'Check back here for ticket availability.'
   if(event.window==='ended'){
    $('releaseTitle').textContent='Sales have closed'
    $('releaseMessage').textContent='Follow us for the next Houston pop-up.'
   }
   page('release')
   return
  }
  $('choose').querySelector('fieldset').hidden=event.candlelight&&event.sessions.length===1
  const available=event.sessions.map(s=>s.maxOrder)
  if(current!==serial)return
  const live=event.mode==='live'
  document.querySelectorAll('.mode').forEach(b=>b.textContent=preview||live?'':'Sandbox')
  $('notice').textContent=preview||live?'Bring a mat if you have one. We have a few to borrow.':'Test payments only.'
  $('privacy').textContent=live?'You’ll finish on Square. Your tickets and the venue address arrive by email.':'Use test details only. Square will open in sandbox mode.'
  $('waiver').textContent=event.waiver
  $('times').replaceChildren()
  slots=event.sessions.map((s,i)=>{
   const el=document.createElement('label'),input=document.createElement('input'),hint=document.createElement('small')
   input.type='radio';input.name='class';input.value=i+1
   input.disabled=!available[i];input.onchange=()=>update(true)
   const name=time(s.at)
   hint.textContent=available[i]?event.candlelight?'Mat Pilates':(s.duration?s.duration+' min':'CT'):'Sold out'
   el.append(input,name,hint)
   $('times').append(el)
   return {input,name,available:available[i]}
  })
  const selectedSlot=slots[previous]?.available?slots[previous]:slots.find(s=>s.available)
  if(selectedSlot)selectedSlot.input.checked=true
  clearStamp()
  page('choose')
  update()
  if(!qty)error('This class is full. Check again for released tickets.',load)
 }catch{if(current===serial){page('load');$('load').hidden=true;error('We couldn’t load class availability.',load)}}
}
// Watch only the selection screen. Never change class, total or consent
// during card entry. The server rechecks the hold even for stale browsers.
let checking=false
async function refreshAvailability(){
 if(preview||document.hidden||checking||busy||$('choose').hidden||!event?.sessions)return
 checking=true
 const before=event,token=serial
 try{
  const next=await get('/api/ticket-event')
  if(token!==serial||before!==event||busy||$('choose').hidden)return
  if(next.id!==event.id||next.revision!==event.revision||next.window!==event.window||next.mode!==event.mode||
   next.sessions?.some((s,i)=>s.maxOrder!==event.sessions[i]?.maxOrder)){
   previous=selected()
   await load()
  }
 }catch{}finally{checking=false}
}
if(!preview){
 setInterval(refreshAvailability,20000)
 document.addEventListener('visibilitychange',refreshAvailability)
}
$('continue').onclick=async()=>{
 if(!qty||busy)return
 busy=true
 $('continue').disabled=$('minus').disabled=$('plus').disabled=true
 $('times').inert=true
 measure("start")
 try{await tear()}finally{
  busy=false
  $('times').inert=false
  update()
 }
 previous=selected()
 key=crypto.randomUUID()
 orderKey=null
 $('done').textContent=event.mode==='live'?'Continue to Square':'Continue to Square Sandbox'
 form.elements.consent.checked=false
 $('cardBox').hidden=!event.square
 updateSigner()
 showStep(false,false)
 const poster=document.querySelector('.poster'),height=poster.offsetHeight
 page('details')
 if(event.square&&matchMedia('(max-width:780px) and (prefers-reduced-motion:no-preference)').matches){
  poster.animate([{height:height+'px'},{height:poster.offsetHeight+'px'}],{duration:760,easing:'cubic-bezier(.19,.78,.2,1)'})
 }
 if(event.square){
  resetMethods()
  $('privacy').textContent=event.mode==='live'?'Your tickets and the address will arrive by email.':'Square Sandbox · Test cards only'

  if(preview){
   for(const [name,value] of Object.entries({firstName:'Avery',lastName:'Rose',email:'avery@example.com',phone:'713-555-0100'})){
    const input=form.elements[name]
    input.value=value;input.readOnly=true
   }
   updateSigner()
   $('cardBox').classList.add('sample')
   document.querySelector('.payHeading span').textContent='Demo only'
   for(const type of ['applePay','googlePay'])enableMethod(type)
   $('squareCard').innerHTML='<div style="border:1px solid #e0c8cd;background:#fff;border-radius:12px;padding:16px;font-size:15px;color:#592435;display:flex;justify-content:space-between"><span>••••  ••••  ••••  4242</span><span>12 / 30</span></div>'
   $('privacy').textContent=''
   $('done').textContent='Preview payment · '+$('total').textContent
   $('done').disabled=false
  }
 }
}
// Keep the same form and ticket as guests move between the two faces.
let paying=false,preparing=false
function showStep(next,animate=true){
 paying=next
 const out=next?$('contact'):$('payment'),panel=next?$('payment'):$('contact')
 const stub=$('details').parentElement
 const height=stub.offsetHeight
 out.hidden=true
 panel.hidden=false
 $('next').disabled=next
 $('stepTitle').textContent=next?'Payment':'Your details'
 $('edit').setAttribute('aria-label',next?'Edit guest details':'Edit ticket selection')
 $('message').parentElement.hidden=true
 if(!animate)return
 $('stepTitle').focus({preventScroll:true})
 const motion=!matchMedia('(prefers-reduced-motion: reduce)').matches
 if(motion){
  const opts={duration:530,easing:'cubic-bezier(.19,.78,.2,1)'}
  stub.animate([{height:height+'px'},{height:stub.offsetHeight+'px'}],opts)
  panel.animate([{opacity:0,transform:'translateX('+(next?14:-14)+'px)'},{opacity:1,transform:'none'}],opts)
  $('stepTitle').animate([{opacity:0},{opacity:1}],opts)
 }
 if(stub.getBoundingClientRect().top<0)window.scrollTo({top:0,behavior:motion?'smooth':'instant'})
}
let disposeWallets,wallet,methodType='card'
const methods=$('methods')
function selectMethod(type){
 if(busy)return
 methodType=type
 const card=type==='card'
 for(const button of methods.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.method===type))
 $('squareCard').hidden=!card
 $('done').hidden=!preview&&!card
 for(const panel of $('wallets').querySelectorAll('[data-wallet]'))panel.hidden=panel.dataset.wallet!==type
 $('wallets').hidden=card
 if(preview){
  const label=card?'payment':type==='applePay'?'Apple Pay':'Google Pay'
  $('done').textContent='Preview '+label+' · '+$('total').textContent
 }
 const active=card?$('squareCard'):preview?$('done'):$('wallets')
 if(!matchMedia('(prefers-reduced-motion: reduce)').matches)active.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:260})
}
function enableMethod(type){
 methods.querySelector('[data-method="'+type+'"]').hidden=false
 methods.hidden=false

}
function resetMethods(){
 methods.hidden=true

 for(const b of methods.querySelectorAll('button'))b.hidden=b.dataset.method!=='card'
 selectMethod('card')
}
for(const b of methods?.querySelectorAll('button')||[])b.onclick=()=>selectMethod(b.dataset.method)

async function prepareCard(){
 if(preparing)return
 preparing=true
 $('done').disabled=true
 $('done').textContent='Preparing secure payment…'
 try{
  await mount(event)
  if(!key||!paying)return
  const root=document.createElement('div')
  $('wallets').replaceChildren(root)
  attachWallets(event,(event.price+event.fee)*qty,root,(type,method)=>{
   if(!paying||methodType!==type||busy||!key||!root.isConnected||!form.reportValidity())return
   wallet=method
   try{form.requestSubmit()}finally{wallet=null}
  },enableMethod).then(dispose=>{if(root.isConnected)disposeWallets=dispose;else dispose?.()})
  $('message').parentElement.hidden=true
  $('done').textContent=(event.mode==='live'?'Pay ':'Test payment · ')+$('total').textContent
  $('done').disabled=false
 }catch{if(paying)error('Square couldn’t load. Check your connection or open in Safari.',prepareCard)}finally{preparing=false}
}
function edit(){
 if(busy)return
 if(paying){
  showStep(false)
  return
 }
 key=null
 disposeWallets?.();disposeWallets=null;$('wallets').replaceChildren()
 page('choose')
}
$('edit').onclick=edit
$('back').onclick=async e=>{
 if(busy){e.preventDefault();return}
 if(!$('details').hidden){e.preventDefault();edit();return}
 if(document.referrer&&new URL(document.referrer).origin===location.origin&&!ref&&new URL(document.referrer).pathname==='/'){
  e.preventDefault();history.back()
 }
}
function showReceipt(heading,info,note,action,callback){
 clearStamp()
 $('result').textContent=heading
 $('receiptInfo').textContent=info
 $('explain').textContent=note
 $('end').hidden=!action
 $('end').textContent=action||''
 $('end').onclick=callback||null
 page('receipt')
}
form.onsubmit=async e=>{
 e.preventDefault()
 if(busy||!key||!qty||$('details').hidden)return
 if(!paying){
  updateSigner()
  if(!form.reportValidity())return
  if(event.square){
   const phone=form.elements.phone
   const digits=phone.value.replace(/[(). -]/g,'')
   if(!/^(?:1?\d{10}|\+1\d{10}|\+[2-9]\d{8,14})$/.test(digits)){
    phone.setCustomValidity('Enter a phone number with an area code, or + and the country code.')
    phone.reportValidity()
    phone.setCustomValidity('')
    return
   }
  }
  showStep(true)
  if(event.square&&!preview&&!$('wallets').firstChild)prepareCard()
  return
 }
 if(e.submitter===$('next'))return
 if(!preview&&methodType!=='card'&&!wallet)return
 if($('done').disabled)return
 busy=true
 methods.inert=true
 wake()
 $('done').setAttribute('aria-busy','true')
 $('message').parentElement.hidden=true
 $('done').disabled=$('edit').disabled=true
 const original=$('done').textContent
 $('done').textContent='Checking availability…'
 try{
  if(preview){
   $('done').textContent='Previewing confirmation…'
   await new Promise(resolve=>setTimeout(resolve,680))
   key=null
   $('receiptMode').textContent='Sample pass · '+methods.querySelector('[aria-pressed="true"]').textContent
   showReceipt('You’re on the list',''+$('total').textContent,'No booking was made.','Replay preview',()=>location.reload())
   chime();stamp('Avery')
   for(let i=1;i<=qty;i++){
    const figure=document.createElement('figure')
    const img=new Image(),caption=document.createElement('figcaption')
    img.src='/ps.svg';img.alt='Sample pass';img.style.width='72px'
    caption.textContent='SAMPLE '+i+' OF '+qty+' · NO ENTRY'
    figure.append(img,caption);$('qrList').append(figure)
   }
   return
  }
  const values=Object.fromEntries(new FormData(form))
  values.name=values.firstName.trim()+' '+values.lastName.trim()
  const signature=JSON.stringify([values.name,values.email,values.phone,!!values.gift])
  if(orderKey&&signature!==orderKey)key=crypto.randomUUID()
  orderKey=signature
  const data=buildOrder(event,previous+1,qty,form.elements.consent.checked,key,values)
  measure("submit")
  if(visit)data.visit=visit
  const source=wallet?await walletToken(wallet):event.square?await tokenize(event,data,values):null
  const answer=await reserve(event,data)
  if(answer.receipt){
   const receipt=answer.receipt
   const url='/thanks.html?ref='+encodeURIComponent(receipt)
   $('done').textContent='Confirming payment…'
   // If the response is lost, check this same order. Never ask for a second payment.
   const res=await fetch('/api/pay',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({receipt,source}),signal:AbortSignal.timeout(18000)}).catch(()=>null)
   if(res&&[402,409,410,429,403].includes(res.status)){
    const failure=await res.json()
    if(res.status===402)key=crypto.randomUUID()
    throw Object.assign(Error(failure.error),{status:res.status})
   }
   key=null
   // Keep the original user-activated audio context through the receipt.
   ref=receipt
   try{history.replaceState(null,'',url)}catch{location.replace(url);return}
   $('share').hidden=true
   form.reset()
   status()
   return
  }
  if(answer.url){location.assign(answer.url);return}
  throw Error('Could not open checkout.')
 }catch(err){
  if(err.status===422){
   key=crypto.randomUUID()
   showStep(false)
   error(err.message)
   const field=/phone/i.test(err.message)?form.elements.phone:form.elements.email
   field.focus()
  }else if(err.status===409){disposeWallets?.();disposeWallets=null;$('wallets').replaceChildren();await load();error(err.message)}
  else error(err.message||'Please try again.')
 }finally{
  busy=false
  methods.inert=false
  $('done').removeAttribute('aria-busy')
  $('done').disabled=$('edit').disabled=false
  $('done').textContent=original
 }
}
let attempts=0
async function status(){
 clearTimeout(receiptTimer)
 if(!attempts){
 $('receiptMode').textContent='Your reservation'
 $('qrList').replaceChildren()
 document.querySelector('.passPicker')?.remove()
 document.querySelector('.refreshSignatures')?.remove()
 showReceipt('Checking payment','Waiting for Square to confirm.','')
 }
 try{
  const answer=await get('/api/status?ref='+encodeURIComponent(ref))
  const live=answer.mode==='live'
  if(answer.title){event=answer;label(answer.title,answer.date,answer.venue)}
  if(answer.status==='pending'&&++attempts<20){
   receiptTimer=setTimeout(status,2000);return
  }
  const check=answer.status==='pending',paid=answer.status==='paid'
  const text={paid:live?'You’re on the list':'Test payment confirmed',pending:'Still confirming',released:'Tickets released',expired:'Payment unsuccessful',refunded:'Payment refunded',review:'Payment needs review'}
  if(!text[answer.status])throw Error()
  $('receiptMode').textContent=live?'The Pilates Social HTX':'Square Sandbox'
  const help=live?(answer.emailed?'Your confirmation is on its way.':'For help, contact thepilatessocialhtx@gmail.com.'):'Test only. No event entry.'
  showReceipt(text[answer.status],paid?(answer.seats?.some(s=>!s.signed)?'Share one private link per guest. Each guest must sign before check-in.':'Show your code at check-in.'):check?'Check again before trying another payment.':'This order has no active tickets.',help,check?'Check again':'Back to events',check?()=>{attempts=0;status()}:()=>location.assign('/#events'))
  if(paid){
   chime();stamp(answer.name)
   const codes=$('qrList'),total=answer.ids.length
   codes.replaceChildren()
   codes.classList.toggle('groupPasses',total>1)
   if(answer.seats?.some(s=>!s.signed)){
    const reload=document.createElement('button')
    reload.textContent='Refresh signatures'
    reload.className='refreshSignatures'
    reload.onclick=()=>{attempts=0;status()}
    codes.after(reload)
   }
   if(total>1){
    const tabs=document.createElement('div')
    tabs.className='passPicker'
    tabs.setAttribute('role','group')
    tabs.setAttribute('aria-label','Select a ticket')
    codes.before(tabs)
    const mark=i=>Array.from(tabs.children).forEach((b,n)=>b.setAttribute('aria-pressed',String(n===i)))
    for(let n=0;n<total;n++){
     const button=document.createElement('button')
     button.type='button'
     button.textContent='Ticket '+(n+1)
     button.onclick=()=>{
      codes.scrollTo({left:codes.clientWidth*n,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})
      mark(n)
     }
     tabs.append(button)
    }
    mark(0)
    codes.onscroll=()=>mark(Math.round(codes.scrollLeft/Math.max(1,codes.clientWidth)))
   }
   for(const [index,id] of answer.ids.entries()){
    const pass=document.createElement('figure'),img=new Image(),caption=document.createElement('figcaption')
    img.src=answer.qrs[index];img.alt='Admission code '+(index+1)
    caption.textContent=id
    if(total>1){
     const number=document.createElement('strong')
     number.textContent='Ticket '+(index+1)+' of '+total
     pass.append(number)
    }
    pass.append(img,caption)
    const seat=answer.seats?.[index]
    if(seat){
     const state=document.createElement('p')
     state.className='passState'
     state.textContent=seat.signed?'Waiver signed':'Signature needed'
     pass.append(state)
     if(!seat.signed){
      const send=document.createElement('button')
      send.type='button'
      send.className='sendPass'
      send.textContent='Share ticket '+(index+1)+' & waiver'
      send.onclick=async()=>{
       try{
        if(navigator.share)await navigator.share({title:answer.title,text:'Here’s your ticket for '+answer.title+'. Sign your own waiver before check-in.',url:seat.url})
        else if(navigator.clipboard){
         await navigator.clipboard.writeText(seat.url)
         send.textContent='Private link copied'
        }else window.prompt('Copy this private ticket link',seat.url)
       }catch(e){if(e.name!=='AbortError')window.prompt('Copy this private ticket link',seat.url)}
      }
      pass.append(send)
     }
    }
    codes.append(pass)
   }
  }
 }catch{
  showReceipt('Unable to verify','Check again before starting another checkout.','No payment is confirmed here.','Check again',status)
 }
}
async function share(){
 const url=location.origin+(preview?'/tickets/preview':'/tickets'),title=event?.title||'The Pilates Social HTX'
 try{
  if(navigator.share)await navigator.share({title,text:preview?'Checkout preview only. No booking.':event?.candlelight?'Pilates & R&B at Forme HTX on January 22 at 7 PM. Come with me?':`Join me for ${title} in Houston? Bring your own mat if you have one. If not, we have a few you can borrow.`,url})
  else{
   await navigator.clipboard.writeText(title+' · '+url)
   $('copied').hidden=false;setTimeout(()=>$('copied').hidden=true,2300)
  }
 }catch(e){if(e.name!=='AbortError')window.prompt('Copy this event link',url)}
}
$('share').onclick=$('friend').onclick=share
addEventListener('pageshow',e=>{if(e.persisted)ref?status():load()})
if(ref)status()
else if(/^\/thanks/.test(location.pathname))showReceipt('Check your inbox','Your private confirmation link is missing.','Please check with the hosts before paying again.','Back to events',()=>location.assign('/#events'))
else load()
