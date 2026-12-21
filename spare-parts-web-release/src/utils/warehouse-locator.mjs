// Resolve the selected stock mesh even when several slots share one instanced draw.
export function stockSurface(models,part,camera,ray) {
  let best
  const matches=items=>items?.some(item=>part._id!=null && String(item._id)===String(part._id))
  models?.traverseVisible(node=>{
    if(!node.isMesh)return
    const instance=node.isInstancedMesh?node.userData.stockPartsByInstance?.findIndex(matches):null
    if(node.isInstancedMesh?!(instance>=0):!matches(node.userData.stockParts||node.parent?.userData.stockParts))return
    const matrix=node.matrixWorld.clone()
    if(node.isInstancedMesh){
      const local=matrix.clone()
      node.getMatrixAt(instance,local)
      matrix.multiply(local)
    }
    if(!node.geometry.boundingBox)node.geometry.computeBoundingBox()
    const box=node.geometry.boundingBox
    const aim=box.getCenter(camera.position.clone()).applyMatrix4(matrix)
    ray.set(camera.position,aim.clone().sub(camera.position).normalize())
    const hit=ray.intersectObject(node,false).find(h=>instance==null||h.instanceId===instance)
    if(!best||hit&&hit.distance<best.distance)best=hit||{point:aim,distance:Infinity}
  })
  return best?.point
}

export function bindStockLocator(label,anchor,part,placement,models,posts,ray,face) {
  const el=label.element
  const button=document.createElement('button')
  button.type='button'
  button.textContent='正对货位'
  button.onclick=face
  el.append(button)
  const faded=new Map()
  const restore=()=>{
    for(const [post,original] of faded)Object.assign(post.material,original,{needsUpdate:true})
    faded.clear()
  }
  anchor.addEventListener('removed',restore)
  let previous,first,last,count
  label.onBeforeRender=(_renderer,_scene,camera)=>{
    const children=models?.children||[]
    if(previous?.equals(camera.matrixWorld)&&first===children[0]&&last===children.at(-1)&&count===children.length)return
    previous=camera.matrixWorld.clone()
    first=children[0]
    last=children.at(-1)
    count=children.length
    restore()
    const surface=stockSurface(models,part,camera,ray)
    if(surface)label.position.copy(anchor.worldToLocal(surface.clone()))
    else label.position.set(placement.x,placement.y,placement.z)
    label.updateMatrixWorld(true)
    const target=label.getWorldPosition(camera.position.clone())
    const dir=target.clone().sub(camera.position)
    const distance=dir.length()
    ray.set(camera.position,dir.normalize())
    for(const hit of ray.intersectObjects(posts.filter(p=>p.userData.locatorPost&&p.parent?.visible),false)){
      const post=hit.object
      if(hit.distance>=distance||faded.has(post))continue
      const {transparent,opacity,depthWrite}=post.material
      faded.set(post,{transparent,opacity,depthWrite})
      Object.assign(post.material,{transparent:true,opacity:.17,depthWrite:false,needsUpdate:true})
    }
    el.classList.toggle('slot-only',!surface)
    el.classList.toggle('below-target',target.project(camera).y>.28)
  }
}
