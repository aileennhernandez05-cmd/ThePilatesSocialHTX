import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {confirmation} from '../lib/mail.mjs'
import {initial} from '../lib/rules.mjs'

const a={ids:['DEMO-1'],eventId:initial.id,day:initial.date,at:'19:00',qty:1,total:4150,title:initial.title}
const seats=[{id:'DEMO-1',signed:false,url:'https://example.com/ticket'}]
const render=(address,event=a)=>confirmation(event,{venue:'Forme HTX',address},seats,['data:image/png;base64,TEST'])

test('The title remains readable with images off and the only banner photo is the unlettered venue original',async()=>{
 const {html,text,attachments}=await render('Forme HTX, 100 Example St, Floor 11')
 const photo=attachments.find(t=>t.content_id==='skyline')
 assert.ok(Buffer.from(photo.content,'base64').equals(readFileSync('public/forme-night.jpg')))
 assert.match(html,/bgcolor="#1c101b" background="cid:skyline"/)
 const visible=html.replace(/<style[\s\S]*?<\/style>/g,'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').replaceAll('&amp;','&')
 assert.equal(visible.split(initial.title).length,2)
 for(const body of [visible,text]){
  assert.equal(body.match(/Forme HTX/g)?.length,1)
  assert.ok(body.includes('100 Example St, Floor 11'))
  assert.ok(body.includes('7:00 PM CT'))
 }
 assert.equal(attachments.filter(t=>t.content_id==='qr0').length,1)
 assert.equal(attachments.length,2)
 assert.doesNotMatch(html,/<img[^>]+src="https?:/i)
})
test('Venue formatting is conservative, handles punctuation and escapes untrusted text',async()=>{
 for(const [raw,want] of [['FORME HTX · Suite 8','Suite 8'],['Forme HTX Annex, 88 Main','Forme HTX Annex, 88 Main'],['Forme HTX, A & B <floor>','A &amp; B &lt;floor&gt;']]){
  const {html}=await render(raw)
  assert.ok(html.includes(want))
  assert.ok(!html.includes('<floor>'))
 }
 const other=await render('Sample',{...a,title:'Evening Movement'})
 assert.equal(other.attachments.length,1)
 assert.doesNotMatch(other.html,/cid:skyline|Pilates &amp; R&amp;B/)
 assert.match(other.html,/>Evening Movement<\/h1>/)
})
