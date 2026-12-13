// Materialize one reviewed target in the repo root so relative paths stay valid.
import {createHash} from 'node:crypto'
import {readFileSync,rmSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const target=process.argv[2]
assert(['production','staging'].includes(target),'Expected production or staging')
const production=target==='production'
const output='.release-'+target+'.json'
rmSync(output,{force:true})
const {PSHTX_WORKER_URL:url,PSHTX_D1_ID:id,WORKERS_CI_BRANCH:branch,GITHUB_REF_NAME:ref}=process.env
if(process.env.WORKERS_CI==="1")assert.ok(branch,"Missing Workers Builds branch")
for(const name of [branch,ref])if(name)assert.equal(name,production?'main':'staging','Wrong release branch')
const source=readFileSync('wrangler.'+target+'.jsonc','utf8')
const digest=createHash('sha256').update(url+'|'+id).digest('hex')
assert(source.includes('// Target checksum '+digest+'\n'),'Missing or mismatched PSHTX_WORKER_URL and PSHTX_D1_ID')
const cfg=JSON.parse(source.replace(/^\/\/.*$/gm,''))
const worker=new URL(url).hostname.split('.')[0]
const db=cfg.d1_databases[0]
if(!production)cfg.name=db.database_name=worker
assert(cfg.name===worker&&db.database_name===worker&&db.binding==='DB')
assert(cfg.vars.PSHTX_CONTEXT===(production?'prelaunch':'sandbox')&&cfg.assets.run_worker_first)
assert.deepEqual(cfg.triggers.crons,production?[]:['*/5 * * * *'])
cfg.vars[production?'PRELAUNCH_URL':'SANDBOX_URL']=url
db.database_id=id
writeFileSync(output,JSON.stringify(cfg,null,2)+'\n',{mode:0o600,flag:'wx'})
