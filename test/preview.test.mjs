import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {handle} from '../worker.mjs'

test('Checkout walkthrough cannot post forms, contact payment APIs or embed a payment frame',async()=>{
 const origin='https://pilatessocialhtx.com'
 const env={PSHTX_CONTEXT:'live',PSHTX_ORIGIN:origin,ASSETS:{fetch(req){
  assert.equal(new URL(req.url).pathname,'/tickets.html')
  return new Response(readFileSync('public/tickets.html'))
 }}}
 for(const path of ['/tickets/preview','/tickets/preview/','/tickets?preview=true']){
  const response=await handle(new Request(origin+path),{},env,{})
  assert.equal(response.status,200)
  const html=await response.text()
  if(path.includes('?')){assert.doesNotMatch(html,/data-preview/);continue}
  assert.match(html,/data-preview/)
  assert.match(html,/Preview only/)
  assert.match(response.headers.get('X-Robots-Tag'),/noindex/)
  const csp=response.headers.get('Content-Security-Policy')
  for(const key of ['form-action','connect-src','frame-src'])assert.ok(csp.includes(key+" 'none'"))
  assert.ok(!csp.includes('squarecdn'))
 }
})

test('Apple domain proof is public only on its exact route and isolated by deployment',async()=>{
 const origin='https://pilatessocialhtx.com',stage='https://stage.invalid'
 const env={PSHTX_CONTEXT:'live',PSHTX_ORIGIN:origin,OWNER_PASSWORD:'x'.repeat(25)}
 const visit=(host,path='/.well-known/apple-developer-merchantid-domain-association')=>handle(new Request(host+path),{},env,{getWithMetadata:async()=>null,setJSON:async()=>({modified:true})})
 assert.equal((await visit(origin)).status,404)
 env.SQUARE_APPLE_DOMAIN_FILE='public-proof'
 assert.equal(await (await visit(origin)).text(),'public-proof')
 Object.assign(env,{PSHTX_CONTEXT:'sandbox',SANDBOX_URL:stage,SANDBOX_ID:'test',SANDBOX_OWNER_PASSWORD:'y'.repeat(24)})
 assert.equal((await visit(stage)).status,404)
 env.SANDBOX_SQUARE_APPLE_DOMAIN_FILE='test-proof'
 assert.equal(await (await visit(stage)).text(),'test-proof')
 assert.equal((await visit(stage,'/tickets')).status,401)
})

test('Public mail previews and scanner use isolated examples and cannot send or query live tickets',async()=>{
 const origin='https://pilatessocialhtx.com',env={PSHTX_CONTEXT:'live',PSHTX_ORIGIN:origin}
 const view=async path=>{
  const r=await handle(new Request(origin+path),{},env,{},()=>{throw Error('No outbound calls')})
  assert.equal(r.status,200)
  assert.match(r.headers.get('content-security-policy'),/connect-src 'none'/)
  assert.match(r.headers.get('x-robots-tag'),/noindex/)
  return r
 }
 for(const kind of ['one','group','gift','studio','unknown']){
  const page=await (await view('/tickets/email-preview?case='+kind+'&ref=PRIVATE')).text()
  assert.match(page,/Sample Data Only/)
  assert.doesNotMatch(page,/Candlelight with a View|Midnight Pilates/i)
  if(kind!=='studio')assert.match(page,/<h1[^>]*>Pilates<br>&amp; R&amp;B<\/h1>/)
  assert.doesNotMatch(page,/PRIVATE|cid:|PS2\.|\/api\/|squarecdn/)
  if(kind==='studio')assert.match(page,/Verify Your Device/)
  else assert.equal((page.match(/data:image\/png;base64,/g)||[]).length,kind==='group'?3:1)
 }
 const pdf=await view('/tickets/email-preview/waiver.pdf')
 assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,5).toString(),'%PDF-')
 const door=await (await view('/checkin/preview')).text()
 assert.equal(door.match(/data-case=/g).length,4)
 assert.doesNotMatch(door,/\/api\/|PS2\.|checkin\.js/)
})
