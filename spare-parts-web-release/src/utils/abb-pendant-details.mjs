import {BufferGeometry,CatmullRomCurve3,CylinderGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,TubeGeometry,Vector3} from 'three'
import {pendantKeys,pendantSurfacePoint} from './abb-pendant-controls.mjs'

// Training 2, slides 11–15. Dimensions of the strain relief and key travel
// are illustrative. All key centres and glyphs come from the CAD panel UVs.
export function finishPendant(root,panel){
  const rubber=new MeshStandardMaterial({color:0x282c30,roughness:.76})
  const lead=new MeshStandardMaterial({color:0xc94328,roughness:.56})
  for(const [x,r,length] of [[-122,10,12],[-132,8,10],[-139,7,6],[-145,6,6],[-151,5,6]]){
    const collar=new Mesh(new CylinderGeometry(r*.001,r*.001,length*.001,32),rubber)
    collar.rotation.z=Math.PI/2
    collar.position.set(x*.001,0,-.013)
    root.add(collar)
  }
  const path=new CatmullRomCurve3([[-.15,0],[-.169,-.002],[-.193,-.014],[-.208,-.05],[-.212,-.118]].map(([x,y])=>new Vector3(x,y,-.013)))
  root.add(new Mesh(new TubeGeometry(path,32,.0045,16,false),lead))
  const positions=[],uv=[],indices=[]
  for(const key of pendantKeys){
    const u=key.x/150,v=1-key.y/419
    const center=pendantSurfacePoint(panel,u,v)
    if(!center)continue
    const first=positions.length/3
    positions.push(center.x,center.y,center.z+.0016)
    uv.push(u,v)
    for(let j=0;j<=32;j++){
      const angle=j*Math.PI/16,dx=Math.cos(angle)*key.r*.87,dy=Math.sin(angle)*key.r*.87
      const a=u+dx/150,b=v+dy/419
      const p=pendantSurfacePoint(panel,a,b) || center.clone().add(new Vector3(dx*.00031,dy*.00035,dx*.00016))
      positions.push(p.x,p.y,p.z+.0011,p.x,p.y,p.z-.0002)
      uv.push(a,b,a,b)
      const k=first+j*2+1
      if(j)indices.push(first,k-2,k,k-2,k+1,k,k-2,k-1,k+1)
    }
  }
  const geometry=new BufferGeometry().setIndex(indices)
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geometry.computeVertexNormals()
  const caps=new Mesh(geometry,panel.material)
  caps.name='pendant-keycaps'
  caps.userData.cadMaterial=6
  root.add(caps)
  return caps
}
