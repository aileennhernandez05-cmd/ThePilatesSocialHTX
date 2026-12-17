// Music and responsive cover for the staging homepage.
;(()=>{
const heroSlide=document.querySelector('#event'),note=document.querySelector('#listen')
if(!heroSlide||!note||!document.querySelector('.duo'))return
function size(){
 const vp=window.visualViewport
 if(vp&&Math.abs(vp.scale-1)>.01)return
 const height=Math.ceil(Math.max(innerHeight,(vp?.height||0)+(vp?.offsetTop||0)))
 document.documentElement.style.setProperty('--visible-height',height+'px')
}
size()
addEventListener('resize',size,{passive:true})
window.visualViewport?.addEventListener('resize',size,{passive:true})
addEventListener('pageshow',size)
// Shortcut to the two events, alongside all five original swipe positions.
const months=document.createElement('div')
months.id='switch'
months.setAttribute('role','group')
months.setAttribute('aria-label','Upcoming events')
for(const [i,label] of ['January','February'].entries()){
 const button=document.createElement('button')
 button.type='button'
 button.textContent=label
 button.onclick=()=>show(i?images.length:0)
 months.append(button)
}
heroSlide.append(months)
function paintMonths(){
 months.children[0].setAttribute('aria-pressed',String(!teaser()))
 months.children[1].setAttribute('aria-pressed',String(teaser()))
}
paintMonths()
new MutationObserver(paintMonths).observe(heroSlide,{attributeFilter:['class']})
const keyName='pshtx.january.review'
let listenKey=new URLSearchParams(location.hash.slice(1)).get('play')
try{
 if(listenKey&&/^[A-Za-z0-9_-]{43}$/.test(listenKey))sessionStorage.setItem(keyName,listenKey)
 else listenKey=sessionStorage.getItem(keyName)
}catch{}
if(!listenKey)return
let engaged=false,away=false,touch=null
const januaryVisible=()=>document.body.classList.contains('night')&&!heroSlide.hidden
const inJanuary=()=>!away&&!document.hidden&&januaryVisible()&&!document.querySelector('dialog[open]')
function paintMix(){
 const label=(engaged?'Pause ':'Play ')+'Take Care · DJ Lex'
 note.hidden=!januaryVisible()||visibleFraction()===0
 note.title=label
 note.setAttribute('aria-label',label)
 note.setAttribute('aria-pressed',String(engaged&&!note.hidden))
}
let context,gain,buffer,decode,track,startedAt=0,offset=0,stopTimer,intent=0
const trackRate=1
function bytes(data){
 const raw=atob(data),out=new Uint8Array(raw.length);
 for(let i=0;i<out.length;i++)out[i]=raw.charCodeAt(i);
 return out
}
async function decodeTrack(){
 const result=await fetch('/tour/january.bin',{credentials:'omit'});
 if(!result.ok)throw new Error('Audio unavailable');
 const reviewAudio=await result.text();
 const raw=bytes(listenKey.replaceAll('-','+').replaceAll('_','/')+'=');
 const key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
 const data=bytes(reviewAudio);
 const mp3=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.subarray(0,12)},key,data.subarray(12));
 return context.decodeAudioData(mp3)
}
function stopTrack(){
 clearTimeout(stopTimer);
 if(!track)return;
 offset=(offset+Math.max(0,context.currentTime-startedAt)*trackRate)%buffer.duration;
 track.stop();track.disconnect();track=null
}
// Follow the visible part of January, including Safari's changing viewport.
let sideways=0;
function visibleFraction(){
 if(!inJanuary())return 0;
 const rect=heroSlide.getBoundingClientRect(),vp=window.visualViewport;
 const top=vp?.offsetTop||0,height=vp?.height||innerHeight;
 const visible=Math.max(0,Math.min(rect.bottom,top+height)-Math.max(rect.top,top));
 return Math.min(1,visible/Math.max(1,Math.min(rect.height,height)))*(1-sideways)
}
function level(){
 // Half the slide gives about -10 dB. At a tenth it is roughly -33 dB.
 return engaged?Math.pow(visibleFraction(),1.65):0
}
let target=-1;
function syncTrack(){
 if(!gain||!buffer||context.state!=='running')return;
 const volume=level();
 if(volume===0?(!track||target===0):(track&&volume===target))return;
 clearTimeout(stopTimer);
 const now=context.currentTime;
 if(!track){
  track=context.createBufferSource();track.loop=true;
  track.buffer=buffer;track.playbackRate.value=trackRate;
  // A separate envelope keeps the entry gentle even if a swipe interrupts it.
  if(listenKey&&offset===0){
   const intro=context.createGain();
   intro.gain.setValueAtTime(0,now);
   intro.gain.linearRampToValueAtTime(.12,now+.38);
   intro.gain.linearRampToValueAtTime(.88,now+1.62);
   intro.gain.linearRampToValueAtTime(1,now+2);
   track.connect(intro).connect(gain)
  }else track.connect(gain);
  startedAt=now;track.start(0,offset)
 }
 // Smooth individual scroll deltas. A fling still gets a complete fade.
 const tau=volume===0 ? .135 : (target<=0 ? .12 : .055);
 gain.gain.setTargetAtTime(volume,now,tau);
 target=volume;
 if(volume===0)stopTimer=setTimeout(stopTrack,810)
}

let awaitingGesture=true;
const pausedKey=keyName+'.paused';
try{awaitingGesture=sessionStorage.getItem(pausedKey)!=='yes'}catch{}
async function startTrack(automatic=false){
 const token=++intent;
 try{
  if(!automatic)note.setAttribute('aria-busy','true');
  if(!context){
   context=new (window.AudioContext||window.webkitAudioContext)();
   gain=context.createGain();gain.gain.value=0;gain.connect(context.destination);
   context.onstatechange=()=>{
    if(context.state==='running')syncTrack();
    else if(engaged&&track){stopTrack();engaged=false;awaitingGesture=true;paintMix();schedule()}
   }
  }
  // A blocked resume can remain pending. Never show Pause until audio can run.
  const awake=context.resume();
  decode??=decodeTrack();
  const [audio]=await Promise.all([decode,awake]);
  if(token!==intent)return;
  if(context.state!=='running')throw new Error('Audio suspended');
  if(automatic&&(!awaitingGesture||visibleFraction()===0))return;
  if(navigator.audioSession?.type==='auto'){
   try{navigator.audioSession.type='playback'}catch{}
  }
  awaitingGesture=false;
  engaged=true;buffer=audio;syncTrack();paintMix();schedule()
 }catch{
  if(token!==intent)return;
  decode=null;engaged=false;paintMix();
  if(automatic)return;
  note.title='Tap to retry playback';
  note.setAttribute('aria-label',note.title)
 }finally{if(token===intent)note.removeAttribute('aria-busy')}
}
function enableListening(){
 const tryStart=()=>{
  if(awaitingGesture&&visibleFraction()>0)startTrack(true)
 };
 const firstTap=e=>{
  if(!awaitingGesture||!e.isTrusted||e.target.closest('button,a,input,dialog,[role=button]'))return;
  if(e.type==='touchend'){
   if(!touch||e.touches.length)return;
   const at=e.changedTouches[0];
   if(Math.hypot(at.clientX-touch.clientX,at.clientY-touch.clientY)>12)return
  }
  tryStart()
 };
 // Keep the note as the normal pause/play control. A tap on the artwork
 // also starts playback when an audible automatic start is disallowed.
 addEventListener('touchend',firstTap,{passive:true,capture:true});
 addEventListener('click',firstTap,{passive:true,capture:true});
 if(document.hidden){
  const firstVisible=()=>{
   if(!document.hidden){document.removeEventListener('visibilitychange',firstVisible);tryStart()}
  };
  document.addEventListener('visibilitychange',firstVisible)
 }else tryStart();
 window.visualViewport?.addEventListener('resize',fadeMix,{passive:true});
 window.visualViewport?.addEventListener('scroll',fadeMix,{passive:true});
 addEventListener('touchmove',e=>{
  if(!touch||e.touches.length!==1||!inJanuary()||!engaged)return;
  const dx=Math.abs(touch.clientX-e.touches[0].clientX),dy=touch.clientY-e.touches[0].clientY;
  const travel=dx>Math.max(8,Math.abs(dy)*1.4)?Math.min(1,dx/Math.max(1,heroSlide.clientWidth)):0;
  if(sideways!==travel){sideways=travel;syncTrack()}
 },{passive:true});
 addEventListener('touchcancel',()=>{touch=null;sideways=0;fadeMix();schedule()},{passive:true})
}

let frame=0
function fadeMix(){
 if(frame)return
 frame=requestAnimationFrame(()=>{frame=0;syncTrack();paintMix()})
}
note.onclick=()=>{
 try{sessionStorage.setItem(pausedKey,engaged?'yes':'no')}catch{}
 awaitingGesture=false
 if(engaged){
  intent++;engaged=false;syncTrack();paintMix()
 }else startTrack()
}
heroSlide.addEventListener('touchstart',e=>{
 touch=e.touches.length===1?e.touches[0]:null
},{passive:true})
addEventListener('touchend',()=>{touch=null;sideways=0;fadeMix()},{passive:true})
addEventListener('scroll',fadeMix,{passive:true})
addEventListener('resize',fadeMix,{passive:true})
const scene=()=>{sideways=0;syncTrack();paintMix()}
new MutationObserver(scene).observe(document.body,{attributeFilter:['class','data-page']})
new MutationObserver(scene).observe(document.body,{subtree:true,attributeFilter:['open']})
document.addEventListener('visibilitychange',scene)
addEventListener('pagehide',()=>{away=true;scene();stopTrack()})
addEventListener('pageshow',()=>{away=false;scene()})
paintMix()
enableListening()
})()
