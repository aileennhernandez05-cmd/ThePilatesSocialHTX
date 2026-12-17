import {createHmac,randomBytes,randomInt} from 'node:crypto'
import {same,requireOK,hash} from './core.mjs'
import {change} from './store.mjs'

const cookie=(key,value,age)=>'__Host-'+key+'='+value+'; Secure; HttpOnly; Path=/; SameSite=Strict; Max-Age='+age
const read=(req,key)=>req.headers.get('cookie')?.split(/; */).find(s=>s.startsWith('__Host-'+key+'='))?.split('=')[1]||''
const random=()=>randomBytes(32).toString('hex')
const deviceKey=id=>'device:'+hash(id)
const sign=(cfg,value)=>createHmac('sha256',cfg.owner).update(cfg.site+'|'+value).digest('hex')
const device=req=>read(req,'studioDevice')
const trusted=async(req,cfg,store,now)=>{
 const id=device(req)
 if(!/^[a-f0-9]{64}$/.test(id))return false
 const record=await store.get(deviceKey(id))
 return record?.until>now&&record.tries<5&&same(record.owner,sign(cfg,id))
}
export async function unlocked(req,cfg,store,now){
 const [id,proof]=read(req,'studio').split('.')
 if(!/^[a-f0-9]{64}$/.test(id)||!same(proof,sign(cfg,'session:'+id)))return false
 return (await store.get('session:'+hash(id)))?.until>now
}
// Never let the caller choose the recipient or redirect owner access by changing reply-to.
function recipient(cfg){
 if(!cfg.emailKey||!cfg.from||cfg.prelaunch)return null
 if(!cfg.live)return cfg.inbox
 const address=cfg.reply?.trim().toLowerCase()
 return address&&hash(address)==='61f403613d307291eeac8b9b412b444d8a5163f1ca3950fc81068ac43c9fd15d'?address:null
}
export async function session(req,cfg,store,d,now,throttle,transport=fetch){
 const headers=new Headers({'Cache-Control':'private,no-store'})
 const finish=()=>Response.json({ok:true},{headers})
 const id=device(req)
 if(['lock','forget'].includes(d.action)){
  const sid=read(req,'studio').split('.')[0]
  if(await unlocked(req,cfg,store,now))await change(store,'session:'+hash(sid),{},r=>{r.until=0})
  headers.append('Set-Cookie',cookie('studio','',0))
  if(d.action==='forget'){
   if(await trusted(req,cfg,store,now))await change(store,deviceKey(id),{},r=>{r.until=0})
   headers.append('Set-Cookie',cookie('studioDevice','',0))
  }
  return finish()
 }
 requireOK(['password','pin','email','verify'].includes(d.action))
 await throttle()
 if(['email','verify'].includes(d.action)){
  const to=recipient(cfg)
  requireOK(to&&typeof d.pin==='string'&&/^[0-9]{4}$/.test(d.pin),400,'Use the dashboard password.')
  const proof=(token,code)=>sign(cfg,['verify',to,token,d.pin,code].join(':'))
  if(d.action==='email'){
   await change(store,'studio:mail',{sent:[]},r=>{
    r.sent=r.sent.filter(t=>t>now-3600000)
    requireOK(r.sent.length<6,429,'Too many codes this hour. Try later or use the dashboard password.')
    requireOK(!r.sent.some(t=>t>now-60000),429,'Wait one minute between requests to the Pilates inbox, then try again.')
    r.sent.push(now)
   })
   const token=random(),code=String(randomInt(1000000)).padStart(6,'0')
   await store.setJSON('verify:'+hash(token),{proof:proof(token,code),until:now+300000,tries:0},{onlyIfNew:true})
   const sent=await transport('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+cfg.emailKey,'Content-Type':'application/json'},
    body:JSON.stringify({from:cfg.from,to:[to],subject:(cfg.live?'':'[Sandbox] ')+'Verify your Studio device',
     text:'Your Pilates Social Studio code is '+code+'. It expires in 5 minutes. Only enter it on the device where you just chose a PIN. Never share this code. Ignore this email if you did not request it.'}),signal:AbortSignal.timeout(8000)})
   requireOK(sent.ok,502,'Could not send a code. Use the dashboard password.')
   headers.append('Set-Cookie',cookie('studioVerify',token,300))
   return finish()
  }
  const token=read(req,'studioVerify'),msg='Check your code or request another.'
  requireOK(/^[a-f0-9]{64}$/.test(token)&&typeof d.code==='string'&&/^[0-9]{6}$/.test(d.code),401,msg)
  const ok=await change(store,'verify:'+hash(token),{},r=>{
   requireOK(r.until>now&&r.tries<5,401,msg)
   r.tries++
   if(!same(r.proof,proof(token,d.code)))return false
   r.until=0
   return true
  })
  requireOK(ok,401,msg)
  headers.append('Set-Cookie',cookie('studioVerify','',0))
 }
 if(d.action==='password'||d.action==='verify'){
  if(d.action==='password')requireOK(typeof d.password==='string'&&same(d.password,cfg.owner),401,'Check your password.')
  if(d.pin!==undefined){
   requireOK(typeof d.pin==='string'&&/^\d{4}$/.test(d.pin))
   const token=random(),age=7*86400
   await store.setJSON(deviceKey(token),{owner:sign(cfg,token),pin:sign(cfg,token+':'+d.pin),tries:0,until:now+age*1000},{onlyIfNew:true})
   headers.append('Set-Cookie',cookie('studioDevice',token,age))
  }
 }else{
  requireOK(typeof d.pin==='string'&&/^\d{4}$/.test(d.pin)&&await trusted(req,cfg,store,now),401,'Verify this device again.')
  const good=await change(store,deviceKey(id),{},r=>{
   requireOK(r.until>now&&r.tries<5&&same(r.owner,sign(cfg,id)),401,'Verify this device again.')
   const match=same(r.pin,sign(cfg,id+':'+d.pin))
   r.tries=match?0:r.tries+1
   return match
  })
  requireOK(good,401,await trusted(req,cfg,store,now)?'Try your PIN again.':'Verify this device again.')
 }
 const sid=random()
 await store.setJSON('session:'+hash(sid),{until:now+1800000},{onlyIfNew:true})
 headers.append('Set-Cookie',cookie('studio',sid+'.'+sign(cfg,'session:'+sid),1800))
 return finish()
}

export async function signIn(req,cfg,store,now){
 const pin=await trusted(req,cfg,store,now)
 const nonce=random()
 return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#fbe1e5"><title>Studio · The Pilates Social</title>
 <style nonce="${nonce}">
 *{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at center,#fff8f5,#fbe1e5 82%);color:#551329;display:grid;min-height:100dvh;place-items:center;font:16px -apple-system,BlinkMacSystemFont,Arial,sans-serif}
 form{width:min(84vw,336px);padding:40px 0;text-align:center}svg{width:77px}h1{font:normal 38px Georgia;letter-spacing:-1.7px;margin:22px 0 26px}
 input,button{font:inherit;color:inherit}input,button[type=submit]{display:block;width:100%;border:1px solid #77183c20;background:#ffffffb3;border-radius:32px;padding:17px;text-align:center;margin:12px 0}
 #dots{display:flex;justify-content:center;gap:17px;margin:22px auto 12px}#dots i{width:13px;height:13px;border-radius:100%;border:1px solid #993754;transition:background .16s,transform .16s}
 #dots i.on{background:#801637;transform:scale(1.12)}
 #pad{--key:clamp(50px,min(20vw,10dvh),78px);display:grid;grid-template-columns:repeat(3,var(--key));gap:clamp(10px,1.8dvh,18px) clamp(15px,5vw,26px);justify-content:center;margin:12px auto}
 #pad button{height:var(--key);width:var(--key);background:#ffffff9c;border:1px solid white;border-radius:50%;font-size:27px;font-weight:400;box-shadow:0 5px 18px #68012109;touch-action:manipulation;transition:transform .16s,background .16s;-webkit-tap-highlight-color:transparent}
 #pad button:active{transform:scale(.92);background:#f3bfd0}#pad button:last-child{background:none;box-shadow:none;border:none;font-size:22px}
 #digits [role=status]{height:20px;font-size:13px}#fallback{opacity:.78}
 @media(max-height:680px){form{padding:14px 0}svg{width:52px}h1{font-size:30px;margin:8px 0}#dots{margin:12px auto 6px}}
 @media(prefers-reduced-motion:reduce){#pad button,#dots i{transition:none;transform:none!important}}
 label{font-size:14px;display:flex;align-items:center;justify-content:center;gap:7px;min-height:44px}
 button{border:none;background:none;cursor:pointer;min-height:44px;font-size:14px}button[type=submit]{background:#551329;color:white;font-size:16px}button:disabled{opacity:.55}p{font-size:14px}p:empty,[hidden]{display:none!important}
 </style><form>${logo}<h1>${pin?'Enter your PIN':'Choose your PIN'}</h1>
 <div id="digits">
 <div id="dots" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
 <div role="status" aria-live="polite"></div>
 <div id="pad" role="group" aria-label="PIN keypad">${[1,2,3,4,5,6,7,8,9,'',0,'⌫'].map(k=>k===''?'<span></span>':'<button type="button"'+(k==='⌫'?' aria-label="Delete digit"':'')+'>'+k+'</button>').join('')}</div></div>
 <div id="setup" hidden>
 <p id="hint"></p>
 <input id="code" hidden disabled required placeholder="6-digit code" aria-label="Email code" autocomplete="one-time-code" inputmode="numeric" maxlength="6" pattern="[0-9]{6}">
 <input id="password" hidden disabled required type="password" placeholder="Dashboard password" aria-label="Dashboard password" autocomplete="current-password">
 <button type="submit">Open Studio</button>
 <button type="button" id="other"></button>
 <button type="button" id="back">Start over</button></div>
 <p role="alert"></p>${pin?'<button type="button" id="fallback">Reset PIN</button>':''}</form>
 <script nonce="${nonce}">
 const form=document.querySelector('form'),error=form.querySelector('p[role]'),submit=form.querySelector('[type=submit]'),digits=form.querySelector('#digits'),statusLine=digits.querySelector('[role]')
 const $=id=>document.getElementById(id),known=${!!pin},canMail=${!!recipient(cfg)}
 let mode='pin'
 let value='',audio
 function tone(hz){
  try{
   audio ||= new (window.AudioContext||window.webkitAudioContext)()
   if(audio.state==='suspended')audio.resume().catch(()=>{})
   const at=audio.currentTime,o=audio.createOscillator(),g=audio.createGain()
   o.frequency.setValueAtTime(hz,at);o.frequency.exponentialRampToValueAtTime(hz*.62,at+.075)
   g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(.075,at+.004);g.gain.exponentialRampToValueAtTime(.0001,at+.095)
   o.connect(g).connect(audio.destination);o.start(at);o.stop(at+.1)
  }catch{}
 }
 function draw(){
  digits.querySelectorAll('i').forEach((dot,i)=>dot.classList.toggle('on',i<value.length))
  statusLine.setAttribute('aria-label',value.length+' of 4 digits entered')
 }
 function tap(k){
  if(submit.disabled||digits.hidden)return
  error.textContent=''
  if(k==='⌫')value=value.slice(0,-1)
  else if(value.length<4)value+=k
  else return
  tone(k==='⌫'?390:630);draw()
  if(value.length===4){if(known)send({action:'pin',pin:value});else setup(canMail?'email':'password')}
 }
 for(const b of form.querySelectorAll('#pad button'))b.onclick=()=>tap(b.textContent)
 document.addEventListener('keydown',e=>{
  if(digits.hidden||e.target.tagName==='INPUT'||e.metaKey||e.altKey||e.ctrlKey)return
  if(/^[0-9]$/.test(e.key)||e.key==='Backspace'){e.preventDefault();if(!e.repeat)tap(e.key==='Backspace'?'⌫':e.key)}
 })
 function setup(next){
  mode=next;digits.hidden=true;$('setup').hidden=false
  form.querySelector('h1').textContent='Verify this device'
  $('hint').textContent=next==='verify'?'Enter the code sent to the Pilates inbox for this phone.':'Verify this device to use your own PIN here for 7 days.'
  $('code').hidden=$('code').disabled=next!=='verify'
  $('password').hidden=$('password').disabled=next!=='password'
  submit.textContent=next==='email'?'Email me a code':'Open Studio'
  $('other').hidden=!canMail
  $('other').textContent=next==='password'?'Use email code':'Use dashboard password'
  if(next==='verify')$('code').focus()
 }
 $('back').onclick=()=>location.reload()
 $('other').onclick=()=>{if(!submit.disabled){error.textContent='';setup(mode==='password'?'email':'password')}}
 if(known)$('fallback').onclick=()=>send({action:'forget'})
 async function send(data){
  if(submit.disabled)return
  submit.disabled=true
  try{
   const r=await fetch('/api/admin/session',{method:'POST',headers:{'Content-Type':'application/json','X-Studio':'1'},body:JSON.stringify(data)})
   if(r.ok){
    if(data.action==='email'){submit.disabled=false;error.textContent='';setup('verify');return}
    location.reload();return
   }
   error.textContent=(await r.json()).error||'Please try again.'
  }catch{error.textContent='Check your connection and try again.'}
  submit.disabled=false;if(mode==='pin'){value='';draw()}tone(220)
 }
 form.onsubmit=e=>{
  e.preventDefault()
  if(mode==='pin')return
  send({action:mode,pin:value,password:mode==='password'?$('password').value:undefined,code:mode==='verify'?$('code').value:undefined})
 }
 </script></html>`,{status:401,headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'private,no-store','X-Robots-Tag':'noindex','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'; connect-src 'self'; style-src 'nonce-"+nonce+"'; script-src 'nonce-"+nonce+"'"}})
}

const logo=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 -697 1074 719"><path fill="#ae1c46"  d="M103.515625 0.9765625Q50.29296875 0.9765625 25.146484375 -18.5546875Q0.0 -38.0859375 0.0 -65.91796875Q0.0 -87.40234375 15.380859375 -96.923828125Q30.76171875 -106.4453125 45.8984375 -106.4453125Q53.22265625 -106.4453125 61.767578125 -101.07421875Q70.3125 -95.703125 70.3125 -83.984375Q70.3125 -74.70703125 62.01171875 -67.138671875Q53.7109375 -59.5703125 42.48046875 -59.5703125Q36.1328125 -59.5703125 30.2734375 -60.546875Q24.4140625 -61.5234375 19.53125 -64.453125V-62.01171875Q19.53125 -40.52734375 40.52734375 -26.611328125Q61.5234375 -12.6953125 97.16796875 -12.6953125Q128.41796875 -12.6953125 156.982421875 -23.4375Q185.546875 -34.1796875 219.970703125 -64.453125Q254.39453125 -94.7265625 301.513671875 -152.83203125Q348.6328125 -210.9375 417.48046875 -305.6640625Q390.13671875 -323.73046875 390.13671875 -348.6328125Q390.13671875 -370.60546875 409.1796875 -384.765625Q428.22265625 -398.92578125 449.21875 -398.92578125Q458.49609375 -398.92578125 459.9609375 -396.484375Q461.42578125 -394.04296875 461.42578125 -394.04296875Q461.42578125 -391.11328125 455.56640625 -390.13671875Q433.10546875 -386.71875 421.38671875 -372.55859375Q409.66796875 -358.3984375 409.66796875 -339.35546875Q409.66796875 -328.125 425.78125 -317.3828125L432.6171875 -326.66015625Q485.83984375 -398.4375 533.447265625 -452.63671875Q581.0546875 -506.8359375 628.173828125 -549.560546875Q675.29296875 -592.28515625 727.5390625 -627.9296875L747.55859375 -641.11328125Q719.7265625 -658.203125 676.26953125 -666.9921875Q632.8125 -675.78125 573.2421875 -675.78125Q479.98046875 -675.78125 396.728515625 -649.4140625Q313.4765625 -623.046875 250.0 -580.322265625Q186.5234375 -537.59765625 151.123046875 -487.060546875Q115.72265625 -436.5234375 117.1875 -388.18359375Q118.65234375 -348.14453125 140.625 -332.51953125Q162.59765625 -316.89453125 183.59375 -316.89453125Q218.75 -316.89453125 254.39453125 -338.37890625Q290.0390625 -359.86328125 322.509765625 -393.5546875Q354.98046875 -427.24609375 380.859375 -464.84375Q406.73828125 -502.44140625 422.607421875 -535.888671875Q438.4765625 -569.3359375 440.91796875 -589.35546875Q442.3828125 -605.95703125 447.75390625 -605.95703125Q452.63671875 -605.95703125 452.63671875 -590.8203125Q454.1015625 -548.33984375 436.03515625 -498.779296875Q417.96875 -449.21875 382.568359375 -404.78515625Q347.16796875 -360.3515625 296.38671875 -332.03125Q245.60546875 -303.7109375 182.12890625 -303.7109375Q154.78515625 -303.7109375 128.90625 -326.171875Q103.02734375 -348.6328125 102.05078125 -385.25390625Q100.5859375 -433.10546875 126.953125 -477.5390625Q153.3203125 -521.97265625 200.1953125 -560.05859375Q247.0703125 -598.14453125 307.861328125 -626.46484375Q368.65234375 -654.78515625 436.5234375 -670.654296875Q504.39453125 -686.5234375 572.265625 -686.5234375Q633.30078125 -686.5234375 681.15234375 -677.24609375Q729.00390625 -667.96875 764.16015625 -650.87890625Q794.43359375 -667.96875 817.626953125 -675.78125Q840.8203125 -683.59375 852.5390625 -683.59375Q861.81640625 -683.59375 862.3046875 -678.7109375Q862.3046875 -675.78125 860.107421875 -673.828125Q857.91015625 -671.875 849.609375 -670.8984375Q817.3828125 -664.55078125 781.73828125 -641.6015625Q821.2890625 -618.1640625 840.8203125 -585.44921875Q860.3515625 -552.734375 860.3515625 -514.6484375Q860.3515625 -469.23828125 833.984375 -426.7578125Q807.6171875 -384.27734375 762.6953125 -350.5859375Q717.7734375 -316.89453125 661.376953125 -297.119140625Q604.98046875 -277.34375 544.921875 -277.34375Q506.34765625 -277.34375 473.6328125 -284.1796875Q393.5546875 -176.7578125 327.1484375 -114.501953125Q260.7421875 -52.24609375 205.322265625 -25.634765625Q149.90234375 0.9765625 103.515625 0.9765625ZM542.96875 -290.0390625Q582.03125 -290.0390625 626.953125 -306.396484375Q671.875 -322.75390625 711.669921875 -354.98046875Q751.46484375 -387.20703125 776.611328125 -435.302734375Q801.7578125 -483.3984375 801.7578125 -546.38671875Q801.7578125 -598.14453125 764.16015625 -629.39453125Q710.9375 -590.8203125 652.34375 -521.484375Q593.75 -452.1484375 528.3203125 -360.3515625Q516.6015625 -343.26171875 505.37109375 -327.392578125Q494.140625 -311.5234375 482.91015625 -296.38671875Q513.18359375 -290.0390625 542.96875 -290.0390625ZM725.09375 11.23046875Q709.95703125 11.23046875 686.03125 7.32421875Q662.10546875 3.41796875 643.306640625 -9.27734375Q624.5078125 -21.97265625 624.5078125 -48.828125Q624.5078125 -73.2421875 639.400390625 -89.111328125Q654.29296875 -104.98046875 672.359375 -112.79296875Q690.42578125 -120.60546875 699.21484375 -120.60546875Q719.234375 -120.60546875 719.234375 -102.05078125Q718.74609375 -94.23828125 708.248046875 -87.646484375Q697.75 -81.0546875 685.0546875 -81.0546875Q679.1953125 -81.0546875 673.580078125 -85.205078125Q667.96484375 -89.35546875 664.546875 -91.30859375Q659.17578125 -85.9375 648.189453125 -75.439453125Q637.203125 -64.94140625 637.203125 -48.33984375Q637.203125 -29.78515625 652.095703125 -20.751953125Q666.98828125 -11.71875 685.54296875 -9.033203125Q704.09765625 -6.34765625 713.86328125 -6.34765625Q734.37109375 -6.34765625 765.1328125 -22.705078125Q795.89453125 -39.0625 822.505859375 -77.63671875Q849.1171875 -116.2109375 856.9296875 -182.6171875Q859.37109375 -206.0546875 861.568359375 -247.55859375Q863.765625 -289.0625 876.94921875 -327.1484375Q877.4375 -328.61328125 877.4375 -331.54296875Q858.8828125 -308.59375 837.3984375 -282.2265625Q815.9140625 -255.859375 796.138671875 -231.4453125Q776.36328125 -207.03125 762.203125 -189.94140625Q752.4375 -178.22265625 748.04296875 -174.8046875Q743.6484375 -171.38671875 744.13671875 -171.38671875Q743.6484375 -171.38671875 740.474609375 -171.142578125Q737.30078125 -170.8984375 735.34765625 -174.31640625Q734.37109375 -176.7578125 739.986328125 -183.59375Q745.6015625 -190.4296875 751.94921875 -198.2421875Q763.1796875 -210.9375 786.6171875 -238.76953125Q810.0546875 -266.6015625 836.177734375 -298.33984375Q862.30078125 -330.078125 881.34375 -354.4921875Q884.2734375 -369.140625 890.1328125 -380.859375Q895.9921875 -392.578125 906.734375 -392.578125Q926.265625 -392.578125 926.265625 -376.46484375Q925.77734375 -367.1875 903.8046875 -341.796875Q890.62109375 -326.171875 889.64453125 -321.533203125Q888.66796875 -316.89453125 888.66796875 -309.5703125Q888.1796875 -291.9921875 892.330078125 -265.869140625Q896.48046875 -239.74609375 901.36328125 -211.181640625Q906.24609375 -182.6171875 907.7109375 -156.73828125Q909.17578125 -118.1640625 898.921875 -89.84375Q906.734375 -88.8671875 912.10546875 -88.8671875Q927.73046875 -88.8671875 947.994140625 -103.02734375Q968.2578125 -117.1875 988.27734375 -136.71875Q1008.296875 -156.25 1023.189453125 -173.828125Q1038.08203125 -191.40625 1042.96484375 -198.2421875L1053.70703125 -189.94140625Q1045.40625 -181.15234375 1029.29296875 -162.841796875Q1013.1796875 -144.53125 992.671875 -124.755859375Q972.1640625 -104.98046875 950.923828125 -91.064453125Q929.68359375 -77.1484375 910.640625 -77.1484375Q906.24609375 -77.1484375 902.33984375 -77.392578125Q898.43359375 -77.63671875 894.52734375 -78.125Q871.578125 -27.34375 826.65625 -8.056640625Q781.734375 11.23046875 725.09375 11.23046875Z"/></svg>`
