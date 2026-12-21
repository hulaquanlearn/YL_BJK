import * as THREE from 'three'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {COMMON_SHELF_LEVELS,VENDOR_SIGN_COLOR,layerLocalY,resolvePartLocation,sideAwareSlotLocalX,sideLocalZ,slotCapacityForLocation} from './warehouse-location.mjs'
import {warehouseModelUrl} from './evidence-models.mjs'
// The preview build imports the shelf constructor and placement equations from Warehouse3D.vue.
export function mountShelf(host,shelf,part,items,onPoint){
 const renderer=new THREE.WebGLRenderer({antialias:true,alpha:true})
 renderer.setPixelRatio(Math.min(2,devicePixelRatio))
 host.appendChild(renderer.domElement)
 const clickableMeshes=[],allLocatedParts={value:items},shelfParts={value:[]}
 function displayPositionNumber(value) { return String(value ?? '').replace(/^0+(?=\d)/, '') || '—' }
function shelfLabel(value) { return value == null || value === '' ? '未编号货架' : `${displayPositionNumber(value)}号货架` }
function sideText(value) { return String(value) === '1' ? '东侧' : String(value) === '2' ? '西侧' : '未标侧面' }
function areaColor(group) {
  const value = String(group || '')
  if (value.includes('蒸')) return '#b4232d'
  if (value.includes('破曲')) return '#d97706'
  if (value.includes('五粮')) return '#0f766e'
  if (value.includes('输送')) return '#6d4ab0'
  return '#64748b'
}
function createShelf(shelf, highlighted, hiddenByFilter) {
  const group = new THREE.Group()
  group.position.set(shelf.position.x, 0, shelf.position.z)
  group.rotation.y = Number(shelf.position.rotationY || 0)
  group.userData.shelf = shelf
  group.visible = !hiddenByFilter
  const width = shelf.size.width
  const depth = shelf.size.depth
  const height = shelf.size.height
  // 未选货架保持蓝色；选中或定位的货架用黄色，与备件红/绿库存状态区分。
  const frameColor = new THREE.Color(highlighted ? 0xf5b51b : 0x1875b8)
  const boardColor = new THREE.Color(highlighted ? 0xffd65a : 0x439ed1)
  const frameMaterial = new THREE.MeshStandardMaterial({ color: frameColor, metalness: 0.34, roughness: 0.42 })
  const boardMaterial = new THREE.MeshStandardMaterial({ color: boardColor, metalness: 0.26, roughness: 0.58 })
  const postSize = 0.1
  for (const x of [-width / 2, width / 2]) {
    for (const z of [-depth / 2, depth / 2]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(postSize, height, postSize), frameMaterial.clone())
      post.position.set(x, height / 2, z)
      post.castShadow = true
      post.userData.shelf = shelf
      post.userData.locatorPost = true
      group.add(post)
      clickableMeshes.push(post)
    }
  }
  const levels = COMMON_SHELF_LEVELS
  for (let layer = 1; layer <= levels; layer += 1) {
    const y = layerLocalY(height, levels, layer) - 0.04
    const board = new THREE.Mesh(new THREE.BoxGeometry(width + 0.1, 0.08, depth + 0.08), boardMaterial.clone())
    board.position.y = y
    board.receiveShadow = true
    board.castShadow = layer === levels
    board.userData.shelf = shelf
    group.add(board)
    clickableMeshes.push(board)
  }
  for (const x of [-width / 2, width / 2]) {
    const brace = createBrace(
      new THREE.Vector3(x, 0.24, -depth / 2),
      new THREE.Vector3(x, height - 0.24, depth / 2),
      frameMaterial.clone(),
      shelf
    )
    group.add(brace)
    clickableMeshes.push(brace)
  }

  const nameplates = createShelfNameplate(shelf, highlighted, width, depth)
  nameplates.position.set(0, height - 0.23, 0)
  for (const plate of nameplates.children) {
    plate.userData.shelf = shelf
    clickableMeshes.push(plate)
  }
  group.add(nameplates)
  return group
}

function createBrace(start, end, material, shelf) {
  const direction = new THREE.Vector3().subVectors(end, start)
  const length = direction.length()
  const brace = new THREE.Mesh(new THREE.BoxGeometry(0.07, length, 0.07), material)
  brace.position.copy(start).add(end).multiplyScalar(0.5)
  brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
  brace.castShadow = true
  brace.userData.shelf = shelf
  return brace
}

function createShelfNameplate(shelf, highlighted, shelfWidth, shelfDepth) {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const context = canvas.getContext('2d')
  const background = shelf.isVendor ? VENDOR_SIGN_COLOR : areaColor(shelf.workshopGroup)
  const foreground = '#ffffff'
  context.clearRect(0, 0, canvas.width, canvas.height)
  context.fillStyle = background
  drawRoundedRect(context, 10, 10, 1004, 246, 42)
  context.fill()
  context.strokeStyle = highlighted ? '#ffd34f' : 'rgba(255,255,255,.72)'
  context.lineWidth = highlighted ? 14 : 8
  drawRoundedRect(context, 18, 18, 996, 238, 36)
  context.stroke()

  const numberText = displayPositionNumber(shelf.shelfNo)
  const title = shelf.customName && shelf.customName !== '未命名'
    ? `${numberText} · ${shelf.customName}`
    : shelf.displayName
  context.fillStyle = foreground
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  setFittedFont(context, title, 870, 82, 48)
  context.fillText(title, 512, 108)
  context.globalAlpha = 0.78
  context.font = '600 40px "Microsoft YaHei", "PingFang SC", sans-serif'
  const subtitle = shelf.isVendor ? `${shelf.workshopGroup}（含厂家备件） · ${shelf.partsCount} 条` : `${shelf.workshopGroup} · ${shelf.partsCount} 条`
  context.fillText(subtitle, 512, 184)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = Math.min(renderer?.capabilities?.getMaxAnisotropy?.() || 1, 8)
  const plateWidth = Math.min(Math.max(shelfWidth * 0.68, 2.15), 3.15)
  const geometry = new THREE.PlaneGeometry(plateWidth, 0.64)
  const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.FrontSide, depthTest: true, depthWrite: true })
  const front = new THREE.Mesh(geometry, material)
  front.position.z = shelfDepth / 2 + 0.075
  const back = new THREE.Mesh(geometry.clone(), material.clone())
  back.position.z = -shelfDepth / 2 - 0.075
  back.rotation.y = Math.PI
  const group = new THREE.Group()
  group.add(front, back)
  return group
}

function drawRoundedRect(context, left, top, right, bottom, radius) {
  context.beginPath()
  context.moveTo(left + radius, top)
  context.lineTo(right - radius, top)
  context.quadraticCurveTo(right, top, right, top + radius)
  context.lineTo(right, bottom - radius)
  context.quadraticCurveTo(right, bottom, right - radius, bottom)
  context.lineTo(left + radius, bottom)
  context.quadraticCurveTo(left, bottom, left, bottom - radius)
  context.lineTo(left, top + radius)
  context.quadraticCurveTo(left, top, left + radius, top)
  context.closePath()
}

function setFittedFont(context, text, maxWidth, initialSize, minimumSize) {
  let size = initialSize
  do {
    context.font = `700 ${size}px "Microsoft YaHei", "PingFang SC", sans-serif`
    if (context.measureText(text).width <= maxWidth) break
    size -= 2
  } while (size > minimumSize)
}

function getPartMarkerPlacement(shelf, part) {
  const location = resolvePartLocation(part)
  const levels = COMMON_SHELF_LEVELS
  const layer = Math.min(Math.max(Number(location.layer || 1), 1), levels)
  // 每一侧、每一层的货位号都是独立序列。不能使用整座货架的最大货位号，
  // 否则货位较少的层只会挤在半截货架上。接口容量和当前已加载备件互为兜底。
  const slots = slotCapacityForLocation(shelf, part, [...allLocatedParts.value, ...shelfParts.value])
  const slot = Math.min(Math.max(Number(location.location || 1), 1), slots)
  const usableWidth = Math.max(shelf.size.width - 0.82, 0.32)
  const x = sideAwareSlotLocalX(usableWidth, slots, slot, location.position)
  const layerHeight = (shelf.size.height - 0.25) / levels
  const markerHeight = Math.min(Math.max(layerHeight * 0.28, 0.12), 0.3)
  const shelfSurfaceY = layerLocalY(shelf.size.height, levels, layer, part.workshopCode)
  const y = shelfSurfaceY + markerHeight / 2
  const z = sideLocalZ(shelf.size.depth, location.position)
  const sideDirection = String(location.position) === '2' ? -1 : 1
  return { location, levels, layer, slots, slot, x, y, z, sideDirection, layerHeight, markerHeight, shelfSurfaceY, usableWidth }
}


 const scene=new THREE.Scene(),camera=new THREE.OrthographicCamera(-1,1,1,-1,.05,80)
 const orbit=new OrbitControls(camera,renderer.domElement)
 const group=createShelf(shelf,false,false)
 group.position.set(0,0,0);group.rotation.y=0
 scene.add(group)
 const {height,width,depth}=shelf.size
 const loc=getPartMarkerPlacement(shelf,part),side=loc.sideDirection
 const selected=new THREE.Group()
 selected.position.set(loc.x,loc.shelfSurfaceY,loc.z)
 group.add(selected)
 const size=Math.min(.47,loc.usableWidth/loc.slots*.85,loc.layerHeight*.65)
 const plate=new THREE.Mesh(new THREE.BoxGeometry(size*1.3,.052,depth*.52),new THREE.MeshStandardMaterial({color:0xc41d38,emissive:0x83091c}))
 plate.position.y=.033;selected.add(plate)
 const ring=new THREE.Mesh(new THREE.RingGeometry(.115,.154,48),new THREE.MeshBasicMaterial({color:0xd41836,side:THREE.DoubleSide}))
 ring.rotation.x=-Math.PI/2;ring.position.y=.067;selected.add(ring)
 const light=new THREE.DirectionalLight(0xffffff,2.3)
 light.position.set(-4,8,side*5);scene.add(light,new THREE.HemisphereLight(0xf8fcff,0xdfebff,2.15))
 const grid=new THREE.GridHelper(35,50,0xacc1ce,0xcedce7)
 grid.material.transparent=true;grid.material.opacity=.52;scene.add(grid)
 const blob=document.createElement('canvas');blob.width=256;blob.height=64
 const paint=blob.getContext('2d'),fade=paint.createRadialGradient(0,0,0,0,0,1)
 fade.addColorStop(0,'#28466973');fade.addColorStop(1,'#28466900')
 paint.setTransform(128,0,0,32,128,32);paint.fillStyle=fade;paint.fillRect(-1,-1,2,2)
 const shadow=new THREE.Mesh(new THREE.PlaneGeometry(width*1.55,depth*3),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(blob),transparent:true,depthWrite:false}))
 shadow.rotation.x=-Math.PI/2;shadow.position.y=.015;scene.add(shadow)
 let disposed=false
 const anchor=new THREE.Vector3(loc.x,loc.shelfSurfaceY+.14,loc.z+side*depth*.28)
 function render(){
  if(disposed)return
  renderer.render(scene,camera)
  const v=anchor.clone().project(camera)
  onPoint({x:(v.x+1)*host.clientWidth/2,y:(1-v.y)*host.clientHeight/2,w:host.clientWidth,h:host.clientHeight})
 }
 function resize(){
  const w=host.clientWidth,h=host.clientHeight
  if(!w||!h)return
  const H=Math.max(height*1.36,(width+2.8)*h/w)
  Object.assign(camera,{left:-H*w/h/2,right:H*w/h/2,top:H/2,bottom:-H/2})
  camera.updateProjectionMatrix();renderer.setSize(w,h);render()
 }
 function reset(){
  camera.zoom=1;camera.updateProjectionMatrix()
  orbit.target.set(0,height*.5,0)
  camera.position.set(side*4,height*.5+2.4,side*9)
  orbit.update();render()
 }
 orbit.enablePan=false;orbit.minZoom=.8;orbit.maxZoom=2.5
 orbit.minPolarAngle=.75;orbit.maxPolarAngle=1.62
 orbit.minAzimuthAngle=(side>0?0:Math.PI)-1.1;orbit.maxAzimuthAngle=(side>0?0:-Math.PI)+1.1
 orbit.addEventListener('change',render)
 reset();resize()
 const observer=new ResizeObserver(resize);observer.observe(host)
 function release(root){
  root.traverse(m=>{
   m.geometry?.dispose()
   for(const mat of [m.material].flat())if(mat){
    for(const value of Object.values(mat))if(value?.isTexture)value.dispose()
    mat.dispose()
   }
  })
 }
 // Show only models reported by the selected shelf. Other items are visual context.
 const loader=new GLTFLoader(),cache=new Map(),seen=new Set()
 const candidates=[part,...items].filter(row=>String(resolvePartLocation(row).position)===String(loc.location.position))
 for(const row of candidates){
  const p=getPartMarkerPlacement(shelf,row),key=p.layer+'-'+p.slot
  if(seen.has(key)||seen.size>=20)continue
  seen.add(key)
  const url=warehouseModelUrl(row)
  if(!url)continue
  if(!cache.has(url))cache.set(url,loader.loadAsync(url))
  cache.get(url).then(({scene:model})=>{
   if(disposed){release(model);return}
   const obj=model.clone(true)
   obj.rotation.y=Number(row.categoryFrontRotationY||0)+(side<0?Math.PI:0)
   const bounds=new THREE.Box3().setFromObject(obj),extent=bounds.getSize(new THREE.Vector3())
   if(!extent.length())return
   const scale=Math.min(.55/extent.x,(p.layerHeight*.60)/extent.y,(depth*.5)/extent.z,p.usableWidth/p.slots*.82/extent.x)
   obj.scale.multiplyScalar(scale)
   const center=bounds.getCenter(new THREE.Vector3()).multiplyScalar(scale)
   obj.position.set(p.x-center.x,p.shelfSurfaceY+(row===part ? .073 : .015)-bounds.min.y*scale,p.z-center.z)
   group.add(obj);render()
  }).catch(()=>{})
 }
 return {reset,dispose(){disposed=true;observer.disconnect();orbit.dispose();release(scene);cache.clear();renderer.dispose();renderer.domElement.remove()}}
}
