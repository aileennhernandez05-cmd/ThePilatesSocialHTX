import {test} from 'node:test'
import assert from 'node:assert/strict'
import {recordVisit,summarizeVisits} from '../lib/core.mjs'
test('Ticket activity counts visits once, accepts late events and never trusts a browser sale',async()=>{
 let rows
 const store={get:async()=>null,getWithMetadata:async()=>rows?{data:rows,etag:1}:null,setJSON:async(_,value)=>{rows=value;return {modified:true}}}
 const info={eventId:'candlelight-2027',visit:crypto.randomUUID()}
 for(const step of ['view','start','submit','start','view'])await recordVisit(store,{...info,step},100)
 await assert.rejects(recordVisit(store,{...info,step:'paid'},101))
 await assert.rejects(recordVisit(store,{...info,step:'view',email:'x'},101))
 assert.ok(!JSON.stringify(rows).includes(info.visit))
 assert.deepEqual(summarizeVisits(rows,[],100),{views:1,starts:1,submits:1,paid:0,idle:0})
 assert.equal(summarizeVisits(rows,[],1800100).idle,1)
 const visit=Object.keys(rows)[0]
 assert.deepEqual(summarizeVisits(rows,[{visit,status:'paid'}],1800100),{views:1,starts:1,submits:1,paid:1,idle:0})
})
