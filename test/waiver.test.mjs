import test from 'node:test'
import assert from 'node:assert/strict'
import {PDFDocument,PDFName,decodePDFRawStream} from 'pdf-lib'
import {declaration,waiverPDF} from '../lib/waiver.mjs'
import {initial} from '../lib/rules.mjs'

async function render(count,overrides={}){
 const order={title:initial.title,ids:Array.from({length:count},(_,n)=>'PSHTX-C1-100'+(n+1))}
 const saved={venue:initial.venue,waiver:initial.waiver,waiverVersion:initial.waiverVersion,
  consentAt:'2026-12-17T15:00:00.000Z',signature:{name:'Jamie Sample',declaration},...overrides}
 const bytes=await waiverPDF(order,saved,'Friday, January 22, 2027','7:00 PM CT')
 const pdf=await PDFDocument.load(bytes)
 assert.equal(pdf.getCreationDate().toISOString(),saved.consentAt)
 // Read dynamic text operators only. The static letterhead is a separate XObject.
 const pages=pdf.getPages().map(page=>{
  const content=page.node.Contents()
  let text=''
  for(let i=0;i<content.size();i++){
   const data=Buffer.from(decodePDFRawStream(content.lookup(i)).decode()).toString('latin1')
   for(const [,hex] of data.matchAll(/<([0-9a-f]+)> Tj/gi))text+=Buffer.from(hex,'hex').toString('latin1')+' '
  }
  assert.ok(page.node.Resources().has(PDFName.of('XObject')))
  return text.replace(/\s+/g,' ').trim()
 })
 return {saved,order,pages}
}
test('each participant copy holds a single ticket and the signed version and local time',async()=>{
 const {order,saved,pages}=await render(1)
 assert.equal(pages.length,1)
 const [body]=pages
 for(const field of [saved.waiver,saved.waiverVersion,declaration,order.title,saved.venue,...order.ids])assert.ok(body.includes(field),field)
 assert.equal(body.match(/Jamie Sample/g).length,1)
 assert.equal(body.match(/PSHTX-C1-/g).length,1)
 assert.match(body,/December 17, 2026 · 9:00 AM (CST|GMT-6)/)
 assert.match(body,/Page 1 of 1/)
})
test('a personal waiver can never certify a group or a gift recipient',async()=>{
 for(const count of [0,2,3,4])await assert.rejects(render(count),/exactly one ticket/)
 const {pages}=await render(3,{orderOnly:true})
 assert.match(pages[0],/Sales acceptance only/)
 assert.doesNotMatch(pages[0],/PSHTX-C1-/)
})
test('long saved terms retain the full record and leave the signature and ticket together',async()=>{
 const waiver='A long saved paragraph. '.repeat(112)+'Z'.repeat(300)+' End.'
 const {order,pages}=await render(1,{waiver,waiverVersion:'archived-v2',consentAt:'2026-07-21T18:09:57.000Z'})
 assert.ok(pages.length>1)
 assert.equal(pages.join('').match(/A long saved paragraph\./g).length,112)
 assert.equal(pages.join('').match(/Z/g).length,300)
 assert.ok(pages.every((p,i)=>p.includes('archived-v2')&&p.includes('Page '+(i+1)+' of '+pages.length)))
 assert.ok(pages.some(p=>p.includes('End.')))
 assert.ok(pages.slice(0,-1).every(p=>!p.includes('Jamie Sample')))
 const end=pages.at(-1)
 assert.ok(end.includes('Jamie Sample')&&end.includes(declaration)&&order.ids.every(id=>end.includes(id)))
 assert.match(end,/July 21, 2026 · 1:09 PM (CDT|GMT-5)/)
})
