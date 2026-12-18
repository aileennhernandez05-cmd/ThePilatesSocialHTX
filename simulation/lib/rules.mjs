// An announcement only. Never inherit ticket pricing or capacity from December.
const initial={id:'candlelight-2027',title:'Pilates & R&B',date:'2027-01-22',when:'January',venue:'Forme HTX',price:4000,fee:150,limit:4,
 waiver:'I understand Pilates involves physical activity and I participate at my own risk, and release The Pilates Social HTX, its instructors and venue from liability for injury. All sales are final unless approved by The Pilates Social.',
 waiverVersion:'2027-01-22-v1',accepted:false,sessions:[{at:'19:00',duration:null,capacity:null}],state:'featured'}
// The January event and older bookings share a stable ID. Treat both previous
// titles as aliases on this date only. Leave signed terms and other events intact.
export function eventTitle(row){
 const january=(row.eventId??row.id)===initial.id&&(row.day??row.date)===initial.date
 if(january&&typeof row.title==='string'&&/^(?:candlelight\s+with\s+a\s+view|midnight\s+pilates|pilates\s*&\s*r\s*&\s*b)$/i.test(row.title.trim()))return initial.title
 return row.title
}
export const february={id:'galentine',title:'Galentine and Mimosas',date:'',when:'February',venue:'',price:0,fee:0,limit:4,sessions:[{at:'10:15',duration:45,capacity:null},{at:'11:45',duration:45,capacity:null}],state:'draft'}
const validNumber=(x,min,max)=>Number.isInteger(x)&&x>=min&&x<=max
function clean(e){
 if(!e||typeof e!=='object')return
 const {id,title,date,when,venue,price,fee,limit,sessions,state,opens='',closes=''}=e
 if(!validWindow(opens,closes,date,sessions)||date&&date<='2026-12-12'||!Array.isArray(sessions)||typeof date!=='string')return
 if(typeof id!=='string'||!/^[a-z0-9-]{1,50}$/.test(id)||![title,date,when,venue].every(v=>typeof v==='string'&&v===v.trim()))return
 if(!title||title.length>54||venue.length>120||when.length>32||(!date&&!when))return
 if(date&&(!/^20\d\d-\d\d-\d\d$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date))return
 if(!validNumber(price,0,1000000)||!validNumber(fee,0,100000)||!validNumber(limit,1,4)||!['featured','draft','archived'].includes(state))return
 if(!Array.isArray(sessions)||!sessions.length||sessions.length>12||sessions.some(s=>!s||typeof s.at!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(s.at)||(s.duration!==null&&!validNumber(s.duration,1,600))||(s.capacity!==null&&!validNumber(s.capacity,0,10000))))return
 if(new Set(sessions.map(s=>s.at)).size!==sessions.length)return
 return {id,title,date,when,venue,price,fee,limit,state,opens,closes,sessions:sessions.map(({at,duration,capacity})=>({at,duration,capacity})).sort((a,b)=>a.at.localeCompare(b.at))}
}
function houston(now){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]))
 return parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute
}
function validWindow(opens,closes,date,sessions){
 if(opens===''&&closes==='')return true
 if(!date||!Array.isArray(sessions)||opens>=closes||sessions.some(s=>closes>date+'T'+s?.at))return false
 return [opens,closes].every(t=>{
  if(typeof t!=='string'||!/^20\d\d-\d\d-\d\dT\d\d:\d\d$/.test(t))return false
  const n=Date.parse(t+'Z')
  return Number.isFinite(n)&&[5,6].filter(offset=>houston(n+3600000*offset)===t).length===1
 })
}
export {initial,clean,houston,validNumber}
