const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'private,no-store'}})
// Shared with the Netlify build. Only explicitly featured, consenting notes can leave the studio.
const ideaTopics=['Theme & style','The class','Venue & music','Food & drinks','Vendors','Tickets & check-in','Anything else']
function cleanNote(d){
 if(!d||d.website||!ideaTopics.includes(d.topic)||typeof d.author!=='string'||typeof d.idea!=='string')return
 const author=d.author.trim().replace(/\s+/g,' '),idea=d.idea.trim()
 if(!author||author.length>40||!idea||idea.length>420||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(author+idea))return
 return {author,idea,topic:d.topic,permission:d.permission===true?1:0}
}
const publicNote=n=>({author:n.author.split(/\s+/)[0],idea:n.idea,topic:n.topic})
const validDraw=k=>typeof k==='string'&&/^[0-9a-f-]{36}$/.test(k)
async function digestNote(value){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))
 return [...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('')
}
export async function ideaApi(req,env,path){
 const db=env.DB,guest=path==='/api/ideas',now=Date.now()
 // Authentication enforced in worker.mjs before this handler.
 const owners='/api/admin/ideas'
 const pick='id,author,topic,idea,permission,submitted,state,drawn,featured'
 if(req.method==='GET'){
  if(guest){
   const {results}=await db.prepare('SELECT author,idea,topic FROM social_notes WHERE permission=1 AND featured IS NOT NULL ORDER BY featured DESC LIMIT 6').all()
   return json({features:results.map(publicNote)})
  }
  if(path!==owners)return json({},405)
  const {results}=await db.prepare('SELECT '+pick+' FROM social_notes WHERE drawn IS NOT NULL ORDER BY drawn DESC').all()
  const {count}=await db.prepare("SELECT COUNT(*) AS count FROM social_notes WHERE state='sealed'").first()
  return json({count,notes:results})
 }
 if(req.method!=='POST')return json({},405)
 if(!req.headers.get('content-type')?.startsWith('application/json')||['cross-site','same-site'].includes(req.headers.get('sec-fetch-site'))||(!guest&&req.headers.get('x-studio')!=='1'))return json({},403)
 if(Number(req.headers.get('content-length'))>4096)return json({},413)
 const raw=await req.text()
 if(raw.length>4096)return json({},413)
 let d
 try{d=JSON.parse(raw)}catch{return json({},400)}
 if(!d||typeof d!=='object')return json({},400)
 if(guest){
  const n=cleanNote(d)
  if(!n)return json({},400)
  const id=await digestNote(JSON.stringify([n.author.toLowerCase(),n.idea.toLowerCase().replace(/\s+/g,' ')]))
  const bucket=await digestNote([new Date().toISOString().slice(0,10),req.headers.get('cf-connecting-ip')||'guest'].join('/'))
  const result=await db.prepare('INSERT INTO social_notes(id,author,topic,idea,permission,bucket,submitted) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM social_notes WHERE bucket=? AND submitted>?)<8 ON CONFLICT(id) DO NOTHING').bind(id,n.author,n.topic,n.idea,n.permission,bucket,now,bucket,now-3600000).run()
  if(!result.meta.changes&&!await db.prepare('SELECT 1 FROM social_notes WHERE id=?').bind(id).first())return json({},429)
  return json({received:true},201)
 }
 if(path===owners+'/draw'){
  if(!validDraw(d.key))return json({},400)
  // Draw and reserve in one SQLite statement. The client reuses the key after a lost response.
  const note=await db.prepare("UPDATE social_notes SET state='drawn',drawn=?,draw_key=? WHERE id=(SELECT id FROM social_notes WHERE state='sealed' ORDER BY random() LIMIT 1) AND NOT EXISTS (SELECT 1 FROM social_notes WHERE draw_key=?) RETURNING "+pick).bind(now,d.key,d.key).first()||await db.prepare('SELECT '+pick+' FROM social_notes WHERE draw_key=?').bind(d.key).first()
  return json({note:note||null})
 }
 if(path!==owners+'/update'||typeof d.id!=='string')return json({},400)
 let query
 if(['drawn','saved','used','archived'].includes(d.state)){
  query=db.prepare("UPDATE social_notes SET state=?, featured=CASE WHEN ?='archived' THEN NULL ELSE featured END WHERE id=? AND drawn IS NOT NULL AND state=?").bind(d.state,d.state,d.id,d.previous||'')
 }else if(typeof d.feature==='boolean'){
  query=db.prepare("UPDATE social_notes SET featured=? WHERE id=? AND permission=1 AND drawn IS NOT NULL AND state!='archived'").bind(d.feature?now:null,d.id)
 }else return json({},400)
 return (await query.run()).meta.changes?json({saved:true}):json({},409)
}
