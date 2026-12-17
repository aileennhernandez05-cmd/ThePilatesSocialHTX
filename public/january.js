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
// The December film belongs to the existing past-event section only.
const winter=document.querySelector('#winter')
const film=document.createElement('video')
film.muted=film.defaultMuted=film.playsInline=film.loop=true
film.setAttribute('aria-hidden','true')
film.setAttribute('playsinline','')
film.setAttribute('muted','')
film.preload='none'
film.poster='december/mistletoe.webp'
winter.prepend(film)
winter.querySelector('#watch').className='heroAction'
film.addEventListener('playing',()=>film.classList.add('running'))
let viewing=false
function holidayPlayback(){
 if(winter.hidden||!viewing||document.hidden||document.querySelector('dialog[open]')||!motion.matches||navigator.connection?.saveData){
  film.pause()
  return
 }
 if(!film.hasAttribute('src'))film.src='december/mistletoe.mp4#t=2'
 if(film.paused)film.play().catch(()=>{})
}
new MutationObserver(holidayPlayback).observe(winter,{attributeFilter:['hidden']})
new MutationObserver(holidayPlayback).observe(document.body,{subtree:true,attributeFilter:['open']})
new IntersectionObserver(([e])=>{
 viewing=e.isIntersecting&&e.intersectionRatio>.01
 holidayPlayback()
},{threshold:[0,.015]}).observe(winter)
document.addEventListener('visibilitychange',holidayPlayback)
motion.addEventListener('change',holidayPlayback)
addEventListener('pagehide',()=>film.pause())
addEventListener('pageshow',holidayPlayback)
// Keep the January and February shortcuts alongside the automatic reel.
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
let away=false,touch=null
const januaryVisible=()=>document.body.classList.contains('night')&&!heroSlide.hidden
const inJanuary=()=>!away&&!document.hidden&&januaryVisible()&&!document.querySelector('dialog[open]')
let context,gain,buffer,decode,track,startedAt=0,offset=0,stopTimer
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
let target=-1;
function syncTrack(gesture=false){
 if(!gain||!buffer)return;
 const suspended=context.state!=='running';
 const visible=muted?0:visibleFraction();
 if(suspended&&(!gesture||context.state!=='suspended'||!visible)){
  if(track&&!visible)stopTrack();
  return
 }
 // Half the slide gives about -10 dB. At a tenth it is roughly -33 dB.
 const volume=Math.pow(visible,1.65);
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

// Default on. The only stored preference is an explicit mute in this tab.
const pausedKey=keyName+'.paused'
let muted=false,ready=false,starting=false
try{muted=sessionStorage.getItem(pausedKey)==='yes'}catch{}
function remember(value){
 muted=value
 try{sessionStorage.setItem(pausedKey,value?'yes':'no')}catch{}
}
function paintMix(){
 document.body.toggleAttribute('data-music-muted',muted)
 const playing=ready&&!muted
 const label=playing?'Mute music':'Play music'
 note.hidden=heroSlide.hidden||!['0','3'].includes(document.body.dataset.page)
 note.title=label
 note.setAttribute('aria-label',label)
 note.setAttribute('aria-pressed',String(playing))
}
function syncAudio(){
 syncTrack()
 paintMix()
}
function audioState(){
 const running=context?.state==='running'
 if(!running&&ready&&track)stopTrack()
 ready=!!(buffer&&running)
 if(ready&&!muted&&navigator.audioSession?.type==='auto'){
  try{navigator.audioSession.type='playback'}catch{}
 }
 syncAudio()
}
function wakeAudio(gesture=false){
 if(muted||away||document.hidden||ready)return
 try{
  if(!context){
   context=new (window.AudioContext||window.webkitAudioContext)()
   gain=context.createGain()
   gain.gain.value=0
   gain.connect(context.destination)
   context.onstatechange=audioState
  }
  // Decode independently. On iOS the initial resume promise can stay
  // pending until a later gesture, even after the file is ready.
  if(!decode&&!buffer){
   decode=decodeTrack().then(audio=>{
    buffer=audio
    audioState()
   }).catch(()=>{decode=null})
  }
  if(context.state!=='running'){
   if(gesture||!starting){
    starting=true
    context.resume().then(audioState,()=>{}).finally(()=>{starting=false})
   }
   // Schedule the actual track in the input handler when already decoded.
   // A suspended context stays silent unless the browser grants playback.
   if(gesture&&buffer)syncTrack(true)
  }else if(buffer)audioState()
 }catch{starting=false;audioState()}
}
const capture={passive:true,capture:true}
function firstInteraction(e){
 if(!e.isTrusted||muted||ready||note.contains(e.target))return
 wakeAudio(true)
}
// Browsers may cancel pointer events in favor of native vertical scrolling.
// Try each phase once per gesture and leave native pan and pinch untouched.
let moved=false,scrolled=false,scrollIdle
addEventListener('touchstart',e=>{
 moved=false
 scrolled=false
 if(e.touches.length===1)firstInteraction(e)
},capture)
addEventListener('touchmove',e=>{
 if(moved||e.touches.length!==1)return
 moved=true
 firstInteraction(e)
},capture)
function scrollGesture(e){
 if(muted||ready||!e.isTrusted||!inJanuary())return
 if(!scrolled){
  scrolled=true
  wakeAudio(true)
 }
 clearTimeout(scrollIdle)
 scrollIdle=setTimeout(()=>{scrolled=false},240)
}
for(const view of [window,window.visualViewport]){
 view?.addEventListener('scroll',scrollGesture,{passive:true})
}
for(const type of ['pointerdown','pointerup','touchend','keydown','click']){
 addEventListener(type,firstInteraction,capture)
}
note.onclick=()=>{
 if(ready&&!muted){
  remember(true)
  starting=false
 }else{
  remember(false)
  wakeAudio(true)
 }
 syncAudio()
}
let frame=0
function fadeMix(){
 if(frame)return
 frame=requestAnimationFrame(()=>{frame=0;syncTrack()})
}
heroSlide.addEventListener('touchstart',e=>{
 touch=e.touches.length===1?e.touches[0]:null
},{passive:true})
addEventListener('touchmove',e=>{
 if(!touch||e.touches.length!==1||!inJanuary()||muted)return
 const dx=Math.abs(touch.clientX-e.touches[0].clientX),dy=touch.clientY-e.touches[0].clientY
 const travel=dx>Math.max(8,Math.abs(dy)*1.4)?Math.min(1,dx/Math.max(1,heroSlide.clientWidth)):0
 if(sideways!==travel){sideways=travel;syncTrack()}
},{passive:true})
for(const type of ['touchend','touchcancel'])addEventListener(type,()=>{
 touch=null;sideways=0;fadeMix()
},{passive:true})
for(const view of [window,window.visualViewport]){
 view?.addEventListener('scroll',fadeMix,{passive:true})
 view?.addEventListener('resize',fadeMix,{passive:true})
}
const scene=()=>{
 sideways=0
 if(inJanuary())wakeAudio()
 syncAudio()
}
new MutationObserver(scene).observe(document.body,{attributeFilter:['class','data-page']})
new MutationObserver(scene).observe(document.body,{subtree:true,attributeFilter:['open']})
document.addEventListener('visibilitychange',scene)
addEventListener('pagehide',()=>{away=true;scene();stopTrack()})
addEventListener('pageshow',()=>{away=false;scene()})
scene()
})()
