// One policy for inspection and repair, regardless of camera or gallery.
export async function prepareFieldPhotos(files,existing,prefix,active=()=>true){
  if(files.length+existing.length>4) throw Error('最多上传4张照片，请减少选择数量')
  let total=existing.reduce((sum,p)=>sum+p.file.size,0)
  const ready=[]
  for(const file of files){
    if(!active())return []
    if(!['image/jpeg','image/png','image/webp'].includes(file.type))throw Error('请选择 JPG、PNG 或 WebP 照片')
    let image
    try{
      image=await createImageBitmap(file)
      if(!image.width||!image.height)throw Error()
    }catch{image?.close();throw Error('照片无法读取，请换一张照片或重新拍摄')}
    try{
      if(image.width*image.height>30000000)throw Error('照片像素过大，请使用3000万像素以内的照片')
      const scale=Math.min(1,1920/Math.max(image.width,image.height))
      const canvas=document.createElement('canvas')
      canvas.width=Math.max(1,Math.round(image.width*scale))
      canvas.height=Math.max(1,Math.round(image.height*scale))
      const ctx=canvas.getContext('2d')
      if(!ctx)throw Error('无法处理照片，请关闭其他页面后重试')
      ctx.fillStyle='#fff'
      ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(image,0,0,canvas.width,canvas.height)
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.88))
      if(!blob||!blob.size)throw Error('照片压缩失败，请重新选择')
      if(blob.size>5*1024*1024)throw Error('压缩后单张照片超过5MB，请换一张照片')
      total+=blob.size
      if(total>12*1024*1024)throw Error('压缩后照片总大小超过12MB，请减少照片数量')
      ready.push(new File([blob],prefix+'-'+(existing.length+ready.length+1)+'.jpg',{type:'image/jpeg'}))
    }finally{image.close()}
  }
  return ready
}
