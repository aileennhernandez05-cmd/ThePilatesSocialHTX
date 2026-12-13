import {Miniflare} from 'miniflare-v4'
import {randomBytes} from 'node:crypto'
import {readFileSync} from 'node:fs'
const site='http://127.0.0.1:8787'
const pass=randomBytes(22).toString('base64url')
const mf=new Miniflare({
 host:'127.0.0.1',port:8787,modules:true,scriptPath:'.wrangler/build/worker.js',compatibilityDate:'2026-04-01',compatibilityFlags:['nodejs_compat'],
 d1Databases:['DB'],bindings:{PSHTX_CONTEXT:'sandbox',SANDBOX_ID:'local',SANDBOX_URL:site,SANDBOX_OWNER_PASSWORD:pass,SANDBOX_CHECKIN_PIN:'000000'},
 serviceBindings:{ASSETS:req=>{
  const name=new URL(req.url).pathname
  if(!/^\/[a-zA-Z0-9_./-]+$/.test(name)||name.includes('..'))return new Response(null,{status:404})
  const type=({html:'text/html;charset=utf-8',svg:'image/svg+xml',css:'text/css',js:'text/javascript',jpg:'image/jpeg',webp:'image/webp',mp4:'video/mp4',ttf:'font/ttf'})[name.split('.').pop()]
  try{return new Response(readFileSync('public'+name),{headers:{'content-type':type||'application/octet-stream'}})}catch{return new Response(null,{status:404})}
 }},
 outboundService:()=>new Response(null,{status:503})
})
const db=await mf.getD1Database('DB')
for(const file of ['0001_records','0002_ideas']){
 const sql=readFileSync('migrations/'+file+'.sql','utf8').replaceAll('--> statement-breakpoint','')
 await db.exec(sql.split(';').filter(s=>s.trim()).map(s=>s.replace(/\s+/g,' ')+';').join('\n'))
}
console.log('Local test only • '+site+' • username owner • disposable password '+pass)
console.log('No external requests or persistent records. Stop with Ctrl+C.')
process.once('SIGINT',()=>mf.dispose())
