// The original ETag storage contract, backed by conditional D1 writes.
export function hostedStore(db,scope){
 if(!db||!/^pshtx-v2-(live|sandbox-[a-z0-9-]{1,35})$/.test(scope))throw Error('Missing database')
 const query=(sql,...args)=>db.prepare(sql).bind(scope,...args)
 async function getWithMetadata(key){
  const row=await query('SELECT payload,version FROM social_records WHERE namespace=? AND key=?',key).first()
  return row?{data:JSON.parse(row.payload),etag:row.version}:null
 }
 return {
  getWithMetadata,
  async get(key){return (await getWithMetadata(key))?.data??null},
  // One lookup per batch. Only buyer names for the requested website sales
  // leave D1. Contact details remain behind the single-order Studio endpoint.
  async buyerNames(refs){
   const names=new Map()
   for(let i=0;i<refs.length;i+=150){
    const keys=refs.slice(i,i+150).map(ref=>'reg:'+ref)
    const {results}=await query(`SELECT key,json_extract(payload,'$.name') AS name
     FROM social_records WHERE namespace=? AND key IN (SELECT value FROM json_each(?))`,JSON.stringify(keys)).all()
    for(const {key,name} of results)if(typeof name==='string')names.set(key.slice(4),name)
   }
   return names
  },
  async setJSON(key,data,opts){
   const body=JSON.stringify(data)
   if(body.length>1300000)throw Error('Storage partition needs rotation')
   let result
   if(opts.onlyIfNew)result=await query('INSERT INTO social_records(namespace,key,payload) VALUES(?,?,?) ON CONFLICT DO NOTHING',key,body).run()
   else if(opts.onlyIfMatch)result=await query('UPDATE social_records SET payload=?3,version=version+1 WHERE namespace=?1 AND key=?2 AND version=?4',key,body,opts.onlyIfMatch).run()
   else throw Error('Conditional write required')
   return {modified:result.meta.changes===1}
  },
  async list({prefix}){const {results}=await query('SELECT key FROM social_records WHERE namespace=? AND key LIKE ?',prefix+'%').all();return {blobs:results}}
 }
}

export async function change(store,key,initial,apply){
 for(let attempt=0;attempt<40;attempt++){
  const entry=await store.getWithMetadata(key)
  if(entry&&!entry.etag)throw Error('Missing etag')
  const value=entry?entry.data:structuredClone(initial)
  const result=apply(value)
  const response=await store.setJSON(key,value,entry?{onlyIfMatch:entry.etag}:{onlyIfNew:true})
  if(response.modified)return result
  await new Promise(resolve=>setTimeout(resolve,Math.random()*Math.min(100,attempt*10)))
 }
 throw Error('Storage busy')
}
