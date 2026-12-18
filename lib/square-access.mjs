// The authorization belongs to the existing website integration, not the
// host's dashboard login. Never forward token or seller metadata to Studio.
export async function customerAccess(cfg,transport=fetch,now=Date.now()){
 const host=cfg.live?'https://connect.squareup.com':'https://connect.squareupsandbox.com'
 if(cfg.prelaunch||!cfg.token||cfg.host!==host)return 'unverified'
 try{
  // Workers rejects redirect: error before sending. Manual returns the 3xx
  // to us so the bearer credential never follows a redirect.
  const res=await transport(host+'/oauth2/token/status',{
   method:'POST',redirect:'manual',signal:AbortSignal.timeout(5000),
   headers:{Authorization:'Bearer '+cfg.token,'Square-Version':'2025-01-23','Content-Type':'application/json'}
  })
  if(!res.ok||res.redirected)return 'unverified'
  const result=await res.json()
  if(result.errors?.length||cfg.appId&&result.client_id!==cfg.appId)return 'unverified'
  if(result.expires_at&&!(Date.parse(result.expires_at)>now))return 'unverified'
  const {scopes}=result
  if(!Array.isArray(scopes)||!scopes.length||!scopes.every(s=>typeof s==='string'&&/^[A-Z_]+$/.test(s)))return 'unverified'
  const read=scopes.includes('CUSTOMERS_READ'),write=scopes.includes('CUSTOMERS_WRITE')
  if(read&&write)return 'both'
  if(scopes.includes('ALL'))return 'unverified'
  return read?'read':write?'write':'neither'
 }catch{
  return 'unverified'
 }
}
