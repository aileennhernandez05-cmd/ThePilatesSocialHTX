(()=>{
 const stage=document.querySelector('#event')
 const reduce=matchMedia('(prefers-reduced-motion:reduce)')
 let active,frame=0,last,release
 const reset=()=>{
  clearTimeout(release)
  cancelAnimationFrame(frame)
  frame=0
  stage.style.removeProperty('--pan')
  stage.style.removeProperty('--tilt')
  if(!active)return
  active.classList.remove('lifting')
  for(const key of ['--x','--y','--angle','--shade'])active.style.removeProperty(key)
  stage.style.removeProperty('--drift')
  active=null
 }
 const apply=()=>{
  frame=0
  if(document.body.classList.contains('night')&&!reduce.matches&&!document.querySelector('dialog[open]')){
   const rect=stage.getBoundingClientRect()
   stage.style.setProperty('--pan',(last.clientX/rect.width-.5)*-22+'px')
   stage.style.setProperty('--tilt',((last.clientY-rect.top)/rect.height-.5)*-14+'px')
   return
  }
  const figure=stage.querySelector('.shown')
  if(!figure||reduce.matches||document.querySelector('dialog[open]'))return reset()
  const r=figure.getBoundingClientRect()
  const x=(last.clientX-r.left)/r.width*2-1,y=(last.clientY-r.top)/r.height*2-1
  if(Math.abs(x)>1||Math.abs(y)>1)return reset()
  if(active&&active!==figure)reset()
  active=figure
  const power=last.pointerType==='touch'?.65:1
  figure.classList.add('lifting')
  figure.style.setProperty('--x',x*power*10+'px')
  figure.style.setProperty('--y',(y*5-10)*power+'px')
  figure.style.setProperty('--angle',x*power*1.35+'deg')
  figure.style.setProperty('--shade',-x*power*18+'px')
  stage.style.setProperty('--drift',-x*power*16+'px')
 }
 function track(e){
  if(!e.isPrimary||reduce.matches)return
  clearTimeout(release)
  last=e
  if(!frame)frame=requestAnimationFrame(apply)
 }
 stage.addEventListener('pointermove',track,{passive:true})
 stage.addEventListener('pointerdown',track,{passive:true})
 stage.addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')release=setTimeout(reset,280)})
 stage.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')reset()})
 stage.addEventListener('pointercancel',reset)
 window.addEventListener('scroll',reset,{passive:true})
 window.addEventListener('blur',reset)
 reduce.addEventListener('change',reset)
 new MutationObserver(reset).observe(stage,{attributeFilter:['data-layout']})
})()
