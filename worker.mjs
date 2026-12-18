import {exercise,report,callback} from './simulation/test-drive.mjs'
import {session,signIn,unlocked} from './lib/unlock.mjs'
import {discovery,guide,decorate,publicPage,markdownTarget,pageMarkdown} from './lib/discovery.mjs'
import {invite,reserveVendor} from './lib/vendor-booking.mjs'
import adminHTML from './lib/admin.mjs'
import {ideaApi} from './lib/ideas.mjs'
import {hostedStore,change} from './lib/store.mjs'
import {recordVisit,configuration,verifySandbox,calendar,publicEvent,saveEvent,sold,tickets,requireOK,hash,same} from './lib/core.mjs'
// Phone walkthrough. Only the fixed demo and its media are available without Studio credentials.
const demoFiles=new Set(["anton.woff2", "bells.webp", "december/bloom.jpg", "december/mirror.webp", "december/mistletoe.mp4", "december/mistletoe.webp", "december/skyline.webp", "december/social.mp4", "december/socks.webp", "december/table.webp", "december/totes.webp", "december/welcome.webp", "leckerli-one.woff2", "mix-duo.webp", "ps.svg", "sans.ttf", "script.ttf", "seal.webp", "serif.ttf", "silk.webp", "toast.webp"])
// Read-only phone review. Use the site's own templates and media, without
// passing a session, database or payment credentials to the preview.
const tourMedia=new Set([...demoFiles,...`
 favicon.ico favicon-32.png apple-touch-icon.png logo.svg grain.svg houston.svg
 style.css night.css groove.css ideas.css guest.css tickets.css january.css
 app.js season.js depth.js films.js ideas.js vendors.js vendor-page.js january.js
 checkout.js tickets.js ticket-motion.js ticket-sound.js ticketing.js
 ballet.webp campaign.webp candlelight.webp class.webp forme-night.jpg friends.webp
 hero.webp idea-box.webp mimosas.webp phone.webp portrait.webp reformer.webp
 seated.webp social.webp stretch.webp december/class.webp december/class.mp4
 december/together.webp december/together.mp4 invitation.wav review.wav touch.wav sleigh.mp3
`.trim().split(/\s+/)])
const januaryEvent={title:'Candlelight with a View',date:'2027-01-22',start:'19:00',venue:'Forme HTX',
 candlelight:true,mode:'preview',window:'open',price:4000,fee:150,sessions:[{at:'19:00'}]}
function januaryHome(html){
 return html.replace('</head>','<link rel="stylesheet" href="/tour/january.css"><script defer src="/tour/january.js"></script></head>')
  .replace('<body id="top"', '<body data-january id="top"')
  .replace('<div class="vinyl"><i></i></div>','<div class="duo"></div>')
  .replace('<a class="access"', '<button id="listen" hidden type="button" aria-label="Play Take Care" aria-pressed="false"><svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M9 4L21 2V16a4 3 0 1 1-2-2.6V7l-8 1.4V18a4 3 0 1 1-2-2.6Z"/></svg></button><a class="access"')
}
async function tour(req,url,p,env){
 const missing=()=>new Response(null,{status:404})
 if(env.PSHTX_CONTEXT!=='sandbox'||req.method!=='GET')return missing()
 const page=p.slice(5)||'/'
 if(url.pathname!==('/tour'+page))return Response.redirect(url.origin+'/tour'+page+url.search,302)
 const asset=(name,headers={})=>env.ASSETS.fetch(new Request(new URL('/'+name,url.origin),{headers}))
 const protect=response=>{
  const out=new Response(response.body,response)
  out.headers.set('Cache-Control','private, no-store')
  out.headers.set('Referrer-Policy','no-referrer')
  out.headers.set('X-Robots-Tag','noindex, nofollow, noarchive')
  out.headers.set('X-Frame-Options','DENY')
  out.headers.set('X-Content-Type-Options','nosniff')
  return out
 }
 const file=page.slice(1)
 if(tourMedia.has(file)){
  const range=req.headers.get('Range')
  const res=await asset(file,range&&/\.(mp3|mp4|wav)$/.test(file)?{Range:range}:{})
  if(!file.endsWith('.css')||!res.ok)return protect(res)
  return protect(new Response((await res.text()).replaceAll('url(/','url(/tour/'),{headers:{'Content-Type':'text/css; charset=utf-8'}}))
 }
 if(page==='/january.bin'){
  // Reuse only the encrypted clip from the already published audio test.
  const audio=await asset('listen-preview.html')
  if(!audio.ok)return missing()
  const src=await audio.text(),marker="const reviewAudio='",start=src.indexOf(marker)
  if(start<0)return missing()
  const from=start+marker.length,end=src.indexOf("'",from)
  if(end<=from)return missing()
  return protect(new Response(src.slice(from,end),{headers:{'Content-Type':'text/plain'}}))
 }
 let html
 if(['/contact','/about','/events','/events/mats-and-mistletoe'].includes(page)){
  html=guide(page,page==='/events'?januaryEvent:null)
 }else{
  const source=new Map([['/','index.html'],['/tickets','tickets.html'],['/links','links/index.html'],['/vendors','vendor.html']]).get(page)
  if(!source)return missing()
  const res=await asset(source)
  if(!res.ok)return missing()
  html=await res.text()
  if(page==='/tickets'){
   html=html.replace('<body class="byNight">','<body class="byNight" data-preview>')
    .replace('<main>','<p class="note" role="note">Preview only · No charge</p><main>')
   if(!html.includes('data-preview'))return missing()
  }
  if(page==='/vendors'||page==='/')html=decorate(html,page,false,page==='/'?januaryEvent:null)
  if(page==='/')html=januaryHome(html).replace('href="/tickets">View tickets','href="/tickets">Get tickets · $41.50')
  if(page==='/links')html=html.replace('Mat Pilates tickets','Candlelight with a View · Jan 22 · Tickets')
 }
 html=html.replace('<body','<body data-tour')
  .replace(/<link rel="alternate" type="text\/markdown"[^>]*>/g,'')
  .replace(/(href|src|poster)="\/(?!\/|admin\b|tour\/)/g,'$1="/tour/')
  .replaceAll('url(/','url(/tour/')
  .replace(/(<form[^>]+id="(?:pitch|sendIdea)"[^>]*>)/g,'$1<small>Preview only · Nothing will be sent</small>')
 const connect=page==='/'?"'self'":"'none'"
 return protect(new Response(html,{headers:{
  'Content-Type':'text/html; charset=utf-8',
  'Content-Security-Policy':"default-src 'self'; connect-src "+connect+"; form-action 'none'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; media-src 'self' blob:"
 }}))
}
const json=(data,status=200,headers={})=>Response.json(data,{status,headers:{'Cache-Control':'private,no-store','Referrer-Policy':'no-referrer',...headers}})
async function body(req,max=65536){
 requireOK(req.headers.get('content-type')?.startsWith('application/json')&&!['cross-site','same-site'].includes(req.headers.get('sec-fetch-site')),403)
 requireOK(Number(req.headers.get('content-length'))<=max,413)
 const raw=await req.text()
 requireOK(raw.length<=max,413)
 let value
 try{value=JSON.parse(raw)}catch{requireOK(false)}
 requireOK(value&&typeof value==='object'&&!Array.isArray(value))
 return value
}
async function limit(store,ip,kind,max,now){
 const key='rate:'+hash(kind+'|'+ip)
 await change(store,key,{n:0,until:0},v=>{
  if(v.until<=now){v.until=now+600000;v.n=0}
  requireOK(++v.n<=max,429,'Please wait before trying again.')
 })
}
async function vendor(store,d,now){
 const v={}
 for(const [k,max] of Object.entries({brand:90,email:160,profile:180,interest:32,offer:500})){
  requireOK(typeof d[k]==='string'&&d[k].trim()&&d[k].length<=max)
  v[k]=d[k].trim()
 }
 v.email=v.email.toLowerCase()
 requireOK(!d.website&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email)&&['Pop-up and website','Pop-up only','Website feature only'].includes(v.interest))
 const id=hash(JSON.stringify(v))
 await store.setJSON('app:'+id,{id,...v,status:'pending',submitted_at:new Date(now).toISOString()},{onlyIfNew:true})
 return {received:true}
}
export async function handle(req,ctx,env,db,transport=fetch,clock=Date.now){
 try{
  if(req.method==='HEAD'&&!new URL(req.url).pathname.startsWith('/api/')){
   const response=await handle(new Request(req,{method:'GET'}),ctx,env,db,transport,clock)
   await response.body?.cancel()
   return new Response(null,response)
  }
  const url=new URL(req.url),p=url.pathname.replace(/\/$/,'')
  const cfg=configuration(env,url.origin)
  if(env.PSHTX_CONTEXT==='sandbox'&&req.method==='GET'&&p==='/tour/checkout-validation')return report(env)
  if(env.PSHTX_CONTEXT==='sandbox'&&req.method==='POST'&&p==='/api/webhook'){
   const simulated=await callback(req.clone(),env)
   if(simulated)return simulated
  }
  if(url.hostname==='www.pilatessocialhtx.com'&&(cfg.live||cfg.indexable))return Response.redirect('https://pilatessocialhtx.com'+url.pathname+url.search,301)
  if(p==='/tour'||p.startsWith('/tour/'))return await tour(req,url,p,env)
  if(p==='/january.css'||p==='/january.js')return new Response(null,{status:404})
  if(p==='/listen-preview.html'||p==='/mix-duo.webp'||p==='/listen'||p.startsWith('/listen/')){
   const file=p==='/listen'?'listen-preview.html':p.slice('/listen/'.length)
   if(env.PSHTX_CONTEXT!=='sandbox'||req.method!=='GET'||(p!=='/listen'&&!demoFiles.has(file)))return new Response(null,{status:404})
   const headers=new Headers()
   if(req.headers.has('Range'))headers.set('Range',req.headers.get('Range'))
   const asset=await env.ASSETS.fetch(new Request(new URL('/'+file,url.origin),{headers}))
   const result=new Response(asset.body,asset)
   result.headers.set('X-Robots-Tag','noindex, nofollow, noarchive')
   result.headers.set('Cache-Control','no-store')
   result.headers.set('Referrer-Policy','strict-origin-when-cross-origin')
   result.headers.set('X-Frame-Options','DENY')
   return result
  }
  const store=db||hostedStore(env.DB,cfg.store),core=tickets(store,cfg,transport,clock)
  const get=req.method==='GET',post=req.method==='POST',now=clock(),ip=ctx?.ip||'unknown'
  // Serve only Square's public Apple association file, including on the private staging host.
  if(get&&url.pathname==='/.well-known/apple-developer-merchantid-domain-association'){
   const file=env[cfg.live?'SQUARE_APPLE_DOMAIN_FILE':'SANDBOX_SQUARE_APPLE_DOMAIN_FILE']
   if(!file)return new Response(null,{status:404})
   return new Response(file,{headers:{'Content-Type':'text/plain','X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}})
  }
  if(p==='/api/webhook'&&post)return json(await core.webhook(await req.text(),req.headers.get('x-square-hmacsha256-signature')))
  const vendorsClosed=cfg.live||cfg.prelaunch
  if(vendorsClosed&&post&&['/api/vendor-booking','/api/vendor-apply','/api/vendors','/api/admin/vendor-link'].includes(p))return json({error:'Vendor bookings are closed.'},410)
  if(cfg.prelaunch&&post&&['/api/checkout','/api/vendor-booking','/api/vendor-apply','/api/vendors','/api/resend-email'].includes(p))return json({error:'Sales and vendor sign-ups are closed for now.'},410)
  if((!cfg.live&&!cfg.prelaunch)||p==='/admin'||p.startsWith('/api/admin')){
   requireOK(cfg.owner?.length>=20,403,'Owner sign-in has not been configured.')
   if(post&&p==='/api/admin/session'){
    requireOK(req.headers.get('x-studio')==='1'&&req.headers.get('origin')===url.origin,403)
    return await session(req,cfg,store,await body(req,2048),now,()=>limit(store,ip,'login',12,now),transport)
   }
   if(!same(req.headers.get('authorization'),'Basic '+Buffer.from('owner:'+cfg.owner).toString('base64'))&&!await unlocked(req,cfg,store,now)){
    if(get&&p==='/admin')return await signIn(req,cfg,store,now)
    await limit(store,ip,'auth',14,now)
    return json({},401,!cfg.live&&!cfg.prelaunch&&!p.startsWith('/api/admin')?{'WWW-Authenticate':'Basic realm="Pilates Social Studio", charset="UTF-8"'}:{})
   }
   if(post&&req.headers.has('cookie')&&!req.headers.has('authorization'))requireOK(req.headers.get('origin')===url.origin,403)
  }
  if(post&&p==='/api/visit'){
   requireOK(req.headers.get('origin')===url.origin,403)
   const d=await body(req,256)
   await limit(store,ip,'visit',90,now)
   await recordVisit(store,d,now)
   return new Response(null,{status:204})
  }
  if(p==='/api/ideas'||p==='/api/admin/ideas'||p.startsWith('/api/admin/ideas/'))return await ideaApi(req,env,p)
  if(p==='/admin'||p.startsWith('/api/admin')){
   if(p==='/admin'&&get)return new Response(adminHTML,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'private,no-store','X-Robots-Tag':'noindex'}})
   if(get&&p==='/api/admin'){
    const list=await store.list({prefix:'app:'})
    const vendors=await Promise.all(list.blobs.map(v=>store.get(v.key)))
    return json({...await calendar(store,cfg,now),mode:cfg.prelaunch?'prelaunch':cfg.live?'live':'sandbox',ready:cfg.ready&&cfg.enable&&!cfg.maintenance,vendors:vendors.filter(Boolean).sort((a,b)=>b.submitted_at.localeCompare(a.submitted_at))})
   }
   if(get&&p==='/api/admin/orders')return json(await core.orders())
   requireOK(post&&req.headers.get('x-studio')==='1',403)
   const d=await body(req)
   if(cfg.prelaunch&&['/api/admin/verify-square','/api/admin/orders','/api/admin/vendor-link'].includes(p))return json({error:'Payments are disabled during prelaunch.'},410)
   if(p==='/api/admin/verify-square')return json(await verifySandbox(cfg))
   if(p==='/api/admin/orders')return json(await core.reconcile(d.ref))
   if(p==='/api/admin/square-guests')return json(await core.squareGuests(d))
   if(p==='/api/admin/event')return json(await saveEvent(store,d,now))
   if(p==='/api/admin/vendor-link')return json(await invite(store,d,now))
   if(p==='/api/admin/vendor'){
    requireOK(/^[a-f0-9]{64}$/.test(d.id)&&['approved','declined','pending'].includes(d.status))
    return json(await change(store,'app:'+d.id,null,v=>{
     requireOK(v&&v.status===d.previous,409)
     requireOK(!v.spots?.some(s=>s.booked||s.digest),409,'This vendor has an invitation or reservation. Review it first.')
     Object.assign(v,{status:d.status,reviewed_at:new Date(now).toISOString()})
     return {saved:true}
    }))
   }
   return json({},404)
  }
  if(get&&!p.startsWith('/api/')){
   const path=p||'/'
   if(cfg.live||cfg.indexable){
    const target=path==='/index.html'?'/':publicPage(path)?path:null
    if(target&&target!==url.pathname)return Response.redirect(url.origin+target+url.search,301)
   }
   const robots=discovery(path)
   if(robots)return robots
   const direct=markdownTarget(path)
   const [preferred,...params]=(req.headers.get('accept')||'').split(',')[0].toLowerCase().split(';')
   const wantsMarkdown=preferred.trim()==='text/markdown'&&!params.some(v=>/^q=0(?:\.0*)?$/.test(v.trim()))
   if(direct||(publicPage(path)&&wantsMarkdown)){
    const key=direct||path
    const event=['/','/events'].includes(key)?await publicEvent(store,cfg,now):null
    return new Response(pageMarkdown(key,event,vendorsClosed),{headers:{'Content-Type':'text/markdown; charset=utf-8','Cache-Control':'private,no-store',Vary:'Accept','X-Robots-Tag':'noindex'}})
   }
   if(path==='/contact'||path==='/about'||path==='/events'||path==='/events/mats-and-mistletoe'){
    const event=path==='/events'?await publicEvent(store,cfg,now):null
    return new Response(guide(path,event),{headers:{'Content-Type':'text/html; charset=utf-8',Vary:'Accept','Cache-Control':'no-store',...(!cfg.live&&!cfg.indexable?{'X-Robots-Tag':'noindex'}:{})}})
   }
   if(path==='/tickets/preview'){
    const template=await env.ASSETS.fetch(new Request(new URL('/tickets.html',url.origin)))
    requireOK(template.ok,503)
    const html=(await template.text()).replace('<body class="byNight">','<body class="byNight" data-preview>')
     .replace('/tickets.js?v=groove1','/tickets.js?v=groovedemo1')
     .replace('<title>Tickets','<title>Checkout preview')
     .replace('<main>', '<p class="note" role="note">Preview only · No charge</p><main>')
    return new Response(html,{headers:{
     'Content-Type':'text/html; charset=utf-8','Cache-Control':'private,no-store','X-Robots-Tag':'noindex, nofollow',
     'Content-Security-Policy':"default-src 'self'; connect-src 'none'; form-action 'none'; frame-src 'none'; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; style-src 'self' 'unsafe-inline'; img-src 'self' data:"
    }})
   }
   const file=({'':'/index.html','/links':'/links/index.html','/tickets':'/tickets.html','/thanks':'/thanks.html','/checkin':'/checkin.html','/vendors':'/vendor.html','/vendor':'/vendor.html'})[p]||p
   const asset=new URL(file,url.origin)
   if(asset.origin!==url.origin)return json({},404)
   const result=await env.ASSETS.fetch(new Request(asset,{headers:req.headers}))
   if(result.status===404&&req.headers.get('accept')?.includes('text/html')){
    const missing=await env.ASSETS.fetch(new Request(new URL('/404.html',url.origin)))
    if(missing.ok)return new Response(missing.body,{status:404,headers:{'Content-Type':'text/html; charset=utf-8','X-Robots-Tag':'noindex'}})
   }
   const canonical=({'/index.html':'/','/vendor':'/vendors','/vendor.html':'/vendors'})[path]||path
   if(result.ok&&['/','/vendors'].includes(canonical)){
    let html=decorate(await result.text(),canonical,vendorsClosed,canonical==='/'?await publicEvent(store,cfg,now):null)
    if(env.PSHTX_CONTEXT==='sandbox'&&canonical==='/')html=januaryHome(html)
    return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8',Vary:'Accept','Cache-Control':'no-cache','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',...(!cfg.live&&!cfg.indexable?{'X-Robots-Tag':'noindex'}:{})}})
   }
   if(result.ok&&file==='/links/index.html'){
    const event=await publicEvent(store,cfg,now)
    const html=await result.text()
    return new Response(event.candlelight?html.replace('Mat Pilates tickets','Candlelight with a View · Jan 22 · Tickets'):html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex'}})
   }
   if(file==='/tickets.html'||file==='/thanks.html'){
    const response=new Response(result.body,result)
    const cdn=cfg.live?'https://web.squarecdn.com':'https://sandbox.web.squarecdn.com'
    const pci=cfg.live?'https://pci-connect.squareup.com':'https://pci-connect.squareupsandbox.com'
    const google=cfg.googlePay?' https://pay.google.com':''
    response.headers.set('Content-Security-Policy',`default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: ${cdn}${google}; script-src 'self' ${cdn}${google}; frame-src ${cdn}${google}; connect-src 'self' ${cdn}${google} ${pci} https://o160250.ingest.sentry.io; style-src 'self' 'unsafe-inline' ${cdn}; font-src 'self' https://cash-f.squarecdn.com https://square-fonts-production-f.squarecdn.com https://d1g145x70srn7h.cloudfront.net`)
    response.headers.set('Cache-Control','private,no-store')
    return response
   }
   if(cfg.live)return result
   const response=new Response(result.body,result)
   response.headers.set('Cache-Control','private,no-store')
   return response
  }
  if(get){
   if(p==='/api/event'||p==='/api/ticket-event')return json(await publicEvent(store,cfg,now))
   if(p==='/api/sold'){
    if(!cfg.live&&!cfg.prelaunch)return json(await sold(store,now))
    const e=await publicEvent(store,cfg,now)
    return json({soldOut:e.sessions?.every(s=>s.maxOrder===0)??null})
   }
   if(p==='/api/status')return json(await core.status(url.searchParams.get('ref')))
  }
  if(post){
   const d=await body(req,8192)
   if(p==='/api/vendor-booking'){
    await limit(store,ip,'vendor-booking',40,now)
    return json(await reserveVendor(store,d,now))
   }
   if(p==='/api/pay'){
    requireOK(req.headers.get('origin')===cfg.site,403)
    await limit(store,ip,'pay',10,now)
    return json(await core.pay(d))
   }
   if(p==='/api/checkout'){
    requireOK(d.type==='ticket'&&d.eventId&&d.eventId!=='december',410,'December ticket and vendor sales are closed.')
    await limit(store,ip,'checkout',20,now)
    return json(await core.createCheckout(d))
   }
   if(['/api/vendor-apply','/api/vendors'].includes(p)){
    await limit(store,ip,p,8,now)
    return json(await vendor(store,d,now),201)
   }
   if(p==='/api/checkin'||p==='/api/resend-email'){
    if(!/^\d{6}$/.test(cfg.pin)||!same(cfg.pin,d.pin)){
     await limit(store,ip,'pin',8,now)
     requireOK(false,403,'Check your PIN.')
    }
    if(p==='/api/checkin')return json(await core.checkin(d))
    await limit(store,ip,'resend',8,now)
    requireOK(/^R[0-9a-f]{32}$/.test(d.ref))
    await core.deliver(d.ref,true)
    return json({ok:true,delivery:cfg.live?'buyer':cfg.inbox&&cfg.emailKey&&cfg.from?'sandbox inbox':'disabled'})
   }
  }
  return json({},404)
 }catch(error){
  return json({error:error.status?error.message:'Service unavailable. Please try again.'},error.status||503)
 }
}
export default {
 fetch(req,env){return handle(req,{ip:req.headers.get('cf-connecting-ip')},env)},
 async scheduled(event,env){
  if(env.PSHTX_CONTEXT==='sandbox')await exercise(env).catch(()=>{})
  if(env.PSHTX_CONTEXT==='prelaunch'||env.EXPIRE_NEW_LINKS!=='enabled')return
  const cfg=configuration(env,env.PSHTX_CONTEXT==='live'?env.PSHTX_ORIGIN:env.SANDBOX_URL)
  if(cfg.ready&&!cfg.maintenance)await tickets(hostedStore(env.DB,cfg.store),cfg).expire()
 }
}
