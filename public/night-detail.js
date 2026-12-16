function candleDetails(){
 const sky=document.querySelector('#sky'), view=sky?.querySelector('#detailView')
 if(!view)return
 document.body.append(view)
 const stage=sky.parentElement, photo=view.querySelector('img')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let x=0,y=0,a=0,b=0,frame
 function animate(){
  a+=(x-a)*.12
  b+=(y-b)*.12
  sky.style.setProperty('--dx',a+'px')
  sky.style.setProperty('--dy',b+'px')
  frame=Math.abs(x-a)+Math.abs(y-b)>.02?requestAnimationFrame(animate):0
 }
 function aim(dx,dy){
  x=dx;y=dy
  if(!frame)animate()
 }
 stage.addEventListener('pointermove',e=>{
  if(view.open||reduced.matches||!document.body.classList.contains('night'))return
  const rect=stage.getBoundingClientRect()
  aim(((e.clientX-rect.left)/rect.width-.5)*16,((e.clientY-rect.top)/rect.height-.5)*10)
 })
 for(const type of ['pointerleave','pointercancel','pointerup'])stage.addEventListener(type,()=>aim(0,0))
 for(const button of sky.querySelectorAll('[data-detail]')){
  button.onclick=()=>{
   photo.src=button.dataset.detail
   photo.alt=button.querySelector('img').alt
   photo.classList.remove('full')
   view.showModal()
  }
 }
 view.onclick=e=>{
  if(e.target!==photo)return view.close()
  const box=photo.getBoundingClientRect()
  const x=(e.clientX-box.left)/box.width,y=(e.clientY-box.top)/box.height
  if(photo.classList.toggle('full')){
   photo.parentNode.scrollTo(photo.offsetWidth*x-innerWidth/2,photo.offsetHeight*y-innerHeight/2)
  }
 }
 for(const type of ['touchstart','pointermove'])view.addEventListener(type,e=>e.stopPropagation())
}
candleDetails()
