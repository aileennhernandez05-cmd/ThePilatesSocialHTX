// Read locally. Do not navigate to a decoded URL or upload a guest's image.
export function decode(image){
 const size=Math.max(image.naturalWidth,image.naturalHeight)
 if(!size||!window.jsQR)throw Error('Could not read the image. Use the camera instead.')
 const canvas=document.createElement('canvas')
 for(const limit of [1600,820]){
  const scale=Math.min(1,limit/size)
  const w=canvas.width=Math.max(1,Math.round(image.naturalWidth*scale))
  const h=canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  ctx.drawImage(image,0,0,w,h)
  const code=window.jsQR(ctx.getImageData(0,0,w,h).data,w,h)
  if(code)return code.data
 }
 throw Error('No QR found. Crop the photo to one code and try again.')
}
export async function photoCode(input){
 const file=input.files[0]
 input.value=''
 if(!file||!/^image\/(png|jpeg|webp|heic|heif|avif)$/i.test(file.type))throw Error('Choose a photo or screenshot.')
 const url=URL.createObjectURL(file),img=new Image()
 try{
  img.src=url
  await img.decode().catch(()=>{throw Error('Unable to open image. Try a screenshot.')})
  return decode(img)
 }finally{URL.revokeObjectURL(url)}
}
