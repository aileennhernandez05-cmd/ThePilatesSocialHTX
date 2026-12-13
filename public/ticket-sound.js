// A small set of original acoustic cues. Mix directly to mono so the sounds
// also work on a phone speaker. No streams, third-party assets or autoplay.
export const cues=['time','add','remove','check','page','back','press','seal','toast','release']
export function synth(cue,rate=44100){
 const out=new Float32Array(Math.ceil(rate*({time:.35,add:.46,remove:.4,check:.24,page:.5,back:.39,press:.22,seal:1.5,toast:1.17,release:.46}[cue]||.1)))
 const tau=Math.PI*2
 let seed=5381
 const noise=()=>((seed=1664525*seed+1013904223>>>0)/2147483648)-1
 function note(at,hz,amp,life,attack=.002,bend=0){
  const start=Math.round(at*rate)
  const end=Math.min(out.length-start,Math.round(life*rate))
  for(let i=0;i<end;i++){
   const t=i/rate
   const phase=hz*t+bend*.022*(1-Math.exp(-t/.022))
   out[start+i]+=amp*Math.sin(tau*phase)*Math.min(1,t/attack)*Math.exp(-6.1*t/life)
  }
 }
 function grain(at,life,amp,low,high){
  let fast=0,slow=0
  const start=Math.floor(rate*at)
  for(let i=0;i<life*rate&&start+i<out.length;i++){
   const n=noise()
   fast+=high*(n-fast);slow+=low*(n-slow)
   out[start+i]+=amp*(fast-slow)*Math.sin(Math.PI*i/(rate*life))
  }
 }
 function crystal(at,hz,gain,length){
  // Slightly detuned resonances beat together like the rim of a coupe.
  note(at,hz,gain*.65,length,.003)
  note(at,hz+3.1,gain*.33,length*.8)
  note(at,hz*2.63,gain*.17,length*.34)
  note(at,hz*4.14,gain*.056,length*.15)
  grain(at,.013,gain*.75,.17,.79)
 }
 function tap(hz,gain=.14,at=0){
  note(at,hz,gain,.111,.002,hz*.42)
  note(at,hz*1.91,gain*.28,.048)
  grain(at,.012,gain*.86,.1,.66)
 }
 function paper(reverse=false){
  for(let i=0;i<15;i++){
   const d=reverse?14-i:i
   grain(.01+i*.012,.05+i*.003,.018+.027*Math.sin(Math.PI*i/15),.024,.14+d*.021)
  }
  grain(.07,.21,.084,.009,.068)
  tap(185,.083,.2)
 }
 switch(cue){
  case 'add':tap(425);crystal(.015,1046.5,.058,.41);break
  case 'remove':tap(317);crystal(.008,698.46,.044,.35);break
  case 'time':tap(380);note(.025,659.25,.075,.28,.005,32);break
  case 'check':tap(515,.11);note(.019,880,.041,.18);break
  case 'press':tap(219,.17);grain(.013,.038,.05,.026,.22);break
  case 'page':paper();crystal(.132,784,.044,.35);break
  case 'back':paper(true);break
  case 'release':paper(true);note(.12,349.23,.066,.28,.006,20);break
  case 'toast':
   crystal(0,1318.51,.082,.8);crystal(.055,1567.98,.063,1)
   for(let i=0;i<8;i++)note(.1+i*.055+noise()*.02,1400+noise()*690,.013,.06,.004,-290)
   break
  case 'seal':
   note(0,131,.22,.26,.002,103);tap(269,.13);grain(.004,.055,.13,.018,.25)
   crystal(.066,783.99,.087,.89);crystal(.154,1046.5,.08,1.09);crystal(.245,1318.51,.054,1.22)
   note(.14,523.25,.043,1.18,.046)
   break
 }
 const fade=rate*.014
 for(let i=0;i<out.length;i++)out[i]*=Math.min(1,(out.length-1-i)/fade)
 return out
}

export function ticketSound(control){
 const storageKey='pshtx-ticket-sound'
 let context,master,enabled=true,last=0
 const buffers=new Map()
 try{enabled=localStorage.getItem(storageKey)!=='off'}catch{}
 const Audio=window.AudioContext||window.webkitAudioContext
 if(!Audio)control.hidden=true
 function reflect(){
  control.setAttribute('aria-pressed',String(enabled))
  control.textContent=enabled?'Sound on':'Sound off'
 }
 function unlock(){
  if(!Audio||!enabled)return false
  try{
   if(!context){
    context=new Audio({latencyHint:'interactive'})
    master=context.createGain()
    master.gain.value=.83
    master.connect(context.destination)
   }
   if(context.state!=='running')context.resume().catch(()=>{})
   return true
  }catch{control.hidden=true;return false}
 }
 function play(cue,delay=0){
  if(!enabled||document.hidden||(cue==='seal'&&!context)||!unlock())return
  try{
   const now=context.currentTime
   if(last&&now-last<.032&&cue!=='seal')return
   last=now
   if(!buffers.has(cue)){
    const samples=synth(cue)
    const buffer=context.createBuffer(1,samples.length,44100)
    buffer.copyToChannel(samples,0)
    buffers.set(cue,buffer)
   }
   const source=context.createBufferSource()
   source.buffer=buffers.get(cue)
   source.connect(master)
   source.start(context.currentTime+delay)
  }catch{/* Audio is optional. A browser restriction must never interrupt the form. */}
 }
 control.addEventListener('click',()=>{
  enabled=!enabled
  try{localStorage.setItem(storageKey,enabled?'on':'off')}catch{}
  reflect()
  if(context)master.gain.setTargetAtTime(enabled ? .83 : 0,context.currentTime,.008)
  if(enabled)play('check')
 })
 window.addEventListener('pagehide',()=>{if(context)context.suspend().catch(()=>{})})
 reflect()
 return play
}
