import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {decorate,guide,discovery} from '../lib/discovery.mjs'
test('Public search pages are useful without client rendering',async()=>{
 const urls=[...((await discovery('/sitemap.xml').text()).matchAll(/<loc>([^<]+)<\/loc>/g))].map(m=>m[1])
 assert.deepEqual(urls.map(u=>new URL(u).pathname),['/','/events','/events/mats-and-mistletoe','/vendors'])
 const docs=urls.map(url=>{
  const path=new URL(url).pathname
  const html=path.startsWith('/events')?guide(path,{title:'Test <example>',when:'Spring',address:'Private street',mode:'closed'}):decorate(readFileSync(path==='/'?'public/index.html':'public/vendor.html','utf8'),path)
  assert.equal(html.split('<title>').length,2)
  assert.ok(html.includes('<link rel="canonical" href="'+url+'">'))
  assert.doesNotMatch(html,/noindex|Private street|Test <example>/)
  const schema=JSON.parse(html.match(/application\/ld\+json">(.+?)<\/script>/)[1])
  assert.equal(schema['@graph'][2].url,url)
  return html
 })
 assert.match(docs[1],/Bring your own mat/)
 assert.match(docs[2],/Forme HTX/)
 assert.ok((await discovery('/robots.txt').text()).includes('/sitemap.xml'))
})
