import {handle} from '../worker.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {decorate,guide,discovery} from '../lib/discovery.mjs'
test('Public search pages are useful without client rendering',async()=>{
 const urls=[...((await discovery('/sitemap.xml').text()).matchAll(/<loc>([^<]+)<\/loc>/g))].map(m=>m[1])
 assert.deepEqual(urls.map(u=>new URL(u).pathname),['/','/events','/events/mats-and-mistletoe','/vendors','/about','/contact'])
 const docs=urls.map(url=>{
  const path=new URL(url).pathname
  const html=path.startsWith('/events')||path==='/about'||path==='/contact'?guide(path,{title:'Test <example>',when:'Spring',address:'Private street',mode:'closed'}):decorate(readFileSync(path==='/'?'public/index.html':'public/vendor.html','utf8'),path)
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

const base='https://pilatessocialhtx.com'
const env={PSHTX_CONTEXT:'prelaunch',PRELAUNCH_DOMAIN:base,ASSETS:{fetch:async req=>{
 const file=new URL(req.url).pathname
 return ['/index.html','/vendor.html','/404.html'].includes(file)?new Response(readFileSync('public'+file)):new Response(null,{status:404})
}}}
const load=(path,accept='text/html')=>handle(new Request(base+path,{headers:{accept}}),{},env,{get:async()=>null})

test('public answer pages, social cards and Markdown agree across all sitemap URLs',async()=>{
 const index=await (await load('/llms.txt')).text()
 const xml=await (await load('/sitemap.xml')).text()
 for(const [,url] of xml.matchAll(/<loc>([^<]+)/g)){
  const path=new URL(url).pathname
  assert.ok(index.includes('('+url+')'))
  const response=await load(path)
  assert.equal(response.headers.get('vary'),'Accept')
  const page=await response.text()
  assert.equal((page.match(/<h1\b/g)||[]).length,1)
  for(const tag of ['title','description','image'])assert.ok(page.includes('name="twitter:'+tag+'"'))
  const alt=page.match(/type="text\/markdown" href="([^"]+)"/)[1]
  const md=await load(alt),negotiated=await load(path,'text/markdown')
  assert.match(md.headers.get('content-type'),/^text\/markdown/)
  assert.equal(md.headers.get('x-robots-tag'),'noindex')
  const text=await md.text()
  assert.equal(text,await negotiated.text())
  assert.doesNotMatch(text,/\$|waiver|opening your invitation/i)
  assert.match((await load(path,'text/markdown;q=0, text/html')).headers.get('content-type'),/html/)
  const graph=JSON.parse(page.match(/application\/ld\+json">(.+?)<\/script>/)[1])['@graph']
  const faq=graph.find(x=>x['@type']==='FAQPage')
  if(['/events','/vendors'].includes(path))assert.ok(faq)
  for(const q of faq?.mainEntity||[])assert.ok(page.includes(q.name)&&page.includes(q.acceptedAnswer.text))
 }
 assert.doesNotMatch(index,/\/api\/|\/admin|\/checkin|\/thanks/)
})
test('prelaunch does not invite vendor submissions or expose privileged Markdown routes',async()=>{
 for(const path of ['/','/vendors']){
  const html=await (await load(path)).text()
  assert.match(html,/Vendor applications are closed/)
  assert.match(html,/id="apply" hidden disabled/)
 }
 assert.match(decorate(readFileSync('public/vendor.html','utf8'),'/vendors'),/Apply as a vendor/)
 assert.equal((await load('/admin.md')).status,404)
 assert.equal((await load('/api/admin','text/markdown')).status,403)
 assert.equal((await load('/not-a-page')).status,404)
})

test('canonical redirects preserve attribution and HEAD returns public metadata without a body',async()=>{
 for(const [alias,path] of [['/index.html','/'],['/events/','/events'],['/contact/','/contact']]){
  const response=await load(alias+'?utm_source=ig')
  assert.equal(response.status,301)
  assert.equal(response.headers.get('location'),base+path+'?utm_source=ig')
 }
 for(const path of ['/','/contact','/events','/vendors','/contact.md','/robots.txt','/llms.txt','/sitemap.xml']){
  const res=await handle(new Request(base+path,{method:'HEAD'}),{},env,{get:async()=>null})
  assert.equal(res.status,200)
  assert.equal(res.body,null)
  assert.equal(res.headers.get('content-type'),(await load(path)).headers.get('content-type'))
 }
})
test('contact, host identity and recap photos use the same public sources across formats',async()=>{
 const contact=await (await load('/contact')).text()
 const md=await (await load('/contact.md')).text()
 for(const copy of [md,contact]){
  assert.match(copy,/@thepilatessocialhtx/)
  assert.match(copy,/Aileen and Annalie/)
  assert.doesNotMatch(copy,/gmail\.com|\$25/)
 }
 assert.match(contact,/ContactPage/)
 const recap=await (await load('/events/mats-and-mistletoe')).text()
 const gallery=JSON.parse(recap.match(/application\/ld\+json">(.+?)<\/script>/)[1])['@graph'].find(n=>n['@type']==='ImageGallery')
 for(const {item} of gallery.mainEntity.itemListElement)assert.ok(recap.includes(new URL(item.contentUrl).pathname))
})
