import {PDFDocument, StandardFonts, rgb} from 'pdf-lib'

export const declaration='I agree to the waiver and sales terms and sign electronically using my name above.'

// Derive each copy from the saved order, never from the current event settings.
export async function waiverPDF(a,r,date,time){
 const doc=await PDFDocument.create({updateMetadata:false})
 doc.setTitle('Liability waiver | The Pilates Social HTX')
 doc.setCreationDate(new Date(r.consentAt))
 const body=await doc.embedFont(StandardFonts.Helvetica)
 const title=await doc.embedFont(StandardFonts.TimesRoman)
 const italic=await doc.embedFont(StandardFonts.TimesRomanItalic)
 const wine=rgb(.37,.065,.16),ink=rgb(.22,.14,.17),blush=rgb(.995,.915,.93)
 let page,y
 function start(){
  page=doc.addPage([612,792])
  page.drawRectangle({x:0,y:688,width:612,height:104,color:blush})
  page.drawText('T H E   P I L A T E S   S O C I A L   H T X',{x:54,y:741,size:11,font:body,color:wine})
  page.drawText('Liability waiver',{x:54,y:702,size:31,font:title,color:wine})
  page.drawLine({start:{x:54,y:64},end:{x:558,y:64},thickness:.7,color:blush})
  page.drawText('Purchaser copy     /     '+(doc.getPageCount()),{x:54,y:42,size:10,font:body,color:wine})
  y=648
 }
 function write(value,font=body,size=12,color=ink){
  const line=t=>{
   if(y<90)start()
   page.drawText(t,{x:54,y,font,size,color})
   y-=size*1.55
  }
  for(const paragraph of value.replace(/\r\n?/g,'\n').split('\n')){
   let text=''
   for(const part of paragraph.split(/(\s+)/)){
    if(font.widthOfTextAtSize(text+part,size)>504&&text){line(text);text=''}
    for(const ch of part){
     if(font.widthOfTextAtSize(text+ch,size)>504){line(text);text=''}
     text+=ch
    }
   }
   line(text)
  }
 }
 start()
 write(a.title,title,22,wine)
 write(date+'  /  '+time+'  /  '+r.venue)
 y-=25
 write(r.waiver,body,13)
 if(y<268)start()
 y-=24
 write(r.signature.declaration)
 y-=14
 write(r.signature.name,italic,24,wine)
 write('Signed electronically  /  '+r.consentAt,body,10)
 write('Waiver version  /  '+r.waiverVersion,body,10)
 write('Tickets  /  '+a.ids.join(', '),body,10)
 return Buffer.from(await doc.save({useObjectStreams:false})).toString('base64')
}
