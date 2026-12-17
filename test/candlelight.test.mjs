import {test} from 'node:test'
import assert from 'node:assert/strict'
import {publicEvent,calendar} from '../lib/core.mjs'
import {guide,decorate,pageMarkdown} from '../lib/discovery.mjs'
import {readFileSync} from 'node:fs'

const store={get:async()=>null},cfg={prelaunch:true}
const start=Date.parse('2027-01-23T01:00:00Z')
const home=readFileSync('public/index.html','utf8')
test('January leads the calendar, with direct ticket links and no online ticket terms',async()=>{
 const e=await publicEvent(store,cfg,start-1)
 assert.equal(e.mode,'closed')
 assert.ok(!e.dm)
 assert.equal(e.start,'19:00')
 assert.equal(e.date,'2027-01-22')
 assert.equal(e.title,'Pilates & R&B')
 for(const view of [decorate(home,'/',true,e),guide('/events',e),pageMarkdown('/',e,true),readFileSync('public/tickets.html','utf8'),readFileSync('public/tickets.js','utf8'),readFileSync('public/app.js','utf8')]){
  assert.doesNotMatch(view,/with a view|midnight pilates|candlelight pilates/i)
 }
 for(const key of ['price','fee','address','sessions','capacity'])assert.ok(!(key in e))
 const admin=await calendar(store,cfg,start-1)
 assert.equal(admin.events[1].id,'galentine')
 assert.equal(admin.events[1].state,'draft')
 assert.equal(admin.open,false)
 assert.match(decorate(home,'/',true,e),/class="heroAction" href="\/tickets"/)
 for(const content of [decorate(home,'/',true,e),guide('/events',e),pageMarkdown('/',e,true),readFileSync('public/app.js','utf8'),readFileSync('public/tickets.js','utf8')])assert.doesNotMatch(content,/ig\.me\/m|DM us for a ticket|DM ticket info/i)
 assert.match(guide('/events',e),/2027-01-22T19:00:00-06:00/)
 assert.match(pageMarkdown('/',e,true),/View tickets.*pilatessocialhtx\.com\/tickets/)
})
test('Houston start time retires Pilates & R&B and preserves owner calendar overrides',async()=>{
 const e=await publicEvent(store,cfg,start)
 assert.equal(e.window,'ended')
 assert.ok(!e.dm)
 assert.doesNotMatch(decorate(home,'/',true,e),/ig.me\/m|id="nightCopy"><p|class="night"/)
 const {events}=await calendar(store,cfg,start-1)
 const saved={...events[1],state:'featured'}
 const override=await publicEvent({get:async()=>({events:[saved],revision:9})},cfg,start-1)
 assert.equal(override.id,'galentine')
 assert.doesNotMatch(decorate(home,'/',true,override),/Candlelight|Pilates &amp; R&amp;B|January 22|ig.me\/m/)
})
