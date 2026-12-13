;(()=>{
 const stage=document.querySelector('#cinema')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const save=navigator.connection?.saveData
 if(stage){
  const toggle=stage.querySelector('button')
  const cache=new Map()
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
     v.dataset.file='/december/'+clip+'.mp4'
     v.muted=v.defaultMuted=v.playsInline=v.loop=true
     v.preload='none'
     v.poster='/december/'+clip+'.webp'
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
 const screen=document.querySelector('#screen')
 if(screen){
  const v=screen.querySelector('video')
  document.querySelector('#peek').onclick=()=>{
   screen.showModal()
   if(!v.src){
    v.poster='/december/mistletoe.webp'
    v.src='/december/mistletoe.mp4'
   }
   v.currentTime=0
   v.play().catch(()=>{})
  }
  document.querySelector('#exitFilm').onclick=()=>screen.close()
  screen.onclose=()=>v.pause()
  screen.onclick=e=>{if(e.target===screen)screen.close()}
  document.addEventListener('visibilitychange',()=>{if(document.hidden)v.pause()})
 }
})()
