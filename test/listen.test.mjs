import test from 'node:test'
import assert from 'node:assert/strict'
import {handle} from '../worker.mjs'
import {readFileSync} from 'node:fs'
test('listen demo exposes only isolated sandbox preview and its fixed media',async()=>{
 const url='https://stage.example.com'
 const env={PSHTX_CONTEXT:'sandbox',SANDBOX_URL:url,SANDBOX_ID:'test',ASSETS:{fetch:async req=>new Response(new URL(req.url).pathname)}}
 const get=(path,method='GET',config=env,origin=url)=>handle(new Request(origin+path,{method}),{},config)
 assert.equal(await (await get('/listen')).text(),'/listen-preview.html')
 assert.equal(await (await get('/listen/december/social.mp4')).text(),'/december/social.mp4')
 for(const path of ['/listen/worker.mjs','/listen/api/admin','/listen-preview.html','/listen/checkin.html','/listen/mix-duo.webp/extra'])assert.equal((await get(path)).status,404)
 assert.equal((await get('/listen','POST')).status,404)
 assert.equal((await get('/listen','GET',{PSHTX_CONTEXT:'prelaunch',PRELAUNCH_DOMAIN:'https://pilatessocialhtx.com'},'https://pilatessocialhtx.com')).status,404)
 const page=readFileSync('public/listen-preview.html','utf8')
 assert.match(page,/connect-src 'none'/)
 assert.match(page,/data-preview/)
 assert.match(page,/OGKdYx3u0Rg/)
})
