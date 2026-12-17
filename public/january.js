// Music and responsive cover for the January homepage.
;(()=>{
const heroSlide=document.querySelector('#event'),note=document.querySelector('#listen')
if(!heroSlide||!note)return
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
if(!document.querySelector('.duo')||!candlelight)return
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
let away=false,touch=null
const januaryVisible=()=>document.body.classList.contains('night')&&!heroSlide.hidden
const inJanuary=()=>!away&&!document.hidden&&januaryVisible()&&!document.querySelector('dialog[open]')
let context,gain,buffer,decode,track,startedAt=0,offset=0,stopTimer
let firstStart=true,media=null,retryTimer,attempts=0
function requestPlayback(){
 // Select the media audio session before iOS starts the graph.
 try{if(navigator.audioSession?.type==='auto')navigator.audioSession.type='playback'}catch{}
}
const trackRate=1
async function decodeTrack(){
 const result=await fetch('/candlelight.mp3',{credentials:'omit',priority:'high',signal:AbortSignal.timeout?.(12000)})
 if(!result.ok)throw new Error('Audio unavailable')
 return context.decodeAudioData(await result.arrayBuffer())
}
function stopTrack(){
 clearTimeout(stopTimer);
 if(media){media.pause();target=-1;return}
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
 if(!gain||(!buffer&&!media))return;
 const suspended=context.state!=='running';
 const visible=muted?0:visibleFraction();
 if(suspended&&(!gesture||context.state!=='suspended'||!visible)){
  if((track||media)&&!visible)stopTrack();
  return
 }
 // Half the slide gives about -10 dB. At a tenth it is roughly -33 dB.
 const volume=Math.pow(visible,1.65);
 if(media&&volume&&!suspended&&media.paused&&gesture)startMedia()
 const active=track||(media&&!media.paused)
 if(volume===0?(!active||target===0):(active&&volume===target))return;
 clearTimeout(stopTimer);
 const now=context.currentTime;
 if(media){
  if(volume&&media.paused)startMedia()
 }else if(!track){
  track=context.createBufferSource();track.loop=true;
  track.buffer=buffer;track.playbackRate.value=trackRate;
  // A separate envelope keeps the entry gentle even if a swipe interrupts it.
  if(offset===0){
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
const pausedKey='pshtx.music.muted'
let muted=false,ready=false,starting=false
try{muted=sessionStorage.getItem(pausedKey)==='yes'}catch{}
function remember(value){
 muted=value
 try{sessionStorage.setItem(pausedKey,value?'yes':'no')}catch{}
}
function paintMix(){
 document.body.toggleAttribute('data-music-muted',muted)
 const playing=ready&&!muted&&inJanuary()&&visibleFraction()>0&&!!(track||(media&&!media.paused))
 note.toggleAttribute('data-waiting',!playing&&!muted&&inJanuary()&&visibleFraction()>0)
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
 if(!running&&ready)stopTrack()
 ready=!!(running&&(buffer||media&&!media.paused))
 syncAudio()
 if(firstStart&&ready&&!muted&&target>0){
  firstStart=false
  // Give a late audio unlock the same full window as a fresh visit.
  schedule()
 }
}
// A native source is a backup for failed MP3 decoding. It still passes
// through the same gain node so volume follows scroll position on iPhone.
function startMedia(){
 if(!media||!media.paused||!inJanuary()||muted||!visibleFraction())return
 media.play().then(audioState,()=>{ready=false;paintMix()})
}
function useStream(){
 if(media||buffer||!context)return
 try{
  const audio=new Audio('/candlelight.mp3')
  audio.loop=true
  audio.setAttribute('playsinline','')
  const input=context.createMediaElementSource(audio)
  const fade=context.createGain()
  fade.gain.value=0
  input.connect(fade).connect(gain)
  audio.onplaying=()=>{
   fade.gain.cancelScheduledValues(context.currentTime)
   fade.gain.setValueAtTime(0,context.currentTime)
   fade.gain.linearRampToValueAtTime(1,context.currentTime+2)
   audioState()
  }
  audio.onerror=()=>{ready=false;paintMix()}
  media=audio
  wakeAudio()
 }catch{paintMix()}
}
function wakeAudio(gesture=false){
 if(muted||away||document.hidden)return
 if(ready&&context?.state==='running'&&!media)return
 try{
  requestPlayback()
  if(!context){
   context=new (window.AudioContext||window.webkitAudioContext)()
   gain=context.createGain()
   gain.gain.value=0
   gain.connect(context.destination)
   context.onstatechange=audioState
  }
  if(!decode&&!buffer&&!media){
   clearTimeout(retryTimer)
   decode=decodeTrack().then(audio=>{
    buffer=audio
    audioState()
   }).catch(()=>{
    decode=null
    if(++attempts<2)retryTimer=setTimeout(()=>wakeAudio(),500)
    else useStream()
   })
  }
  if(context.state!=='running'){
   if(gesture||!starting){
    starting=true
    context.resume().then(audioState,paintMix).finally(()=>{starting=false})
   }
   if(gesture){
    // iOS can require a source to start synchronously in the event.
    // Prime even if the audio download has not finished.
    if(!buffer){
     const prime=context.createBufferSource()
     prime.buffer=context.createBuffer(1,1,context.sampleRate)
     prime.connect(gain)
     prime.onended=()=>prime.disconnect()
     prime.start(0)
    }
    if(media)startMedia()
    else if(buffer)syncTrack(true)
   }
  }else if(media)startMedia()
  else if(buffer)audioState()
 }catch{starting=false;paintMix()}
}
const capture={passive:true,capture:true}
function firstInteraction(e){
 if(!e.isTrusted||muted||(ready&&context?.state==='running')||note.contains(e.target))return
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
 if(note.getAttribute('aria-pressed')==='true'&&context?.state==='running'){
  remember(true)
  starting=false
 }else{
  remember(false)
  if(!januaryVisible())show(0)
  if(visibleFraction()<.8)heroSlide.scrollIntoView({block:'start',behavior:'instant'})
  if(media?.error)media.load()
  wakeAudio(true)
  schedule()
 }
 syncAudio()
}
let frame=0
function fadeMix(){
 if(frame)return
 frame=requestAnimationFrame(()=>{frame=0;syncAudio()})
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
addEventListener('focus',scene)
navigator.audioSession?.addEventListener?.('statechange',()=>{if(navigator.audioSession.state==='active')scene()})
addEventListener('pagehide',()=>{away=true;scene();stopTrack()})
addEventListener('pageshow',()=>{away=false;scene()})
scene()
})()
