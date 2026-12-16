import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'

for(const target of ['production','staging']){
 test(target+' release only accepts the intended branch and database',t=>{
  const cwd=mkdtempSync(join(tmpdir(),'pshtx-release-'))
  t.after(()=>rmSync(cwd,{recursive:true,force:true}))
  const prod=target==='production'
  const name=prod?'pshtx-prod':'pshtx-stage-fixture'
  const url='https://'+name+'.example.workers.dev'
  const id='fixture-'+target
  const file='wrangler.'+target+'.jsonc'
  const digest=createHash('sha256').update(url+'|'+id).digest('hex')
  const template=readFileSync(file,'utf8')
  assert.match(template,/Target checksum [a-f0-9]{64}\n/)
  writeFileSync(join(cwd,file),template.replace(/Target checksum [a-f0-9]{64}/,'Target checksum '+digest))
  const output=join(cwd,'.release-'+target+'.json')
  const run=overrides=>spawnSync(process.execPath,[resolve('scripts/release-config.mjs'),target],{
   cwd,env:{WORKERS_CI:'1',WORKERS_CI_BRANCH:prod?'main':'staging',PSHTX_WORKER_URL:url,PSHTX_D1_ID:id,...overrides}
  }).status
  assert.equal(run({}),0)
  const config=JSON.parse(readFileSync(output,'utf8'))
  assert.equal(config.name,name)
  assert.equal(config.d1_databases[0].database_id,id)
  assert.equal(config.vars.PSHTX_CONTEXT,prod?'live':'sandbox')
  if(prod){
   assert.deepEqual(config.vars,{PSHTX_CONTEXT:'live',PSHTX_ORIGIN:'https://pilatessocialhtx.com',SQUARE_ENV:'production',SQUARE_EMBEDDED:'enabled'})
   assert.equal(config.workers_dev,false)
  }else assert.equal(config.vars.SANDBOX_URL,url)
  assert.deepEqual(config.triggers.crons,prod?[]:['*/5 * * * *'])
  assert.ok(!config.vars.PSHTX_LIVE_SALES)
  if(prod){
   const source=readFileSync(join(cwd,file),'utf8')
   for(const edit of [source.replace('"SQUARE_EMBEDDED": "enabled"','"SQUARE_EMBEDDED": "disabled"'),source.replace('"live"','"prelaunch"'),source.replace('"production"','"sandbox"'),source.replace('"vars": {','"vars": {"PSHTX_LIVE_SALES":"enabled",'),source.replace('pilatessocialhtx.com','example.org')]){
    writeFileSync(join(cwd,file),edit)
    assert.equal(run({}),1)
    assert.ok(!existsSync(output))
   }
   writeFileSync(join(cwd,file),source)
  }
  for(const inputs of [{WORKERS_CI_BRANCH:''},{WORKERS_CI_BRANCH:prod?'staging':'main'},{PSHTX_D1_ID:'wrong'},{PSHTX_WORKER_URL:'https://wrong.example'}]){
   assert.equal(run(inputs),1)
   assert.ok(!existsSync(output))
  }
 })
}
