import {PDFDocument,StandardFonts,rgb,setCharacterSpacing} from 'pdf-lib'
import {letterhead,bow} from './waiver-paper.mjs'

export const declaration='I agree to the waiver and sales terms and sign electronically using my name above.'

const wine=rgb(.35,.07,.16),rose=rgb(.50,.15,.26),ink=rgb(.21,.14,.16)
const muted=rgb(.39,.26,.29),hairline=rgb(.82,.66,.63),blush=rgb(252/255,239/255,237/255)
const width=612,height=792,margin=66,measure=width-2*margin,bottom=691

// Wrap the saved text, including long uninterrupted strings, without truncation.
function wrap(value,font,size,limit){
 const lines=[]
 for(const para of value.replace(/\r\n?/g,'\n').replace(/\t/g,'    ').split('\n')){
  let line=''
  for(const word of para.split(/( +)/).filter(Boolean)){
   if(line&&font.widthOfTextAtSize(line+word,size)>limit){
    lines.push(line.trimEnd())
    line=''
    if(!word.trim())continue
   }
   if(font.widthOfTextAtSize(word,size)<=limit){line+=word;continue}
   for(const ch of word){
    if(font.widthOfTextAtSize(line+ch,size)>limit){lines.push(line);line=''}
    line+=ch
   }
  }
  lines.push(line.trimEnd())
 }
 return lines
}

// Only the letterhead is shared. Derive every value from this booking's snapshot.
export async function waiverPDF(a,r,date,time){
 if(!r.orderOnly&&(a.ids?.length!==1||!a.ids[0]))throw Error('A participant copy requires exactly one ticket.')
 const doc=await PDFDocument.create({updateMetadata:false})
 const signed=new Date(r.consentAt)
 doc.setTitle('Liability Waiver | The Pilates Social HTX')
 doc.setAuthor('The Pilates Social HTX')
 doc.setSubject(a.title+' / '+r.consentAt)
 doc.setCreationDate(signed)
 const [paper]=await doc.embedPdf(letterhead,[0])
 const ribbon=await doc.embedJpg(bow)
 const [body,bold,serif,italic]=await Promise.all([
  StandardFonts.Helvetica,StandardFonts.HelveticaBold,StandardFonts.TimesRoman,StandardFonts.TimesRomanItalic
 ].map(f=>doc.embedFont(f)))
 const local=opts=>new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',...opts}).format(signed).replace(/[\u202f\u00a0]/g,' ')
 const signedDate=local({month:'long',day:'numeric',year:'numeric'})
 const signedTime=local({hour:'numeric',minute:'2-digit',timeZoneName:'short'})
 let page,y
 function type(str,x,top,font,size,color,align='left',spacing=0){
  const len=font.widthOfTextAtSize(str,size)+Math.max(0,str.length-1)*spacing
  if(spacing)page.pushOperators(setCharacterSpacing(spacing))
  page.drawText(str,{x:x-(align==='center'?len/2:align==='right'?len:0),y:height-top,font,size,color})
  if(spacing)page.pushOperators(setCharacterSpacing(0))
  return len
 }
 function rule(x1,x2,top){
  page.drawLine({start:{x:x1,y:height-top},end:{x:x2,y:height-top},thickness:.55,color:hairline})
 }
 function label(str,top,x=margin){
  return type(str,x,top,bold,9,rose,'left',1.45)
 }
 function heading(str){
  const len=label(str,y)
  rule(margin+len+14,width-margin,y-3)
  y+=29
 }
 const titleLines=wrap(a.title.replace(/[\r\n\t]+/g,' '),serif,22,measure)
 const venue=r.venue.replace(/[\r\n\t]+/g,' ')
 const schedule=date+'   ·   '+time
 const details=schedule+'   ·   '+venue
 const eventLines=body.widthOfTextAtSize(details,12)<=measure?[details]:[schedule,...wrap(venue,body,12,measure)]
 function start(){
  page=doc.addPage([width,height])
  page.drawPage(paper)
  y=238
  for(const line of titleLines){
   type(line,width/2,y,serif,22,wine,'center')
   y+=26
  }
  for(const line of eventLines){
   type(line,width/2,y,body,12,muted,'center')
   y+=17
  }
  y+=34
 }
 // Start the existing sales sentence on its own line without editing the terms.
 const terms=wrap(r.waiver.replace(/\. (?=All sales are final\b)/g,'.\n').replace(/(?:\r?\n[ \t]*){3,}/g,'\n\n'),body,15,measure)
 let nameSize=26
 let names=wrap(r.signature.name,italic,nameSize,measure-42)
 while(names.length>3&&nameSize>16){
  nameSize-=2
  names=wrap(r.signature.name,italic,nameSize,measure-42)
 }
 const nameHeight=nameSize+3
 const confirmation=wrap(r.signature.declaration,body,13.25,measure-141)
 const ids=wrap(r.orderOnly?'Sales acceptance only. Each attendee signs separately.':a.ids[0],body,12,measure)
 const boxHeight=76+names.length*nameHeight+confirmation.length*19
 const recordHeight=boxHeight+59+(ids.length-1)*17
 start()
 heading('PARTICIPATION & SALES TERMS')
 for(const [i,line] of terms.entries()){
  if(y>bottom||(i>0&&i===terms.length-2&&y+23>bottom)){
   start()
   heading('PARTICIPATION & SALES TERMS  /  CONTINUED')
  }
  if(line)type(line,margin,y,body,15,ink)
  y+=line?23:12
 }
 y+=11
 // Keep the signature, declaration and booking references together.
 if(y+recordHeight>bottom)start()
 const panelTop=y
 page.drawRectangle({x:margin,y:height-panelTop-boxHeight,width:measure,height:boxHeight,color:blush})
 label('ELECTRONIC SIGNATURE',y+25,margin+21)
 type(signedDate+'   ·   '+signedTime,width-margin-21,y+25,body,10.5,muted,'right')
 y+=63
 for(const line of names){
  type(line,margin+21,y,italic,nameSize,wine)
  y+=nameHeight
 }
 rule(margin+21,width-margin-103,y-16)
 y+=5
 for(const line of confirmation){
  type(line,margin+21,y,body,13.25,ink)
  y+=19
 }
 const sealY=height-panelTop-boxHeight+21
 page.drawImage(ribbon,{x:width-margin-81,y:sealY,width:57,height:57})
 y=panelTop+boxHeight+36
 const labelWidth=label(r.orderOnly?'PURCHASE RECORD':'TICKET NUMBER',y)
 rule(margin+labelWidth+14,width-margin,y-3)
 y+=23
 for(const line of ids){type(line,margin,y,body,12,ink);y+=17}
 const pages=doc.getPages()
 const idText='Version '+r.waiverVersion.replace(/[\r\n\t]+/g,' ')
 const split=Math.ceil(idText.length/2)
 const version=body.widthOfTextAtSize(idText,9.5)<=280?[idText]:[idText.slice(0,split),idText.slice(split)]
 for(const [index,p] of pages.entries()){
  page=p
  rule(margin,width-margin,710)
  type(r.orderOnly?'Purchaser copy':'Participant copy',margin,733,body,9.5,muted)
  version.forEach((line,i)=>type(line,width/2,733+i*11,body,9.5,muted,'center'))
  type('Page '+(index+1)+' of '+pages.length,width-margin,733,body,9.5,muted,'right')
 }
 return Buffer.from(await doc.save({useObjectStreams:false})).toString('base64')
}
