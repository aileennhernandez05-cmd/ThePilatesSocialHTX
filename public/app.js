const $=s=>document.querySelector(s)
const info=$('#details')
const tourMode=document.body.hasAttribute('data-tour')
const january=document.body.hasAttribute('data-january')
if(january&&'scrollRestoration' in history)history.scrollRestoration='manual'
let eventName='Candlelight with a View',eventWhen='January 22 · 7 PM'
let candlelight=document.body.classList.contains('night')
function theme(){
 const show=candlelight&&slide===0&&(position===0||position===3)
 const crossing=document.body.classList.contains('night')&&!show&&!holidayFrame()&&!position&&motion.matches
 document.body.classList.toggle('night',show)
 if(crossing){
  // Let the candlelight fade before the incoming subject settles.
  for(const selector of ['.studio','.backtype','#discover']){
   $(selector).animate([{opacity:0},{opacity:1}],{delay:260,duration:680,easing:'ease-in-out',fill:'backwards'})
  }
 }
 $('#nightCopy').inert=!show
 document.querySelector('meta[name=theme-color]').content=show?'#faefd9':holidayFrame()?'#650e23':'#fbe1e5'
}
const motion=matchMedia('(prefers-reduced-motion: no-preference)')

const sharing=$('#sharing')
const invite=async()=>{
 if(navigator.share){
 try{await navigator.share({title:eventName,text:sharing.querySelector('p').textContent,url:sharing.querySelector('input').value});return}
 catch(e){if(e.name==='AbortError')return}
 }
 sharing.querySelector('input').hidden=true
 $('#copy').textContent='Copy invitation'
 sharing.showModal()
}
$('#sharing .close').onclick=()=>sharing.close()
$('#copy').onclick=async()=>{
 const field=sharing.querySelector('input')
 try{await navigator.clipboard.writeText(sharing.querySelector('p').textContent+' '+field.value);$('#copy').textContent='Invitation copied'}
 catch{field.hidden=false;field.focus();field.select();$('#copy').textContent='Copy the selected link above'}
}
document.querySelectorAll('.invite,#share').forEach(b=>b.onclick=invite)
const tickets=()=>location.assign(tourMode?'/tour/tickets':'/tickets')
for(const box of [sharing,info]){
 box.addEventListener('click',e=>{
  if(e.target!==box)return
  const r=box.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)box.close()
 })
}
const panels=[...document.querySelectorAll('.scene')],images=[...document.querySelectorAll('.studio figure')]
const prev=$('#prev'),next=$('#next'),letter=$('.letter'),stage=$('#event')
const routes=['#top','#class','#social','#events','#about','#mistletoe','#vendors','#ideas']
const names=['Houston Mat Pilates Pop-Ups','The class','Our social','Events','About us','Mats & Mistletoe','Vendors','The idea box']
function eventMark(title,name=eventName){
 title.setAttribute('aria-label',name)
 if(name!=='Galentine and Mimosas'){
  title.classList.add('customName')
  title.replaceChildren(document.createElement('span'))
  title.firstChild.className='nameLine'
  title.firstChild.textContent=name
  return
 }
 title.classList.add('eventMark')
 title.innerHTML='<span class="nameLine" aria-hidden="true">Galentine</span> <span class="toastLine" aria-hidden="true"><em>&amp;</em> Mimosas</span>'
 const line=title.firstElementChild
 line.replaceChildren(...Array.from(line.textContent,(letter,i)=>{
  const glyph=document.createElement('b')
  glyph.style.setProperty('--order',i)
  glyph.textContent=letter
  return glyph
 }))
}

eventMark(document.querySelector('#upcoming .subhead'))

const socialImage=images[3].querySelector('img')
const friendsAlt=socialImage.alt
const hero=$('#cover'),nightCTA=$('#nightCopy a')
let position=0,slide=0,timer,touch
// The event shortcuts and inner pages continue to use the original image indices.
const december=images.length+1
const holidayFrame=()=>january&&!position&&slide===december
const reelOrder=()=>january&&candlelight&&document.getElementById('mistletoeSlide')?[0,december,1,2,3,images.length]:null
const art=index=>images[index%images.length]
const teaser=()=>candlelight&&slide===images.length
let inView=true
function schedule(){
 clearTimeout(timer)
 if(exiting||!inView||position||document.hidden||document.querySelector('dialog[open]')||touch)return
 if(!january&&(!motion.matches||nightCTA?.matches(':focus-visible')))return
 const dwell=january?(slide===0?7500:holidayFrame()||teaser()?5000:4500):(slide===0?3600:teaser()?2650:2150)
 timer=setTimeout(()=>{
  if(inView&&!touch&&!document.hidden)step(1)
 },dwell)
}
const headline=hero.querySelector('h1'),kicker=hero.querySelector('.eyebrow')
const portrait=matchMedia('(max-aspect-ratio:11/10)')
let target=0,exiting=false,revision=0
const easeOut='cubic-bezier(.16,1,.3,1)'
function artDirect(title,index){
 title.dataset.type=['brunch','machine','mat','social'][index]
 const word=title.querySelector('i')
 if(index===3){
  word.innerHTML+=' <svg class="signature" aria-hidden="true" viewBox="0 0 240 25"><path pathLength="1" d="M4 19Q100 -2 230 10Q249 12 202 15L136 21"/></svg>'
 }
}
for(const [id,n] of [['movement',2],['together',3]]){
 const h=$('#'+id+' .subhead')
 h.innerHTML=h.innerHTML.replace(/^(.+?) <i>/,'<span>$1</span> <i>').replace('>social<','>Social<')
 artDirect(h,n)
}
const words=[...document.querySelectorAll('.motionWord')]
const captions=['','Reformer Pilates','Mat Pilates','After class']
let lastHome=0
function caption(){
 kicker.textContent=holidayFrame()?'Mats & Mistletoe':teaser()?'February · Coming soon':slide?captions[slide]:eventWhen+' · Mat Pilates · Houston'
}
eventMark(headline,candlelight?'Galentine and Mimosas':eventName)
function render(index,dir=1){
 const changed=index!==slide
 slide=target=index
 theme()
 stage.style.setProperty('--direction',dir)
 stage.classList.toggle('teaser',teaser())
 if(january){
  stage.classList.toggle('mistletoe',holidayFrame())
  stage.dataset.reel=holidayFrame()?'mistletoe':teaser()?'february':['january','reformer','mat','social'][slide]
  $('#cover').inert=holidayFrame()
  $('#discover').inert=holidayFrame()
 }
 const showTitle=!position&&(teaser()||(!slide&&!candlelight))
 stage.dataset.layout=['right','diagonal','left','center'][slide%images.length]
 images.forEach(fig=>{
  const active=!holidayFrame()&&art(slide)===fig&&!(candlelight&&!slide)
  fig.classList.toggle('shown',active)
  fig.setAttribute('aria-hidden',!active)
 })
 words.forEach((word,i)=>word.classList.toggle('current',!position&&i+1===slide))
 headline.classList.toggle('current',showTitle)
 headline.setAttribute('aria-hidden',!showTitle)
 if(!position){
  lastHome=index
  caption()
  if(changed&&motion.matches)kicker.animate([{opacity:0,translate:'0 5px'},{opacity:1,translate:'0 0'}],{duration:320,easing:easeOut})
 }
 exiting=false
 schedule()
}
function show(index){
 revision++
 render(index)
}
async function step(direction){
 if(position||document.querySelector("dialog[open]"))return
 clearTimeout(timer)
 const order=reelOrder()
 const count=order?.length||images.length+Number(candlelight)
 const nextIndex=((order?order.indexOf(target):target)+direction+count)%count
 target=order?order[nextIndex]:nextIndex
 const version=++revision
 exiting=true
 const img=art(target).querySelector('img')
 if(target!==december&&!(candlelight&&target===0)&&!img.complete){
  // A slow connection must not stall the entire carousel.
  const ready=img.decode().catch(()=>{})
  if(january)await Promise.race([ready,new Promise(resolve=>setTimeout(resolve,480))])
  else await ready
 }
 if(version!==revision)return
 if(document.hidden||document.querySelector('dialog[open]')||touch){
  target=slide
  exiting=false
  schedule()
  return
 }
 render(target,direction)
}
motion.addEventListener('change',()=>show(slide))
document.addEventListener('visibilitychange',schedule)
if(january){
 addEventListener('pagehide',()=>clearTimeout(timer))
 addEventListener('pageshow',e=>{if(e.persisted)schedule()})
}
new MutationObserver(schedule).observe(document.body,{subtree:true,attributeFilter:['open']})
function display(){
 window.scrollTo(0,0)
 position=Math.max(0,routes.indexOf(location.hash))
 const about=position===4
 const still=images[0].querySelector('img')
 const source='toast.webp'
 if(still.getAttribute('src')!==source)still.src=source
 still.alt='Two sparkling mimosas with a cherry satin bow'
 const photo=about?'seated.webp':'friends.webp'
 if(socialImage.getAttribute('src')!==photo){
  socialImage.src=photo
  socialImage.alt=about?'A woman sitting back on a pink Pilates mat':friendsAlt
 }
 stage.hidden=position>=5
 $('#winter').hidden=position!==0&&position!==5
 $('#vendors').hidden=position!==6
 $('#ideas').hidden=position!==7&&position!==0
 document.body.dataset.page=String(position)
 document.body.classList.toggle("holiday",position===5)
 panels.forEach((p,n)=>p.hidden=position!==n)
 document.title=names[position]+' | The Pilates Social HTX'
 document.querySelectorAll('nav a,.items a').forEach(link=>link.setAttribute('aria-current',link.hash===routes[position]?'page':'false'))
 stage.classList.toggle('inside',!!position)
 show(location.hash==='#reformer'?1:[lastHome,2,3,0,3,2,0,0][position])
}
function go(i){if(location.hash===routes[i])display();else location.hash=routes[i]}
addEventListener('hashchange',()=>{
 touch=null
 tracking=false
 images.forEach(fig=>fig.style.transform='')
 if(!motion.matches||!document.startViewTransition||document.querySelector('dialog[open]'))return display()
 document.startViewTransition(display)
})
display()
const drawer=$('#drawer'),love=$('#love')
function closeBox(box){
 if(!box.open)return
 if(!motion.matches){box.close();return}
 const a=box.animate([{opacity:1},{opacity:0,transform:box===drawer?'translateX(-40px)':'translateY(14px)'}],{duration:180,easing:'ease-in'})
 a.onfinish=()=>box.close()
}
$('#menu').onclick=()=>drawer.showModal()
document.querySelectorAll('#eventInvite,.mail,#discover').forEach(b=>b.onclick=openLetter)
function openLetter(){
 love.showModal()
 love.scrollTop=0
 
 letter.classList.remove('open')
 void letter.offsetWidth
 requestAnimationFrame(()=>requestAnimationFrame(()=>letter.classList.add('open')))
 letter.setAttribute('aria-expanded','true')
 letter.setAttribute('aria-label',eventName+' · Explore the class')
 $('.hint').textContent='Explore the class'
}
$('#updates').onclick=tickets

$('.faq').onclick=()=>info.showModal()
$('#love .dismiss').onclick=()=>closeBox(love)
$('#drawer .dismiss').onclick=()=>closeBox(drawer)
drawer.querySelectorAll('a').forEach(link=>link.addEventListener('click',()=>drawer.close()))
prev.onclick=()=>{drawer.close();info.showModal()}
$('#details .close').onclick=()=>info.close()
next.textContent=$('#pass').textContent='View tickets'
next.onclick=()=>{drawer.close();tickets()}
$('#pass').onclick=()=>{love.close();tickets()}

letter.onclick=()=>{love.close();go(1)}
document.querySelectorAll('a[href^="#"]').forEach(link=>link.addEventListener('click',()=>{if(location.hash===link.hash)window.scrollTo({top:0,behavior:motion.matches?'smooth':'instant'})}))
// Safari changes its visible height while the toolbar slides. Only pause
// the clock when the guest has actually scrolled away from the cover.
const threshold=january ? .65 : .35
new IntersectionObserver(([entry])=>{
 const next=entry.intersectionRatio>=threshold
 if(next===inView)return
 inView=next
 schedule()
},{threshold}).observe(stage)
for(const box of [love,drawer]){
 box.addEventListener('click',e=>{
  const r=box.getBoundingClientRect()
  if(e.target===box&&(e.clientX>r.right||e.clientY<r.top||e.clientX<r.left||e.clientY>r.bottom))closeBox(box)
 })
}
document.addEventListener('keydown',e=>{
 if(position||document.querySelector('dialog[open]'))return
 if(e.key==='ArrowLeft')step(-1)
 if(e.key==='ArrowRight')step(1)
})
if(!january){
 for(const type of ['pointerenter','focus'])nightCTA?.addEventListener(type,()=>clearTimeout(timer))
 for(const type of ['pointerleave','blur'])nightCTA?.addEventListener(type,schedule)
}
stage.addEventListener('touchstart',e=>{
 const p=e.touches[0]
 if(position||e.touches.length!==1||p.clientX<22||p.clientX>innerWidth-22)return
 touch=p
 schedule()
},{passive:true})
let tracking=false
stage.addEventListener('touchmove',e=>{
 if(!touch||position||exiting||!motion.matches||e.touches.length!==1)return
 const dx=e.touches[0].clientX-touch.clientX,dy=e.touches[0].clientY-touch.clientY
 if(!tracking&&(Math.abs(dx)<9||Math.abs(dx)<Math.abs(dy)*1.35))return
 tracking=true
 const x=Math.tanh(dx/innerWidth*2)*32
 art(slide).style.transform='translate(-50%,-50%) translateX('+x+'px)'
},{passive:true})
function finish(e){
 if(!touch)return
 const dx=e.changedTouches[0].clientX-touch.clientX,dy=e.changedTouches[0].clientY-touch.clientY
 if(tracking){
  const fig=art(slide),start=getComputedStyle(fig).transform
  fig.style.transform=''
  fig.animate([{transform:start},{transform:'translate(-50%,-50%)'}],{duration:440,easing:easeOut})
  tracking=false
 }
 touch=null
 if(e.type==='touchend'&&Math.abs(dx)>Math.max(32,Math.abs(dy)*1.25))step(-Math.sign(dx))
 else schedule()
}
stage.addEventListener('touchend',finish)
stage.addEventListener('touchcancel',finish)

function configure(e){
 candlelight=!!e.candlelight
 theme()
 eventName=e.title
 eventWhen=e.date?new Date(e.date+'T12:00:00').toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}):e.when

 names[0]='Houston Mat Pilates Pop-Ups'
 const line=candlelight?'January 22 · 7 PM · Forme HTX':eventWhen+' · Houston'
 $('#sharing input').value=location.origin+'/tickets'
 if(candlelight)nightCTA.textContent=e.mode==='live'&&e.window==='open'?'Get tickets · $'+((e.price+e.fee)/100).toFixed(2):'View tickets'
 if(e.window==='ended')$('#details details:nth-of-type(4) p').textContent='This event has ended.'

 if(!position)document.title=names[0]+' | The Pilates Social HTX'
 caption()
 if(!candlelight){
  if(slide===images.length||!slide)show(0)
  for(const el of document.querySelectorAll('#cover h1,#upcoming .subhead')){el.classList.remove('customName','eventMark');eventMark(el)}
  $('#together .copy').textContent='Meet the girls on the mats beside you. Stay for a photo together.'
 }
 $('#upcoming .eyebrow').textContent=line
 $('#upcoming .copy').textContent='Mat Pilates · '+(e.venue||'Venue to come')
 $('#format p').textContent=eventName+' is a mat class.'
 $('#format+details p').textContent=line+' · '+(e.venue||'Venue to come')
 if(e.mode==='live'&&e.window==='open'){
  $('#details details:nth-of-type(4) p').textContent='Choose a class on the tickets page to check availability.'
 }
 $('#sharing p').textContent=candlelight?'Candlelight with a View at Forme HTX, January 22 at 7 PM. Want to join me?':'Want to join me for '+eventName+'? '+line+'. '+(e.mode==='live'?'Book your spot.':'Check the ticket page for updates.')
 $('.card b').textContent=eventName
 $('.card b').style.whiteSpace='normal'
 $('.card b').style.fontSize=Math.min(8,170/eventName.length)+'cqw'
 $('.card b+span').textContent='Mat Pilates · '+line
 $('.mail').setAttribute('aria-label','Open your '+eventName+' invitation')
 $('#love').setAttribute('aria-label',eventName+' invitation')
}
const refreshSocial=()=>fetch('/api/event',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(e=>{if(e)configure(e)}).catch(()=>{})
if(tourMode){
 $('#sharing input').value=location.origin+'/tour/tickets'
}else{
 refreshSocial()
 addEventListener('pageshow',e=>{if(e.persisted)refreshSocial()})
}
