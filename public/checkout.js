// A short, locally synthesized rip. Only runs from a deliberate button press.
let audio
function rip(){
 try{
  audio??=new (window.AudioContext||window.webkitAudioContext)()
  if(audio.state==='suspended')audio.resume().catch(()=>{})
  const n=audio.sampleRate,buf=audio.createBuffer(1,Math.floor(n*.98),n),out=buf.getChannelData(0)
  let last=0
  for(let i=0;i<out.length;i++){
   const t=i/out.length,v=Math.random()-.5
   out[i]=(v-last)*(.12+.66*Math.pow(1-((t*30+.2*Math.sin(t*35))%1),3))*Math.sin(Math.PI*t)**.36
   last=v
  }
  const src=audio.createBufferSource(),filter=audio.createBiquadFilter()
  src.buffer=buf;filter.type='bandpass';filter.frequency.value=1950;filter.Q.value=.65
  src.connect(filter).connect(audio.destination);src.start()
 }catch{}
}

export async function tear(){
 rip()
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
 const stub=document.querySelector('.stub'),mobile=matchMedia('(max-width:780px)').matches
 // Reveal the torn seam progressively across the ticket, then release the stub.
 if(mobile&&scrollY>0)window.scrollTo({top:0,behavior:'smooth'})
 const edge=document.createElement('div')
 edge.className='tearEdge'
 stub.append(edge)
 const from=mobile?'inset(0 100% 0 0)':'inset(0 0 100% 0)'
 edge.animate([{clipPath:from},{clipPath:'inset(0)'}],{duration:980,fill:'forwards'})
 const move=mobile?'translateY':'translateX'
 const peel=stub.animate([{transform:'none'},{offset:.73,transform:move+'(16px) rotate('+(mobile?'-1':'1')+'deg)',opacity:1},
  {transform:move+'(74px) rotate('+(mobile?'-3':'3')+'deg)',opacity:0}],
  {duration:1340,easing:'cubic-bezier(.3,.08,.66,.63)',fill:'forwards'})
 await peel.finished.catch(()=>{})
 edge.remove();peel.cancel()
}

export function wake(){
 try{audio?.resume().catch(()=>{})}catch{}
}
export function chime(){
 if(!audio)return
 try{
  wake()
  for(const [delay,hz] of [[0,659.25],[.115,987.77],[.25,1318.51]]){
   const at=audio.currentTime+delay,o=audio.createOscillator(),g=audio.createGain()
   o.frequency.value=hz
   g.gain.setValueAtTime(0,at)
   g.gain.linearRampToValueAtTime(.14,at+.012)
   g.gain.exponentialRampToValueAtTime(.0001,at+1.15)
   o.connect(g).connect(audio.destination);o.start(at);o.stop(at+1.2)
  }
 }catch{}
}

let sdk,card,payments
export async function mount(event){
 if(card)return card
 if(!sdk)sdk=new Promise((resolve,reject)=>{
  const script=document.createElement('script')
  script.src=event.mode==='live'?'https://web.squarecdn.com/v1/square.js':'https://sandbox.web.squarecdn.com/v1/square.js'
  script.onload=resolve
  script.onerror=()=>{sdk=null;reject(Error('Unable to load Square.'))}
  document.head.append(script)
 })
 await sdk
 payments=window.Square.payments(event.square.appId,event.square.locationId)
 const field=await payments.card()
 await field.attach('#squareCard')
 card=field
 return field
}

export async function tokenize(event,data,values){
 const field=await mount(event)
 const billingContact={givenName:values.firstName.trim(),familyName:values.lastName.trim(),email:data.email,phone:data.phone}
 const result=await field.tokenize({amount:(data.total/100).toFixed(2),currencyCode:'USD',intent:'CHARGE',
  customerInitiated:true,sellerKeyedIn:false,billingContact})
 if(result.status!=='OK'||!result.token)throw Error('Check your card details or try another card.')
 return result.token
}

// Rebuild the native payment sheet for each quantity. A missing wallet must never block cards.
export async function attachWallets(event,cents,root,choose,ready){
 const wallets=[]
 const request=()=>payments.paymentRequest({countryCode:'US',currencyCode:'USD',total:{amount:(cents/100).toFixed(2),label:event.title}})
 for(const type of ['applePay','googlePay']){
  if(!event.square[type]||!root.isConnected)continue
  let method
  const el=document.createElement(type==='applePay'?'button':'div')
  try{
   if(type==='applePay'&&(!window.ApplePaySession?.canMakePayments()||!CSS.supports('-webkit-appearance','-apple-pay-button')))continue
   method=await payments[type](request())
   if(!root.isConnected){await method.destroy();break}
   el.dataset.wallet=type
   root.append(el)
   if(type==='applePay'){
    el.type='button';el.className='apple';el.setAttribute('aria-label','Apple Pay')
   }else await method.attach(el)
   if(!root.isConnected){await method.destroy();break}
   el.hidden=true
   el.onclick=e=>{e.preventDefault();choose(type,method)}
   ready(type)
   wallets.push(method)
  }catch{el.remove();if(method)await method.destroy().catch(()=>{})}
 }
 return ()=>wallets.forEach(w=>w.destroy().catch(()=>{}))
}
export async function walletToken(method){
 const result=await method.tokenize()
 if(result.status!=='OK'||!result.token)throw Error('Wallet payment did not finish. Try again or use a card.')
 return result.token
}
