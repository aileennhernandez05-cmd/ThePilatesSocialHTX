export function downloadCopy({id,pdf,text}){
 const bytes=pdf?Uint8Array.from(atob(pdf),v=>v.charCodeAt(0)):text
 const url=URL.createObjectURL(new Blob([bytes],{type:pdf?'application/pdf':'text/plain;charset=utf-8'}))
 const link=document.createElement('a')
 link.download='Pilates-Social-Waiver-'+id+(pdf?'.pdf':'.txt')
 link.href=url
 document.body.append(link)
 link.click()
 link.remove()
 setTimeout(()=>URL.revokeObjectURL(url),60000)
}
