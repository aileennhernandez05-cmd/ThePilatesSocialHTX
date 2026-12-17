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

// Edited CC0 recordings from Versilian Community Sample Library, Sleigh Bells:
// sleighbell2_shake1.wav and Sleighbells_Hit_rr1_Mid.wav (github.com/sgossner/VCSL).
;(()=>{
 const winter=document.querySelector('#winter'),bells=winter.querySelector('.bells')
 const Context=window.AudioContext||window.webkitAudioContext
 if(!Context||!window.IntersectionObserver){bells.disabled=true;return}
 const staged=document.body.hasAttribute('data-january')
 let ctx,clip,source,gain,inside=false,played=false,last=-Infinity,attempt=0
 function fade(){
  attempt++
  if(!source)return
  const t=ctx.currentTime
  gain.gain.setTargetAtTime(0,t,.024)
  source.stop(t+.12)
  source=null
 }
 async function play(manual){
  if(!manual&&(document.body.hasAttribute('data-music-muted')||!inside||played||performance.now()-last<2400))return
  const current=++attempt
  clip??=fetch(document.body.hasAttribute('data-tour')?'/tour/sleigh.mp3':'/sleigh.mp3').then(r=>{
   if(!r.ok)throw Error()
   return r.arrayBuffer()
  }).then(bytes=>ctx.decodeAudioData(bytes)).catch(()=>{clip=null;return null})
  const buffer=await clip
  if(!buffer||current!==attempt||ctx.state!=='running'||document.hidden||document.querySelector('dialog[open]'))return
  if(!manual&&(document.body.hasAttribute('data-music-muted')||!inside||played))return
  fade()
  played=true
  last=performance.now()
  source=ctx.createBufferSource()
  gain=ctx.createGain()
  gain.gain.value=1.85
  source.buffer=buffer
  source.connect(gain).connect(ctx.destination)
  source.start()
  if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
   bells.querySelector('img').animate([0,-7,6,-5,5,-3,2,0].map(angle=>({rotate:angle+'deg'})),{duration:1490,easing:'ease-in-out'})
 }
 function unlock(manual=false){
  try{
   ctx??=new Context()
   if(ctx.state==='running')play(manual)
   else ctx.resume().then(()=>play(manual)).catch(()=>{})
  }catch{}
 }
 if(staged)new MutationObserver(()=>{
  if(document.body.hasAttribute('data-music-muted'))fade()
 }).observe(document.body,{attributeFilter:['data-music-muted']})
 bells.addEventListener('click',()=>unlock(true))
 for(const type of ['touchend','click','keydown','pointerdown'])addEventListener(type,e=>{
  if(!e.target.closest?.('.bells,#watch'))unlock()
 },{passive:true})
 // Wait for the closing notes of January on the staging reel.
 const enter=staged ? .9 : .35,leave=staged ? .65 : .08
 new IntersectionObserver(([entry])=>{
  if(entry.intersectionRatio>=enter){inside=true;if(ctx)unlock()}
  if(entry.intersectionRatio<leave){inside=false;played=false;fade()}
 },{threshold:[0,leave,enter]}).observe(winter.querySelector('.season'))
 document.addEventListener('visibilitychange',()=>{if(document.hidden)fade()})
 document.querySelector('#watch').addEventListener('click',fade)
 addEventListener('pagehide',fade)
})()
