import {Color,BufferGeometry,BufferAttribute,DynamicDrawUsage,Group,LineSegments,LineBasicMaterial,Mesh,SphereGeometry,MeshBasicMaterial} from 'three'
import {TRACE_LIMIT} from './abb-trace-limit.mjs'

// Convert RAPID millimetres to the same Y-up metres as the CAD assembly.
export function createProgramPath(){
 const root=new Group()
 root.name='program-tcp-path'
 const geometry=new BufferGeometry()
 const positions=new BufferAttribute(new Float32Array(TRACE_LIMIT*6),3).setUsage(DynamicDrawUsage)
 geometry.setAttribute('position',positions)
 const colors=new BufferAttribute(new Float32Array(TRACE_LIMIT*6),3).setUsage(DynamicDrawUsage)
 geometry.setAttribute('color',colors)
 const palette=new Map()
 const path=new LineSegments(geometry,new LineBasicMaterial({vertexColors:true,toneMapped:false}))
 path.frustumCulled=false
 const marker=new Mesh(new SphereGeometry(.026,16,12),new MeshBasicMaterial({color:0xff7b22,depthTest:false,toneMapped:false}))
 marker.renderOrder=10
 root.add(path,marker)
 function update(points){
  let count=0
  for(let i=1;i<points.length;i++){
   if(points[i].start)continue
   const a=points[i-1],b=points[i]
   const key=b.color||'#008994'
   if(!palette.has(key))palette.set(key,new Color(key))
   const {r,g,b:blue}=palette.get(key)
   colors.setXYZ(count,r,g,blue);colors.setXYZ(count+1,r,g,blue)
   positions.setXYZ(count++,a.x/1000,a.z/1000,-a.y/1000)
   positions.setXYZ(count++,b.x/1000,b.z/1000,-b.y/1000)
  }
  geometry.setDrawRange(0,count)
  colors.needsUpdate=true
  positions.needsUpdate=true
  const last=points.at(-1)
  marker.visible=!!last
  if(last)marker.position.set(last.x/1000,last.z/1000,-last.y/1000)
 }
 return {root,update}
}
