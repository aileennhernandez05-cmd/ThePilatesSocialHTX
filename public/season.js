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
  ['welcome.webp','Watch the film of the holiday setup at Forme HTX'],
  ['mirror.webp','The Pilates Social mirror overlooking Houston'],
  ['bloom.jpg','Bold Bloom grip socks and folded towels'],
  ['totes.webp','Embroidered Pilates totes and holiday shirts'],
  ['socks.webp','Patterned grip socks on the vendor table'],
  ['table.webp','Gift bags and refreshments beneath the hand-painted banner'],
  ['skyline.webp','The Houston skyline through the studio windows']
 ]
 let current=0,film,frame
 function select(index){
  current=index
  Array.from(strip.children).forEach((button,i)=>{
   button.setAttribute('aria-current',String(i===index))
   prints.children[i].classList.toggle('selected',i===index)
  })
  if(index)film.pause()
  else if(album.open&&!document.hidden)film.play().catch(()=>{})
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
   button.onclick=()=>{move(i);if(!i&&current===0)film.play().catch(()=>{})}
   strip.append(button)
   const panel=document.createElement('button')
   panel.setAttribute('aria-label',i?label:'Play or pause the event film')
   if(i)panel.innerHTML='<img alt="" src="'+image+'">'
   else{
    film=document.createElement('video')
    film.poster=image
    film.playsInline=film.muted=film.loop=true
    film.src='december/social.mp4'
    film.onplaying=()=>panel.classList.remove('paused')
    film.onpause=()=>panel.classList.add('paused')
    panel.className='paused'
    panel.append(film)
   }
   panel.onclick=()=>{
    if(i!==current)return move(i)
    if(!i){if(film.paused)film.play().catch(()=>{});else film.pause()}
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
  if(!film)build()
  album.showModal()
  move(0,true)
  film.currentTime=0
  select(0)
 }
 album.querySelector('.dismiss').onclick=()=>album.close()
 album.onclose=()=>film.pause()
 album.onkeydown=e=>{
  if(['ArrowRight','ArrowLeft'].includes(e.key)){
   e.preventDefault()
   move(current+(e.key==='ArrowRight'?1:-1))
  }
 }
 window.addEventListener('resize',()=>{if(album.open)move(current,true)})
 window.addEventListener('hashchange',()=>{if(album.open)album.close()})
})()
