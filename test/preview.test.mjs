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
