import {ticketSound} from './ticket-sound.js'

const $=id=>document.getElementById(id)
const stub=document.querySelector('.stub')
const sheetEdges=document.querySelectorAll('.sheets i')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const portrait=matchMedia('(max-width:780px)')
const ease='cubic-bezier(.19,.78,.2,1)'
const active=new Set()
export const cue=ticketSound($('sound'))
let lastPanel,lastSlot,fizzTimer

function animate(el,frames,duration,delay=0,cleanup){
 if(reduced.matches||!el?.animate){cleanup?.();return}
 const animation=el.animate(frames,{duration,delay,easing:ease,fill:'backwards'})
 active.add(animation)
 animation.onfinish=animation.oncancel=()=>{active.delete(animation);cleanup?.()}
}
reduced.addEventListener('change',()=>{
 if(reduced.matches)for(const anim of active)anim.cancel()
})
// Only the new surface moves. The poster, price and chosen time stay anchored.
export function enter(id){
 if(lastPanel===id)return
 const back=id==='choose'&&lastPanel==='details'
 const handoff=back||id==='details'
 lastPanel=id
 stub.dataset.entry=id
 const section=$(id)
 if(handoff||id==='receipt'){
  const heading=section.querySelector('h2')
  heading.tabIndex=-1
  heading.focus({preventScroll:true})
 }
 if(reduced.matches||id==='load')return
 if(handoff){
  const angle=back?-1:1
  const turn=portrait.matches?'rotateX('+(-angle*9)+'deg)':'rotateY('+(angle*10)+'deg)'
  stub.style.transformOrigin=portrait.matches?'center top':'left center'
  animate(stub,[{transform:'perspective(1000px) '+turn},{transform:'perspective(1000px) rotateY(0deg)'}],490)
 }
 // Stagger the copy and controls, leaving all inputs usable as soon as they appear.
 const elements=[...section.children].flatMap(el=>el.tagName==='FORM'?[...el.children]:[el])
 elements.filter(el=>!el.hidden&&!el.matches('.stamp,#holder')).forEach((el,i)=>{
  const x=handoff?(back?-14:14):0
  animate(el,[{opacity:0,translate:x+'px 9px'},{opacity:1,translate:'0 0'}],410,Math.min(i,6)*34+(id==='receipt'?110:0))
 })
}

function roll(el,old,direction){
 if(reduced.matches||!old||old===el.textContent||!el.animate)return
 const box=el.getBoundingClientRect()
 const parent=el.parentElement
 const outer=parent.getBoundingClientRect()
 parent.querySelector('.ink-'+el.id)?.remove()
 const ghost=document.createElement('span')
 ghost.className='ghost ink-'+el.id
 ghost.setAttribute('aria-hidden','true')
 const style=getComputedStyle(el)
 Object.assign(ghost.style,{top:(box.top-outer.top-parent.clientTop)+'px',right:(outer.right-box.right-parent.clientLeft)+'px',fontSize:style.fontSize,fontWeight:style.fontWeight,color:style.color,letterSpacing:style.letterSpacing,width:el.id==='quantity'?box.width+'px':'auto',textAlign:style.textAlign})
 ghost.textContent=old
 parent.append(ghost)
 animate(ghost,[{opacity:.9,translate:'0 0'},{opacity:0,translate:'0 '+(-direction*13)+'px'}],165,0,()=>ghost.remove())
 animate(el,[{opacity:0,translate:'0 '+(direction*14)+'px'},{opacity:1,translate:'0 0'}],280)
}
export function updatePaper(index,time,qty,prior){
 const label=$('foilTime')
 const oldTime=label.textContent
 label.textContent=time||'Social'
 const target=$('times').children[index]
 const old=$('times').children[lastSlot]
 if(target){
  const move=prior&&old&&target!==old
  target.style.setProperty('--tx',move?(old.offsetLeft-target.offsetLeft)+'px':'0px')
  target.style.setProperty('--ty',move?(old.offsetTop-target.offsetTop)+'px':'0px')
 }
 lastSlot=index
 sheetEdges.forEach((s,i)=>s.classList.toggle('visible',qty>i+1))
 if(!prior)return
 if(oldTime!==label.textContent){
  animate(label,[{opacity:0,translate:'0 6px'},{opacity:1,translate:'0 0'}],350)
  shine()
 }
 const dir=qty>=Number(prior.quantity)?1:-1
 for(const id of ['quantity','subtotal','fee','total'])roll($(id),prior[id],dir)
}
function shine(){
 if(reduced.matches)return
 const glass=$('glass')
 clearTimeout(fizzTimer)
 glass.classList.remove('fizz','done')
 void glass.offsetWidth
 glass.classList.add('fizz')
 fizzTimer=setTimeout(()=>{glass.classList.remove('fizz');glass.classList.add('done')},930)
}
function cheers(){
 cue('toast')
 shine()
 const pour=document.querySelector('.pour')
 animate(pour,[
  {transform:'rotate(0deg)'},
  {transform:'translateY(-6px) rotate(-3deg)',offset:.23},
  {transform:'translateY(-4px) rotate(2deg)',offset:.47},
  {transform:'none'}
 ],700)
}
$('glass').addEventListener('click',cheers)
$('guest').elements.consent.addEventListener('change',e=>cue(e.target.checked?'check':'press'))
$('guest').querySelector('summary').addEventListener('click',()=>cue('time'))
export function stamp(name){
 const receipt=$('receipt')
 receipt.classList.add('confirmed')
 const holder=$('holder')
 holder.hidden=!name
 holder.textContent=name
 const wax=receipt.querySelector('.stamp')
 const impact=reduced.matches?0:180
 cue('seal',impact/1000)
 if(reduced.matches)return
 const size=wax.offsetWidth
 for(let i=0;i<14;i++){
  const ray=document.createElement('i')
  ray.className='spark'
  wax.append(ray)
  const theta=(i/14)*Math.PI*2
  const x=Math.cos(theta)*size*(i%2 ? .88 : 1.24)
  const y=Math.sin(theta)*size*(i%2 ? .72 : .89)
  const move=(r,s)=>'translate('+x*r+'px,'+y*r+'px) scale('+s+') rotate('+(r*90)+'deg)'
  animate(ray,[{transform:move(.1,0),opacity:0},{transform:move(.78,i%2 ? .57 : 1),opacity:.93,offset:.39},{transform:move(1,0),opacity:0}],550+(i%4)*60,impact,()=>ray.remove())
 }
 shine()
}
export function clearStamp(){
 $('receipt').classList.remove('confirmed')
 $('holder').textContent=''
 $('holder').hidden=true
}
