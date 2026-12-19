import {test} from 'node:test'
import assert from 'node:assert/strict'
import {saleEmail,studioInbox} from '../lib/owner-sale.mjs'
import {preview} from '../lib/preview.mjs'
const sale={qty:2,total:8300,title:'Pilates & R&B',at:'19:00',day:'2027-01-22'}
const buyer={name:'Ali <Test>',venue:'Forme HTX',ref:'R123ABCDEF',email:'test@example.com',phone:'555-555-0101',codes:['never-show'],address:'private location'}
test('One redacted sale summary per order, including gift and group buyers',()=>{
 const m=saleEmail(sale,buyer)
 assert.equal(m.subject,'New booking · $83.00 · 2 tickets · #ABCDEF')
 assert.match(m.html,/Ali &lt;Test&gt;/)
 assert.match(m.html,/Pilates &amp; R&amp;B/)
 assert.match(m.text,/Friday, January 22, 2027 · 7:00 PM CT/)
 assert.match(m.text,/https:\/\/pilatessocialhtx.com\/admin#orders/)
 assert.doesNotMatch(JSON.stringify(m),/never-show|private location|@example|555-555|attachments|waiver|PS2\./)
 assert.match(saleEmail({...sale,qty:1,total:4150},buyer).subject,/1 ticket ·/)
})
test('Recipient is restricted to the approved mailbox and disabled during prelaunch',()=>{
 const cfg={live:true,emailKey:'key',from:'mail@example.com',reply:'guest@example.com'}
 assert.equal(studioInbox(cfg),null)
 assert.equal(studioInbox({...cfg,prelaunch:true}),null)
})
test('Sale preview ignores query strings for buyer details and exposes no PDF',async()=>{
 const path='/tickets/email-preview'
 const url=new URL('https://example.org'+path+'?case=owner&name=forged')
 const html=await (await preview(path,url)).text()
 assert.match(html,/Payment received/)
 assert.match(html,/Jamie Lane/)
 assert.doesNotMatch(html,/forged|data:image|cid:/)
 assert.equal((await preview(path+'/waiver.pdf',url)).status,404)
})
