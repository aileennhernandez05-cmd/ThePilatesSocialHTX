// Run only from the owner's trusted machine. This command has no production deployment path.
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {createInterface} from 'node:readline/promises'
import {randomBytes} from 'node:crypto'
const cli='node_modules/wrangler/bin/wrangler.js'
const file='wrangler.owner.json'
function run(args,opts={}){
 const r=spawnSync(process.execPath,[cli,...args],{stdio:'inherit',encoding:'utf8',env:{...process.env,WRANGLER_SEND_METRICS:'false',WRANGLER_HIDE_BANNER:'true'},...opts})
 if(r.status!==0)throw Error('Stopped. Check the Wrangler output. No live site changes are included in this script.')
 return r.stdout
}
if(!process.stdin.isTTY)throw Error('Use a trusted interactive terminal.')
run(['whoami'])
const rl=createInterface({input:process.stdin,output:process.stdout})
try{
 const account=(await rl.question("Enter the 32-character ID of Aileen’s own Cloudflare account shown above. ")).trim()
 if(!/^[a-f0-9]{32}$/.test(account))throw Error('Invalid account ID.')
 if(process.env.CLOUDFLARE_ACCOUNT_ID&&process.env.CLOUDFLARE_ACCOUNT_ID!==account)throw Error('Wrong account in environment.')
 process.env.CLOUDFLARE_ACCOUNT_ID=account
 const subdomain=(await rl.question('Your workers.dev subdomain, without .workers.dev or the Worker name. ')).trim()
 if(!/^[a-z0-9-]{1,63}$/.test(subdomain))throw Error('Invalid subdomain.')
 const first=!existsSync(file)
 const cfg=JSON.parse(readFileSync('wrangler.jsonc','utf8'))
 const previous=first?null:JSON.parse(readFileSync(file,'utf8'))
 if(previous&&(previous.account_id!==account||!/^pshtx-stage-[0-9a-f]{10}$/.test(previous.name)))throw Error('Staging account or name mismatch.')
 cfg.account_id=account
 cfg.name=previous?.name||'pshtx-stage-'+randomBytes(5).toString('hex')
 cfg.vars.SANDBOX_URL='https://'+cfg.name+'.'+subdomain+'.workers.dev'
 if(previous&&previous.vars.SANDBOX_URL!==cfg.vars.SANDBOX_URL)throw Error('Subdomain mismatch.')
 const database=cfg.d1_databases[0]
 database.database_name=cfg.name
 console.log('Staging Worker and D1 database',cfg.name,'in account',account)
 if(await rl.question('Type STAGE to create or update this password-protected sandbox. ')!=='STAGE')throw Error('Cancelled.')
 rl.close()
 const list=()=>JSON.parse(run(['d1','list','--json'],{stdio:['ignore','pipe','inherit']}))
 if(first){
  if(list().some(r=>r.name===cfg.name))throw Error('Existing database name. Stopped.')
  run(['d1','create',cfg.name,'--update-config=false'])
 }
 const row=list().find(r=>r.name===cfg.name)
 if(!row?.uuid||previous&&row.uuid!==previous.d1_databases[0].database_id)throw Error('Could not verify database identity.')
 database.database_id=row.uuid
 writeFileSync(file,JSON.stringify(cfg,null,2)+'\n',{mode:0o600})
 run(['d1','migrations','apply','DB','--remote','--config',file])
 run(['deploy','--config',file])
 if(first){
  console.log('Set a unique owner password of 20 or more characters. Keep it in your password manager.')
  run(['secret','put','SANDBOX_OWNER_PASSWORD','--config',file])
 }
 console.log(cfg.vars.SANDBOX_URL+'/#ideas',cfg.vars.SANDBOX_URL+'/admin#ideas','Username owner')
}finally{rl.close()}
