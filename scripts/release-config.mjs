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
assert(cfg.assets.run_worker_first&&cfg.preview_urls===false)
if(production){
 assert.equal(cfg.workers_dev,false)
 assert.deepEqual(cfg.vars,{PSHTX_CONTEXT:'live',SQUARE_ENV:'production',SQUARE_EMBEDDED:'enabled',PSHTX_ORIGIN:'https://pilatessocialhtx.com'})
}else{
 assert.equal(cfg.vars.PSHTX_CONTEXT,'sandbox')
 assert.ok(!('PSHTX_LIVE_SALES' in cfg.vars))
 cfg.vars.SANDBOX_URL=url
}
assert.deepEqual(cfg.triggers.crons,production?[]:['*/5 * * * *'])
// An explicit build-time opt-in adds the reconciliation timer to this target.
// Preserve the checked-in release defaults when no opt-in is present.
if(process.env.SYNC_TICKET_PAYMENTS==='enabled'){
 cfg.vars.SYNC_TICKET_PAYMENTS='enabled'
 cfg.triggers.crons=['*/5 * * * *']
}
db.database_id=id
writeFileSync(output,JSON.stringify(cfg,null,2)+'\n',{mode:0o600,flag:'wx'})
