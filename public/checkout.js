// A short, locally synthesized rip. Only runs from a deliberate button press.
let audio
function rip(){
 try{
  audio??=new AudioContext()
  if(audio.state==='suspended')audio.resume().catch(()=>{})
  const n=audio.sampleRate,buf=audio.createBuffer(1,Math.floor(n*.42),n),out=buf.getChannelData(0)
  let last=0
  for(let i=0;i<out.length;i++){
   const t=i/out.length,v=Math.random()-.5
   out[i]=(v-last)*(.025+.16*Math.pow(1-(t*22)%1,3))*Math.sin(Math.PI*t)**.6
   last=v
  }
  const src=audio.createBufferSource(),filter=audio.createBiquadFilter()
  src.buffer=buf;filter.type='bandpass';filter.frequency.value=2400;filter.Q.value=.65
  src.connect(filter).connect(audio.destination);src.start()
 }catch{}
}

export async function tear(){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return
 rip()
 const stub=document.querySelector('.stub'),mobile=matchMedia('(max-width:780px)').matches
 // Reveal the torn seam progressively across the ticket, then release the stub.
 if(mobile&&scrollY>0)window.scrollTo({top:0,behavior:'smooth'})
 const edge=document.createElement('div')
 edge.className='tearEdge'
 stub.append(edge)
 const from=mobile?'inset(0 100% 0 0)':'inset(0 0 100% 0)'
 edge.animate([{clipPath:from},{clipPath:'inset(0)'}],{duration:360,fill:'forwards'})
 const move=mobile?'translateY':'translateX'
 const peel=stub.animate([{transform:'none'},{offset:.65,transform:move+'(10px) rotate('+(mobile?'-1':'1')+'deg)',opacity:1},
  {transform:move+'(42px) rotate('+(mobile?'-3':'3')+'deg)',opacity:0}],
  {duration:485,easing:'cubic-bezier(.45,0,.8,.5)',fill:'forwards'})
 await peel.finished.catch(()=>{})
 edge.remove();peel.cancel()
}

let sdk,card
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
 const payments=window.Square.payments(event.square.appId,event.square.locationId)
 const field=await payments.card()
 await field.attach('#squareCard')
 card=field
 return field
}

export async function tokenize(event,data){
 const field=await mount(event)
 const [givenName,...surname]=data.name.split(/\s+/)
 const billingContact={givenName,email:data.email,phone:data.phone}
 if(surname.length)billingContact.familyName=surname.join(' ')
 const result=await field.tokenize({amount:(data.total/100).toFixed(2),currencyCode:'USD',intent:'CHARGE',
  customerInitiated:true,sellerKeyedIn:false,billingContact})
 if(result.status!=='OK'||!result.token)throw Error('Check your card details or try another card.')
 return result.token
}
