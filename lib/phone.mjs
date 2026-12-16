import {createHash,createHmac,randomBytes} from 'node:crypto'
import {change} from './store.mjs'
import {same,requireOK} from './core.mjs'

const flow='__Host-studio-flow',session='__Host-studio'
const random=()=>randomBytes(32).toString('base64url')
const cookie=(name,value,seconds)=>name+'='+value+'; Path=/; Max-Age='+seconds+'; Secure; HttpOnly; SameSite=Lax'
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex','X-Frame-Options':'DENY'}
function redirect(location,...cookies){
 const res=new Response(null,{status:303,headers:{...headers,location}})
 for(const c of cookies)res.headers.append('Set-Cookie',c)
 return res
}
function login(dual,failed){
 return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><title>Studio | The Pilates Social HTX</title>
<meta name="viewport" content="width=device-width,initial-scale=1"><style>
body{margin:0;display:grid;min-height:100svh;place-items:center;background:#fff4f6;color:#520f24;text-align:center;font:16px system-ui}
main{width:min(82vw,330px)}h1{font:normal 48px Georgia;margin:.5em 0}i{font:italic 46px Georgia;color:#ae1c46}
a{display:block;padding:16px;border-radius:40px;color:inherit;font-size:14px}a:first-of-type{background:#520f24;color:white;text-decoration:none;margin-top:32px;font-weight:600}
</style><main><i>Ps</i><h1>Studio</h1>${failed?'<p role="alert">Sign-in didn’t finish. Please try again.</p>':''}
<a href="/auth/start">Sign in by text message</a>${dual?'<a href="/admin?password=1">Use owner password</a>':''}</main></html>`,{headers:{...headers,'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'"}})
}
async function receive(url,transport,init={}){
 const res=await transport(url,{...init,redirect:'error',signal:AbortSignal.timeout(10000)})
 if(!res.ok)throw Error()
 return res.json()
}
async function identity(token,issuer,client,nonce,now,transport){
 const [h,p,s,...extra]=token.split('.')
 const decode=v=>JSON.parse(Buffer.from(v,'base64url').toString())
 const header=decode(h)
 if(extra.length||!s||!header.kid||header.alg!=='RS256'||header.crit)throw Error()
 const {keys}=await receive(issuer+'.well-known/jwks.json',transport)
 const key=keys.find(k=>k.kid===header.kid&&k.kty==='RSA'&&(!k.use||k.use==='sig')&&(!k.alg||k.alg==='RS256'))
 const rsa=await crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify'])
 if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',rsa,Buffer.from(s,'base64url'),Buffer.from(h+'.'+p)))throw Error()
 const t=decode(p),sec=now/1000
 if(t.iss!==issuer||t.aud!==client||(t.azp!==undefined&&t.azp!==client)||!same(t.nonce,nonce)||
    !Number.isFinite(t.exp)||t.exp<=sec||!Number.isFinite(t.iat)||Math.abs(sec-t.iat)>300||
    (t.nbf!==undefined&&!(t.nbf<=sec))||!/^sms\|.+/.test(t.sub))throw Error()
 return t['https://pilatessocialhtx.com/verified_phone']
}

export async function studioAuth(req,env,cfg,store,transport,now,throttle){
 const url=new URL(req.url),path=url.pathname.replace(/\/$/,'')
 const setting=k=>env[(cfg.live||cfg.prelaunch?'':'SANDBOX_')+'STUDIO_'+k]
 const mode=setting('AUTH_MODE'),dual=mode==='dual',get=req.method==='GET'
 if(!mode)return false
 requireOK(dual||mode==='phone',503)
 const domain=setting('AUTH0_DOMAIN'),client=setting('AUTH0_CLIENT_ID'),secret=setting('AUTH0_CLIENT_SECRET')
 const people={aileen:setting('AILEEN_PHONE'),jason:setting('JASON_PHONE')}
 const ready=/^([a-z0-9-]+\.)+auth0\.com$/.test(domain)&&client&&secret?.length>=32&&
   Object.values(people).every(n=>/^\+1\d{10}$/.test(n))&&people.aileen!==people.jason&&cfg.site.startsWith('https://')
 if(!ready&&dual)return false
 requireOK(ready,503)
 const issuer='https://'+domain+'/',callback=cfg.site+'/auth/callback'
 const mac=(label,value)=>createHmac('sha256',secret).update(JSON.stringify([cfg.site,client,label,value])).digest('base64url')
 const read=name=>(req.headers.get('cookie')||'').split(/;\s*/).find(v=>v.startsWith(name+'='))?.slice(name.length+1)||''
 if(path==='/auth/start'&&get){
  await throttle()
  const seed=now+'.'+random()
  const params=new URLSearchParams({client_id:client,redirect_uri:callback,response_type:'code',scope:'openid phone',
   connection:'sms',prompt:'login',state:mac('state',seed),nonce:mac('nonce',seed),code_challenge_method:'S256',
   code_challenge:createHash('sha256').update(mac('pkce',seed)).digest('base64url')})
  return redirect(issuer+'authorize?'+params,cookie(flow,seed,600))
 }
 if(path==='/auth/callback'&&get){
  const seed=read(flow),code=url.searchParams.get('code'),clear=cookie(flow,'',0)
  try{
   const age=now-Number(seed.split('.')[0])
   if(!code||!seed||!(age>=0&&age<600000)||!same(url.searchParams.get('state'),mac('state',seed)))throw Error()
   const body=new URLSearchParams({grant_type:'authorization_code',client_id:client,client_secret:secret,
    code,redirect_uri:callback,code_verifier:mac('pkce',seed)})
   const data=await receive(issuer+'oauth/token',transport,{method:'POST',body})
   const phone=await identity(data.id_token,issuer,client,mac('nonce',seed),now,transport)
   const name=Object.keys(people).find(n=>people[n]===phone)
   if(!name)throw Error()
   const id=random()
   await change(store,'studio-session:'+name,{},v=>{v.digest=mac(phone,id);v.until=now+28800000})
   return redirect('/admin',clear,cookie(session,name+'.'+id,28800))
  }catch{return redirect('/admin?retry=1',clear)}
 }
 const [name,id]=read(session).split('.')
 if(id&&Object.hasOwn(people,name)){
  const key='studio-session:'+name,digest=mac(people[name],id),row=await store.get(key)
  if(row?.until>now&&same(digest,row.digest)){
   if(!get)requireOK(req.headers.get('Origin')===cfg.site,403)
   if(path==='/auth/logout'&&req.method==='POST'){
    await change(store,key,{},v=>{if(same(digest,v.digest)){v.until=0;v.digest=''}})
    return redirect('/admin',cookie(session,'',0))
   }
   return true
  }
 }
 if(path==='/admin'&&get&&(!dual||!url.searchParams.has('password')&&!req.headers.has('authorization')))
  return login(dual,url.searchParams.has('retry'))
 if(!dual)return new Response(null,{status:401,headers})
 return false
}
