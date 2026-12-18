// Run the real Studio and Guest List source against fictional records only.
// Optional for local setups without Chromium. No server or network required.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {existsSync,readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import admin from '../lib/admin.mjs'
const chrome=['/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].find(p=>{
 if(!existsSync(p))return false
 try{execFileSync(p,['--version'],{stdio:'ignore'});return true}catch{return false}
})
const read=file=>readFileSync('public/'+file,'utf8')
const sample=()=>{
 const event={title:'Pilates & R&B',date:'2027-01-22',state:'featured',venue:'Forme HTX',sessions:[{capacity:32,at:'19:00'}]}
 const seat={id:'PSHTX-C1-1001',name:'Jamie Lane',signed:true,version:0,time:'19:00',day:event.date,code:'PS2.R'+'a'.repeat(32)+'.'+'b'.repeat(40)}
 const order={name:'Taylor Rivera',title:event.title,ref:'R'+'a'.repeat(32),linked:true,canAdjust:true,refunded:0,remaining:1,version:0,status:'paid',total:4150,quantity:1,day:event.date,time:seat.time,waivers:[{...seat,signedAt:'2026-12-18'}]}
 window.accessChecks=0
 window.writes=0
 window.outside=true
 window.fetch=async(path,options={})=>{
  const d=JSON.parse(options.body||'{}')
  let value
  if(path==='/api/admin/adjust-seats'){window.writes++;throw Error('Unexpected seat change')}
  if(path==='/api/admin/checkin'){
   if(!d.id)value={title:event.title,day:seat.day,guests:[seat]}
   else if(d.inspect)value={...seat,result:seat.in?'already':'ready',local:window.outside?'2026-12-18T11:00':'2027-01-22T18:43'}
   else{
    if(!d.confirm||d.version!==seat.version)throw Error('Missing intent')
    window.writes++
    seat.in=!d.undo
    seat.enteredAt=d.undo?null:Date.parse('2027-01-23T00:43Z')
    seat.version++
    value={...seat,result:d.undo?'undone':'ok'}
   }
  }else if(path==='/api/admin/customer-access'){
   window.accessChecks++
   value={access:'both'}
  }else if(path==='/api/admin/orders')value={orders:[order],canImport:true,mode:'live'}
  else if(path==='/api/admin/ideas')value={notes:[],count:0}
  else if(path==='/api/admin/buyer-contact')value={name:order.name,phone:'713-555-0127'}
  else if(path==='/api/admin')value={events:[event],mode:'live',open:true,ready:true,checks:{},vendors:[],stats:{sold:1,checked:0,gross:4150,review:0,classes:[{occupied:1,paid:1}]}}
  else throw Error('Unexpected request')
  return {ok:true,json:async()=>structuredClone(value)}
 }
}
const verify=async door=>{
 const by=id=>document.getElementById(id)
 const wait=async()=>new Promise(resolve=>setTimeout(resolve,65))
 const check=(ok,label)=>{if(!ok)throw Error(label)}
 const fit=()=>check(document.documentElement.scrollWidth<=innerWidth+1,'Overflow '+document.documentElement.scrollWidth+'/'+innerWidth)
 try{
  await wait()
  if(!door){
   check(!by('content').hidden&&by('mode').hidden,'Overview or live badge')
   check(document.querySelectorAll('nav button').length===5,'Bottom rail')
   fit()
   check(window.accessChecks===0,'No Square lookup on overview')
   by('eventTab').click()
   await wait()
   by('setup').open=true
   await wait()
   check(window.accessChecks===1&&by('customerAccess').textContent.includes('Read and write confirmed'),'Customer permission summary')
   fit()
   by('setup').open=false
   by('orderTab').click()
   await wait()
   check(!by('sales').hidden,'Navigation')
   const card=document.querySelector('.order')
   check(card&&!card.open&&card.querySelector('summary').innerText.includes('Taylor Rivera'),'Collapsed buyer')
   check(!by('orders').innerText.includes('Resend'),'Crowded summary')
   check(!by('mode').innerText.includes('Live')&&by('legacy').open===false,'Hide operational tools')
   by('more').click()
   check(by('options').open,'Studio menu')
   by('options').querySelector('.x').click()
   fit()
   card.querySelector('summary').click()
   card.querySelector('.buyerContact summary').click()
   await wait()
   check(card.innerText.includes('713-555-0127'),'Contact')
   const release=card.querySelector('.seatEdit')
   check(release&&!release.open,'Release tools should stay collapsed')
   release.querySelector('summary').click()
   check(release.querySelector('button').disabled,'No selection yet')
   release.querySelector('input').click()
   window.confirm=()=>false
   release.querySelector('button').click()
   check(release.querySelector('button').textContent==='Release 1 seat'&&window.writes===0,'No seat change without confirmation')
   fit()
   by('query').value='Jamie'
   by('query').dispatchEvent(new Event('input'))
   check(document.querySelector('.order')&&!by('orders').innerText.includes('555-0127'),'Search by guest')
  }else{
   const tap=async()=>{by('rows').querySelector('button').click();await wait()}
   const click=async id=>{by(id).click();await wait()}
   await tap()
   check(by('confirmEntry').open&&by('mark').disabled&&window.writes===0,'Date exception guard')
   fit()
   await click('dismiss')
   window.outside=false
   await tap()
   check(by('confirmEntry').open&&by('entryType').textContent==='Early arrival'&&window.writes===0,'Early alert '+[by('entryType').textContent,by('confirmEntry').open,window.writes,by('result').textContent].join(' '))
   await click('mark')
   check(by('attendance').innerText.startsWith('1 of 1')&&window.writes===1,'Confirm arrival')
   await tap()
   check(by('mark').textContent==='Undo check-in'&&by('confirmEntry').open,'Correct action')
   await click('mark')
   check(by('attendance').innerText.startsWith('0 of 1')&&window.writes===2,'Undo')
   by('inspect').checked=true
   await tap()
   check(!by('confirmEntry').open&&window.writes===2,'Verify only must never admit')
   by('inspect').checked=false
   window.testScan()
   await wait()
   check(by('confirmEntry').open&&window.writes===2,'Scan should wait')
   await click('mark')
   check(window.writes===3&&by('attendance').innerText.startsWith('1 of 1'),'Scan after undo')
   fit()
  }
  window.parent.postMessage('PASSED '+innerWidth,'*')
 }catch(e){window.parent.postMessage('FAILED '+e.message,'*')}
}
test('Studio and door use compact rows and confirmed arrivals at phone widths',{skip:!chrome&&'Chromium unavailable'},()=>{
 const dir=mkdtempSync(join(tmpdir(),'studio-mobile-'))
 try{
  for(const door of [false,true]){
   const css=door?read('guest.css'):['ideas.css','studio-notes.css','studio.css'].map(read).join('\n')
   const js=door?read('checkin.js').replace(/^import .*\n/,'')+"\nwindow.testScan=()=>onCode(guests[0].code)":read('studio.js')
   const doc=(door?read('checkin.html'):admin).replace(/<link[^>]*>|<script[^>]*><\/script>/g,'').replace(/<img [^>]*>/g,'')
   const page=doc.replace(/<\/html>|<\/body>/g,'')+'<style>'+css+'</style><script>('+sample+')();</script><script>'+js+'</script><script>('+verify+')('+door+')</script>'
   const path=join(dir,'check.html')
   writeFileSync(path,page)
   for(const width of [320,390]){
    const shell=join(dir,'shell.html')
    writeFileSync(shell,'<body><script>onmessage=e=>document.body.textContent=e.data</script><iframe width="'+width+'" height="844" src="check.html'+(door?'#studio':'')+'"></iframe>')
    const html=execFileSync(chrome,['--headless','--disable-gpu','--disable-background-networking','--disable-dev-shm-usage','--no-first-run','--user-data-dir='+dir+'/profile','--window-size=800,920','--virtual-time-budget=3000','--dump-dom',pathToFileURL(shell).href],{timeout:25000,encoding:'utf8',stdio:['ignore','pipe','pipe']})
    assert.ok(html.includes('<body>PASSED '+width+'</body>'),(door?'Door':'Studio')+' '+width+' '+html.slice(-230))
   }
  }
 }finally{rmSync(dir,{recursive:true,force:true})}
})
