import {createHash} from 'node:crypto'

// This is a US location. Never manufacture an area code for a local number.
export function squarePhone(input){
 const value=String(input??'').replace(/[(). -]/g,'')
 if(/^\d{10}$/.test(value))return '+1'+value
 if(/^1\d{10}$/.test(value))return '+'+value
 if(/^\+[1-9]\d{8,14}$/.test(value)&&(!value.startsWith('+1')||value.length===12))return value
 return null
}

const canonical=s=>String(s??'').normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase()
const sameBuyer=(p,r)=>p?.id&&canonical(p.email_address)===canonical(r.email_address)&&
 squarePhone(p.phone_number)===r.phone_number&&
 canonical([p.given_name,p.family_name].join(' '))===canonical(r.display_name)

// Resolve the directory contact using server-side Square responses only.
// No updates, merges, card storage, or marketing subscriptions.
export async function squareBuyer(sq,recipient,firstName,lastName){
 const {display_name,email_address,phone_number}=recipient
 const search=(field,exact)=>sq('customers/search',{limit:2,query:{filter:{[field]:{exact}}}})
 try{
  const matches=await Promise.all([search('email_address',email_address),search('phone_number',phone_number)])
  const ids=new Set()
  for(const page of matches){
   if(!page||page.cursor||page.errors?.length||!Array.isArray(page.customers??[]))return null
   for(const customer of page.customers??[]){
    if(!sameBuyer(customer,recipient))return null
    ids.add(customer.id)
   }
  }
  if(ids.size)return ids.size===1?[...ids][0]:null

  // Preserve compound names from the form. Older clients only sent a full name.
  const parts=display_name.trim().split(/\s+/)
  const structured=typeof firstName==='string'&&typeof lastName==='string'&&
   firstName.trim()&&lastName.trim()&&firstName.trim()+' '+lastName.trim()===display_name
  const given_name=structured?firstName.trim():parts.shift()
  const family_name=structured?lastName.trim():parts.join(' ')
  const contact={given_name,...(family_name&&{family_name}),email_address,phone_number}
  // Simultaneous checkouts and search indexing delays must not create duplicates.
  const idempotency_key='ps-'+createHash('sha256').update(JSON.stringify(contact)).digest('hex').slice(0,38)
  const {customer}=await sq('customers',{...contact,idempotency_key})
  return sameBuyer(customer,recipient)?customer.id:null
 }catch{
  // Directory outages must not block tickets or cause a second payment attempt.
  return null
 }
}
