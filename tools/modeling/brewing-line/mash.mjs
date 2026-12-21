import * as T from 'three'

// Use the end of the existing feed chain and the calibrated robot outlet as anchors.
export function transferMash(parent,robot,intake){
 const outlet=robot.getObjectByName('Feeder'),deck=outlet.userData.chainDeck
 const lip=outlet.localToWorld(new T.Vector3(0,outlet.userData.outletHeight,0))
 const top=robot.position.y+deck.deckY+.09
 const {x,z}=intake.position
 const group=new T.Group()
 parent.add(group)
 const material=new T.MeshStandardMaterial({color:0xb26a31,roughness:.96})
 const grain=new T.IcosahedronGeometry(1)
 const mat=new T.Matrix4()
 function particles(n,radius){
   const mesh=new T.InstancedMesh(grain,material,n)
   mesh.frustumCulled=false
   group.add(mesh)
   return (clock,start,end,duration,point)=>{
     mesh.visible=clock>=start&&clock<end+duration
     if(!mesh.visible)return
     let drawn=0
     for(let j=0;j<n;j++){
       const f=(clock-start)/duration-j/n
       if(f<0)continue
       const age=f%1
       if(clock-age*duration>end)continue
       const r=radius*(.86+.14*Math.sin(j*17))
       const p=point(age,Math.sin(j*37.12),Math.cos(j*71.7))
       mesh.setMatrixAt(drawn++,mat.makeScale(r,r*.89,r).setPosition(...p))
     }
     mesh.count=drawn
     mesh.instanceMatrix.needsUpdate=true
   }
 }
 const falling=particles(290,.052),conveying=particles(225,.039),release=particles(130,.024)
 // Tapered fills keep the changing material level inside the narrowing steel walls.
 function fill(cx,base,cz,w,d,dw,dd,height){
   const geometry=new T.BoxGeometry(1,1,1)
   const mesh=new T.Mesh(geometry,material),p=geometry.attributes.position
   const corners=p.array.slice()
   mesh.position.set(cx,base,cz);mesh.frustumCulled=false
   group.add(mesh)
   return amount=>{
     mesh.visible=amount>.001
     if(!mesh.visible)return
     for(let j=0;j<p.count;j++){
       const h=(corners[j*3+1]+.5)*amount
       p.setXYZ(j,corners[j*3]*(w+h*dw),h*height,corners[j*3+2]*(d+h*dd))
     }
     p.needsUpdate=true
   }
 }
 const supply=fill(x,top+.015,z,.47,.62,1.04,.81,.74)
 const buffer=fill(lip.x,lip.y+.25,lip.z,.27,.14,.92,.67,.74)
 const stock=fill(lip.x,lip.y+.99,lip.z,1.19,.81,0,0,.57)
 function update({tip,feed,hopper,reserve}){
    supply(hopper)
    buffer(Math.min(1,reserve*2));stock(Math.max(0,2*reserve-1))
    // Gravity acts straight down from the inverted mouth. No discharge while rotating.
    falling(tip,.52,.711,.049,(a,b,c)=>[x+.49*b,9.45-1.27*a*a,z+.48*c])
    conveying(feed,.03,.335,.175,(a,b,c)=>{
      const along=Math.min(1,a/.79)
      return [lip.x+.25*b,top+.05+.036*c-.88*Math.max(0,(a-.79)/.21)**2,T.MathUtils.lerp(z+.11*c,lip.z-.095,along)]
    })
    release(feed,.612,.772,.056,(a,b,c)=>[lip.x+.107*b,lip.y-.02-.67*a*a,lip.z+.053*c])
 }
 return {group,update}
}
