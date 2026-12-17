(()=>{
 const winter=document.querySelector('#winter'),wire=winter.querySelector('.wire'),path=wire.querySelector('path')
 for(let i=0;i<37;i++){
  const pt=path.getPointAtLength(path.getTotalLength()*i/36)
  const bulb=document.createElementNS(wire.namespaceURI,'circle')
  bulb.setAttribute('cx',pt.x)
  bulb.setAttribute('cy',pt.y)
  bulb.setAttribute('r',i%3?2.7:3.6)
  bulb.style.animationDelay=(-i*.41)+'s'
  wire.append(bulb)
 }
 const snow=winter.querySelector('.snow')
 for(let i=0;i<76;i++){
  const flake=document.createElement('span')
  flake.style.cssText='left:'+Math.random()*100+'%;width:'+(1+Math.random()*4)+'px;animation-duration:'+(8+Math.random()*14)+'s;animation-delay:-'+Math.random()*23+'s;opacity:'+(Math.random()*.7+.2)
  snow.append(flake)
 }
 new IntersectionObserver(([e])=>winter.classList.toggle('visible',e.isIntersecting),{threshold:.12}).observe(winter)
 const head=document.querySelector('header')
 function update(){
  const y=winter.getBoundingClientRect()
  head.classList.toggle('dark',y.top<48&&y.bottom>48)
  head.classList.toggle('raised',scrollY>65)
 }
 addEventListener('scroll',update,{passive:true})
 addEventListener('hashchange',()=>requestAnimationFrame(update))
 addEventListener('load',update)
 update()
})()

;(()=>{
 const album=document.querySelector('#album'),strip=document.querySelector('#strip'),prints=document.querySelector('#prints')
 const shots=[
  ['mistletoe.webp','Watch the holiday class at Forme HTX'],
  ['welcome.webp','Watch the holiday setup at Forme HTX'],
  ['mirror.webp','The Pilates Social mirror overlooking Houston'],
  ['bloom.jpg','Bold Bloom grip socks and folded towels'],
  ['totes.webp','Embroidered Pilates totes and holiday shirts'],
  ['socks.webp','Patterned grip socks on the vendor table'],
  ['table.webp','Gift bags and refreshments beneath the hand-painted banner'],
  ['skyline.webp','The Houston skyline through the studio windows']
 ]
 let current=0,frame
 const films=[]
 function select(index){
  current=index
  Array.from(strip.children).forEach((button,i)=>{
   button.setAttribute('aria-current',String(i===index))
   prints.children[i].classList.toggle('selected',i===index)
  })
  films.forEach((film,i)=>{
   if(i!==index||!album.open||document.hidden)film.pause()
   else if(!navigator.connection?.saveData&&!matchMedia('(prefers-reduced-motion:reduce)').matches)film.play().catch(()=>{})
  })
 }
 function move(i,instant=false){
  const item=prints.children[i]
  if(!item)return
  prints.scrollTo({left:item.offsetLeft-(prints.clientWidth-item.clientWidth)/2,behavior:instant||matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})
 }
 function build(){
  shots.forEach(([name,label],i)=>{
   const image='december/'+name
   const button=document.createElement('button')
   button.setAttribute('aria-label',label)
   button.innerHTML='<img alt="" src="'+image+'">'
   button.onclick=()=>{move(i);if(films[i]&&current===i)films[i].play().catch(()=>{})}
   strip.append(button)
   const panel=document.createElement('button')
   panel.setAttribute('aria-label',i>1?label:'Play or pause · '+label)
   if(i>1)panel.innerHTML='<img alt="" src="'+image+'">'
   else{
    const film=document.createElement('video')
    films.push(film)
    film.preload='none'
    film.poster=image
    film.playsInline=film.muted=film.loop=true
    film.src=i?'december/social.mp4':'december/mistletoe.mp4'
    film.onplaying=()=>panel.classList.remove('paused')
    film.onpause=()=>panel.classList.add('paused')
    panel.className='paused'
    panel.append(film)
   }
   panel.onclick=()=>{
    if(i!==current)return move(i)
    const film=films[i]
    if(film){if(film.paused)film.play().catch(()=>{});else film.pause()}
   }
   panel.tabIndex=i?-1:0
   prints.append(panel)
  })
 }
 prints.onscroll=()=>{
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(()=>{
   if(!album.open)return
   const center=prints.scrollLeft+prints.clientWidth/2
   const index=Array.from(prints.children).findIndex(p=>Math.abs(p.offsetLeft+p.offsetWidth/2-center)<p.offsetWidth/2)
   if(index>=0&&current!==index)select(index)
  })
 }
 document.querySelector('#watch').onclick=()=>{
  if(!films.length)build()
  album.showModal()
  move(0,true)
  films[0].currentTime=0
  select(0)
 }
 album.querySelector('.dismiss').onclick=()=>album.close()
 album.onclose=()=>films.forEach(f=>f.pause())
 document.addEventListener('visibilitychange',()=>{if(document.hidden)films.forEach(f=>f.pause())})
 album.onkeydown=e=>{
  if(['ArrowRight','ArrowLeft'].includes(e.key)){
   e.preventDefault()
   move(current+(e.key==='ArrowRight'?1:-1))
  }
 }
 window.addEventListener('resize',()=>{if(album.open)move(current,true)})
 window.addEventListener('hashchange',()=>{if(album.open)album.close()})
})()

// A loose pair of sleigh-bell shakes. Each pellet bounces against a shell
// with its own split, inharmonic modes. No audio download or autoplay loop.
;(()=>{
 const winter=document.querySelector('#winter'),bells=winter.querySelector('.bells')
 const Context=window.AudioContext||window.webkitAudioContext
 const ring=document.querySelector('#ringBells')
 if(!Context||!window.IntersectionObserver){ring.hidden=true;bells.disabled=true;return}
 let ctx,buffer,source,gain,inside=false,played=false,last=-Infinity
 function sleigh(){
  const rate=ctx.sampleRate,b=ctx.createBuffer(1,Math.ceil(rate*1.65),rate),out=b.getChannelData(0)
  let seed=1122
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
  for(const [beat,force] of [[.015,.86],[.167,.49],[.42,1],[.605,.43]]){
   for(const pitch of [1264,1638,2083,2370,2835]){
    let at=beat+rand()*.062
    for(let hit=0;hit<4;hit++){
     const volume=force*(.52+rand()*.48)*.55**hit
     const start=Math.floor(at*rate)
     for(const [ratio,level,decay] of [[1,1,.114],[1.019,.58,.092],[1.63,.64,.076],[2.24,.37,.046],[3.16,.18,.032]]){
      const hz=pitch*ratio
      if(hz>rate*.46)continue
      const w=2*Math.PI*hz/rate,tail=Math.exp(-1/(rate*decay))
      const a=2*Math.cos(w)*tail,r=tail*tail
      let x=0,y=volume*level*Math.sin(w)
      for(let i=start,n=Math.min(out.length,start+Math.ceil(rate*decay*7));i<n;i++){
       out[i]+=x
       const next=a*x-r*y
       y=x;x=next
      }
     }
     for(let i=0;i<rate*.008;i++)out[start+i]+=(rand()-.5)*volume*Math.exp(-i/(rate*.0018))
     at+=.009+rand()*.025
    }
   }
  }
  let peak=0
  for(const x of out)peak=Math.max(peak,Math.abs(x))
  for(let i=0;i<out.length;i++)out[i]=.85*Math.tanh(1.85*out[i]/peak)
  return b
 }
 function play(manual=false){
  if((!manual&&(!inside||played))||ctx?.state!=='running'||document.hidden||document.querySelector('dialog[open]'))return
  played=true
  if(!manual&&performance.now()-last<2200)return
  fade()
  last=performance.now()
  buffer??=sleigh()
  source=ctx.createBufferSource()
  gain=ctx.createGain()
  source.buffer=buffer
  source.connect(gain).connect(ctx.destination)
  source.start()
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
   bells.querySelector('img').animate([{rotate:'0deg'},{rotate:'-8deg',offset:.12},{rotate:'7deg',offset:.26},{rotate:'-10deg',offset:.51},{rotate:'5deg',offset:.7},{rotate:'0deg'}],{duration:840,easing:'ease-in-out'})
 }
 function unlock(manual=false){
  try{
   ctx??=new Context()
   if(ctx.state==='running')play(manual)
   else ctx.resume().then(()=>play(manual)).catch(()=>{})
  }catch{}
 }
 function fade(){
  if(!source)return
  const t=ctx.currentTime
  gain.gain.setTargetAtTime(0,t,.024)
  source.stop(t+.12)
  source=null
 }
 for(const el of [bells,ring])el.addEventListener('click',()=>unlock(true))
 for(const type of ['touchend','click','keydown','pointerdown'])addEventListener(type,e=>{
  if(e.target.closest?.('.bells,#ringBells,#watch'))return
  unlock()
 },{passive:true})
 new IntersectionObserver(([entry])=>{
  if(entry.intersectionRatio>=.35){inside=true;if(ctx)unlock()}
  if(entry.intersectionRatio<.08){inside=false;played=false;fade()}
 },{threshold:[0,.08,.35]}).observe(winter.querySelector('.season'))
 document.addEventListener('visibilitychange',()=>{if(document.hidden)fade()})
 document.querySelector('#watch').addEventListener('click',fade)
 addEventListener('pagehide',fade)
})()
