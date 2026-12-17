import {ticketSound} from './ticket-sound.js'
const cue=ticketSound(document.createElement('button'))
const $=s=>document.querySelector(s)
const preview=document.body.hasAttribute('data-tour')
const form=$('#sendIdea'),dialog=$('#composeIdea'),paper=$('#ideas .notelet'),box=$('#ideas .boxArt')
const submit=$('#postIdea'),start=$('#newIdea'),message=$('#ideaError')
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
const motion=async(el,frames,ms)=>{
 if(!reduced.matches&&el.animate)await el.animate(frames,{duration:ms,easing:'cubic-bezier(.23,.75,.26,1)'}).finished.catch(()=>{})
}
new IntersectionObserver(([e])=>e.target.classList.toggle('visible',e.isIntersecting)).observe($('.ideaScene'))
let busy=false
function write(){
 if(busy)return
 cue('page')
 dialog.showModal()
 dialog.scrollTop=0
}
box.onclick=start.onclick=write
dialog.querySelector('.close').onclick=()=>{if(!busy)dialog.close()}
dialog.oncancel=e=>{if(busy)e.preventDefault()}
async function deliver(d){
 const first=d.author.trim().split(/\s+/)[0]
 paper.firstChild.textContent='With love, '+first
 await motion(dialog,[{opacity:1,transform:'none'},{opacity:0,transform:'translateY(15px) rotate(-4deg) scale(.87)'}],240)
 dialog.close()
 if(!$('#ideas').hidden)box.scrollIntoView({block:'center',behavior:'instant'})
 cue('page')
 await motion(paper,[{transform:'translateY(-55%) rotate(7deg)',opacity:0},{transform:'translateY(-36%) rotate(-3deg)',opacity:1,offset:.35},{transform:'translateY(-16%) rotate(1deg)',offset:.62},{transform:'translateY(100%)',opacity:1}],1100)
 paper.style.visibility='hidden'
 cue('seal')
 const text='It’s in the box, '+first+'!'
 $('#ideaThanks').textContent=text
 $('#ideaLine').textContent=text+' Thank you for helping shape our next Social.'
 $('#ideaHint').textContent=preview?'Preview only · Your note was not sent.':d.permission?'Your note is eligible for a feature.':'Your note is private to the hosts.'
 start.textContent='Write another note'
 form.reset()
 await motion($('.ideaAction'),[{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],480)
 paper.firstChild.textContent='Dear Pilates Social,'
 paper.style.visibility=''
 await motion(paper,[{transform:'translateY(100%)'},{transform:'rotate(-6deg)'}],550)
}
form.onsubmit=async e=>{
 e.preventDefault()
 if(busy)return
 const d=Object.fromEntries(new FormData(form))
 d.permission=form.elements.permission.checked
 busy=true
 cue('press')
 submit.disabled=true;submit.textContent='Sending…'
 message.hidden=true
 for(const el of form.elements)el.disabled=true
 try{
  if(preview){await deliver(d);return}
  const res=await fetch('/api/ideas',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(d),signal:AbortSignal.timeout(12000)})
  if(!res.ok||!(await res.json()).received)throw Error(res.status)
  await deliver(d)
 }catch(err){
  message.textContent=err.message==='400'?'Please include a name and an idea.':err.message==='429'?'Please wait a little before adding another note.':'We couldn’t confirm delivery. Your note is still here. Try again.'
  message.hidden=false
 }finally{
  busy=false
  for(const el of form.elements)el.disabled=false
  submit.textContent='Drop in the box'
 }
}
async function featured(){
 const res=await fetch('/api/ideas',{cache:'no-store'})
 if(!res.ok)return
 const {features}=await res.json()
 if(!features?.length)return
 let i=0
 const show=()=>{
  const n=features[i++%features.length]
  $('#spotlight blockquote').textContent='“'+n.idea+'”'
  $('#spotlight .signed').textContent=n.author
  motion($('#spotlight blockquote'),[{opacity:.1},{opacity:1}],380)
 }
 show()
 $('#spotlight').hidden=false
 $('#moreNotes').hidden=features.length===1
 $('#moreNotes').onclick=show
}
if(!preview)featured().catch(()=>{})
