;(()=>{
 const stage=document.querySelector('#cinema')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const save=navigator.connection?.saveData
 if(stage){
  const toggle=stage.querySelector('button')
  const cache=new Map()
  const clips=document.body.hasAttribute('data-tour')?'/tour/december/':'/december/'
  let current,manual=false
  function label(){
   const paused=!current||current.paused
   toggle.classList.toggle('still',paused)
   toggle.setAttribute('aria-label',paused?'Play film':'Pause film')
  }
  function play(){
   if(!current||document.hidden||document.querySelector('dialog[open]'))return
   if(!current.src)current.src=current.dataset.file
   current.play().catch(label)
  }
  function sync(){
   const clip=location.hash==='#class'?'class':location.hash==='#social'?'together':null
   if(current?.dataset.clip!==clip){
    current?.pause()
    current?.remove()
    current=null
    stage.hidden=!clip
    if(!clip)return
    manual=reduced.matches||save
    if(!cache.has(clip)){
     const v=document.createElement('video')
     v.dataset.clip=clip
     v.dataset.file=clips+clip+'.mp4'
     v.muted=v.defaultMuted=v.playsInline=v.loop=true
     v.preload='none'
     v.poster=clips+clip+'.webp'
     v.setAttribute('aria-label',clip==='class'?'Mat class at the December Social':'Group warm-up and local vendor tables')
     v.onplaying=v.onpause=label
     cache.set(clip,v)
    }
    current=cache.get(clip)
    stage.prepend(current)
    label()
   }
   if(!current)return
   if(document.hidden||document.querySelector('dialog[open]')||manual)current.pause()
   else play()
  }
  toggle.onclick=()=>{
   manual=!current.paused
   if(manual)current.pause()
   else play()
  }
  reduced.addEventListener('change',()=>{manual=reduced.matches;sync()})
  document.addEventListener('visibilitychange',sync)
  new MutationObserver(sync).observe(document.body,{subtree:true,attributes:true,attributeFilter:['data-page','open']})
  addEventListener('pageshow',sync)
  addEventListener('pagehide',()=>current?.pause())
  sync()
 }
})()
