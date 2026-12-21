import * as THREE from 'three'

// Envelope, cover outline, wheel arch, platform, panel and lift follow the
// knowledge #21 assembly drawing (1310x700x460 mm), the body-without-covers,
// lift, drive and operator-panel figures plus the site photos. Internal
// placement and fastener detail remain illustrative, not a production CAD BOM.
export function buildAgvModel({variant='old'}={}){
 if(!['old','new'].includes(variant))throw new Error('Unknown AGV variant')
 const root=new THREE.Group();root.name='latent-agv';
 root.userData={
  family:'latent',variant,sourceKnowledgeId:21,geometryKnowledgeId:21,electricalKnowledgeId:variant==='new'?26:20,
  bodyEnvelopeMm:[1310,700,460],overallEnvelopeMm:[1370,720,459],
  envelopeNote:'Drawing T12DY.0 specifies 1310x700x460 mm. The shared illustrative assembly including end controls and bumpers measures 1370x720x459 mm. The discrepancy is not a measured allowance. No towing loops are modelled.',
  groundClearanceMm:15,liftStrokeMm:90,
  referenceFigures:['assembly-render','dimension','body-without-covers','lift-system','drive-system','operator-panel','site-photos-20261103'],
  purpose:'structural-illustration',internalPlacement:'illustrative',internalLayoutVersion:3,geometryRevision:'latent-mechanical-20261212',
  mechanicalReference:{drawing:'T12DY.0',trainingSlides:[5,7,8,9,10],model:'9618-02-BF',ratedLoadKg:1200,vehicleMassKg:350,scope:'manual reference, not individual vehicle identification'},
  geometryVariantScope:'shared-exterior-variant-electrics',
  geometryEvidenceNote:'用户确认新老潜伏车共用外壳。两车外观按说明书#21与老车实拍还原，内部电气分别按各自资料示意。'
 };
 const parts=[];
 const boxes=new Map(),cylinders=new Map();
 const materials={
  orange:new THREE.MeshStandardMaterial({color:0xc23a2a,metalness:.28,roughness:.58,side:THREE.DoubleSide}),
  orangeDark:new THREE.MeshStandardMaterial({color:0xa32a1e,metalness:.3,roughness:.5,side:THREE.DoubleSide}),
  dark:new THREE.MeshStandardMaterial({color:0x22282d,metalness:.5,roughness:.45}),
  plate:new THREE.MeshStandardMaterial({color:0x33383c,metalness:.45,roughness:.52}),
  black:new THREE.MeshStandardMaterial({color:0x0f1317,metalness:.15,roughness:.72}),
  steel:new THREE.MeshStandardMaterial({color:0x9aa4ab,metalness:.82,roughness:.3}),
  alloy:new THREE.MeshStandardMaterial({color:0xb6bec4,metalness:.75,roughness:.32}),
  rubber:new THREE.MeshStandardMaterial({color:0x1c1e20,metalness:.04,roughness:.92}),
  gold:new THREE.MeshStandardMaterial({color:0x9d7b28,metalness:.72,roughness:.38}),
  blue:new THREE.MeshStandardMaterial({color:0x1a6f9e,metalness:.4,roughness:.4}),
  green:new THREE.MeshStandardMaterial({color:0x2a7a63,metalness:.3,roughness:.55}),
  red:new THREE.MeshStandardMaterial({color:0xc03028,metalness:.25,roughness:.5}),
  clear:new THREE.MeshStandardMaterial({color:0xc4d2d6,metalness:.1,roughness:.3,transparent:true,opacity:.6}),
  screenGreen:new THREE.MeshStandardMaterial({color:0x91b639,emissive:0x2f4d0d,roughness:.3,metalness:.05}),
  white:new THREE.MeshStandardMaterial({color:0xe8e4dc,metalness:.05,roughness:.7}),
  tyre:new THREE.MeshStandardMaterial({color:0x7d6847,metalness:.04,roughness:.9}),
  deckPlate:new THREE.MeshStandardMaterial({color:0x898a87,metalness:.52,roughness:.78}),
  rim:new THREE.MeshStandardMaterial({color:0x555b5f,metalness:.52,roughness:.52}),
  indicator:new THREE.MeshStandardMaterial({color:0xa8ffe6,emissive:0x21d894,emissiveIntensity:.78,roughness:.32}),
  orangeShadow:new THREE.MeshStandardMaterial({color:0x6e1f16,metalness:.2,roughness:.66,side:THREE.DoubleSide}),
  navWindow:new THREE.MeshStandardMaterial({color:0xd8352a,emissive:0x7a150d,transparent:true,opacity:.55,roughness:.25,metalness:.1})
 };
 function assembly(id,label,offset,source,description){const group=new THREE.Group();group.name=id;group.userData={partId:id,label,explodeOffset:offset,presentationOffset:[...offset],sourceKnowledgeId:21,sourceFigure:source,description};root.add(group);parts.push(group);return group}
 function mesh(parent,geometry,material,x=0,y=0,z=0){const m=new THREE.Mesh(geometry,typeof material==='string'?materials[material]:material);m.position.set(x,y,z);m.castShadow=true;m.receiveShadow=true;parent.add(m);return m}
 function box(p,size,at,mat='steel',name=''){
  // Each side cover is trimmed in world space after assembly and owns its mesh buffers.
  const mutableCover=p.name==='left-cover'||p.name==='right-cover';
  const key=size.join(',');if(!mutableCover&&!boxes.has(key))boxes.set(key,new THREE.BoxGeometry(...size));
  const m=mesh(p,mutableCover?new THREE.BoxGeometry(...size):boxes.get(key),mat,...at);m.name=name;return m
 }
 function cylinder(p,radius,length,at,mat='steel',axis='y'){
  const key=`${radius},${length}`;if(!cylinders.has(key))cylinders.set(key,new THREE.CylinderGeometry(radius,radius,length,32));
  const m=mesh(p,cylinders.get(key),mat,...at);if(axis==='z')m.rotation.x=Math.PI/2;if(axis==='x')m.rotation.z=Math.PI/2;return m
 }
 function beam(p,a,b,width=.018,mat='dark'){const va=new THREE.Vector3(...a),vb=new THREE.Vector3(...b),middle=va.clone().add(vb).multiplyScalar(.5),m=box(p,[width,va.distanceTo(vb),width],middle.toArray(),mat);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),vb.sub(va).normalize());return m}
 function roundedShape(w,h,r){const s=new THREE.Shape(),x=-w/2,y=-h/2;s.moveTo(x+r,y);s.lineTo(x+w-r,y);s.quadraticCurveTo(x+w,y,x+w,y+r);s.lineTo(x+w,y+h-r);s.quadraticCurveTo(x+w,y+h,x+w-r,y+h);s.lineTo(x+r,y+h);s.quadraticCurveTo(x,y+h,x,y+h-r);s.lineTo(x,y+r);s.quadraticCurveTo(x,y,x+r,y);return s}
 // Flat part: w runs along x, h along z, thickness along +y from the given base.
 function flat(p,w,h,t,base,mat='dark',radius=.03,bevel=0,holes=[]){const shape=roundedShape(w,h,radius);shape.holes.push(...holes);const geo=new THREE.ExtrudeGeometry(shape,{depth:t,bevelEnabled:bevel>0,bevelSize:bevel,bevelThickness:bevel,bevelSegments:1,curveSegments:8});geo.rotateX(-Math.PI/2);geo.translate(0,base,0);return mesh(p,geo,mat,0,0,0)}
 // Turned collars have an actual bore. Positive depth is measured along Z.
 const collars=new Map();
 function collar(p,inner,outer,depth,x,y,z,mat,name){
  const key=[inner,outer,depth].join(',');
  if(!collars.has(key)){
   const shape=new THREE.Shape(),hole=new THREE.Path();
   shape.absarc(0,0,outer,0,Math.PI*2,false);hole.absarc(0,0,inner,0,Math.PI*2,true);shape.holes.push(hole);
   const geometry=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:16});
   collars.set(key,geometry.translate(0,0,-depth/2));
  }
  mesh(p,collars.get(key),mat,x,y,z).name=name;
 }
 function bundle(group,points,color,radius=.002){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),m=new THREE.Mesh(new THREE.TubeGeometry(curve,32,radius,6,false),new THREE.MeshStandardMaterial({color,roughness:.75}));m.castShadow=true;group.add(m);return m}
 // Flat panel facing +x, described in (z,y) so the short 700 mm face can carry
 // the operator-panel recess without a separate model file.
 function facePlate(p,points,x,mat,depth=.004){const s=new THREE.Shape();s.moveTo(points[0][0],points[0][1]);for(let i=1;i<points.length;i++)s.lineTo(points[i][0],points[i][1]);s.closePath();const geo=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:false});geo.rotateY(Math.PI/2);const m=new THREE.Mesh(geo,materials[mat]);m.position.x=x;m.castShadow=true;p.add(m);return m}
 function roundedFace(p,w,h,r,x,depth,mat,cy=0,openings=[]){const shape=roundedShape(w,h,r);for(const [z,y,ow,oh] of openings){const cx=-z,dy=y-cy,hole=new THREE.Path();hole.moveTo(cx-ow/2,dy-oh/2);hole.lineTo(cx-ow/2,dy+oh/2);hole.lineTo(cx+ow/2,dy+oh/2);hole.lineTo(cx+ow/2,dy-oh/2);hole.closePath();shape.holes.push(hole)}const geo=new THREE.ExtrudeGeometry(shape,{depth,bevelEnabled:false,curveSegments:8});geo.rotateY(Math.PI/2);const m=new THREE.Mesh(geo,materials[mat]);m.position.set(x,cy,0);m.castShadow=m.receiveShadow=true;p.add(m);return m}

 // ---- chassis: rails, floor pan and rubber bumpers ----
 const chassis=assembly('chassis','车身底架',[0,0,0],'body-without-covers','按总装图和拆罩图还原车架、下护板及前后橡胶保险杠；梁位与紧固件为示意。');
 // Leave wheel wells open: neither a full floor nor continuous side rails
 // may run through the two tyres.
 for(const z of [-.29,.29])for(const x of [-.39,.40])box(chassis,[.41,.055,.032],[x,.062,z],'dark');
 for(const z of [-.13,.13])box(chassis,[1.19,.055,.026],[0,.062,z],'dark');
 // End crossmembers are interrupted around each support-wheel swept volume.
 for(const x of [-.52,-.24,.22,.48]){
  if(x===-.52||x===.48){
   box(chassis,[.036,.046,.438],[x,.059,0],'dark','caster-crossmember-center');
  }else box(chassis,[.036,.052,.58],[x,.062,0],'dark','chassis-crossmember');
 }
 for(const x of [-.4025,.4025])box(chassis,[.405,.012,.58],[x,.088,0],'dark','floor-end');
 box(chassis,[.40,.012,.26],[0,.088,0],'dark','floor-center');
 // Extend the belly pan to the sills, with two open wheel bays. The inner
 // cheeks carry a close-fitting bore around each 28 mm output shaft.
 for(const side of [-1,1]){
  for(const [x0,x1,z0,z1] of [
   [-.605,-.20,.290,.338],[.20,.605,.290,.338],
   [-.20,-.132,.130,.338],[.152,.20,.130,.338],[-.132,.152,.130,.230]
  ])box(chassis,[x1-x0,.012,z1-z0],[(x0+x1)/2,.088,side*(z0+z1)/2],'dark','floor-wing');
  const cheek=new THREE.Shape();
  cheek.moveTo(-.132,.082);cheek.lineTo(.152,.082);cheek.lineTo(.152,.135);
  cheek.absarc(.01,.135,.142,0,Math.PI,false);cheek.closePath();
  const bore=new THREE.Path();bore.absarc(.01,.135,.014,0,2*Math.PI,true);cheek.holes.push(bore);
  mesh(chassis,new THREE.ExtrudeGeometry(cheek,{depth:.003,bevelEnabled:false,curveSegments:24}),'dark',0,0,side*.2315-.0015).name='wheel-well-cheek';
  for(const x of [-.1305,.1505])box(chassis,[.003,.053,.016],[x,.1085,side*.339],'rubber','wheel-well-lip');
  for(const [a,b] of [[-.605,-.132],[.152,.605]]){
   box(chassis,[b-a,.033,.009],[(a+b)/2,.0985,side*.3355],'dark','floor-sill');
   box(chassis,[b-a,.004,.009],[(a+b)/2,.113,side*.3445],'orangeDark','sill-return');
  }
  box(chassis,[.048,.010,.678],[side*.629,.087,0],'dark','floor-end-fold');
 }
 // The front U-shaped hood is open below the light strip. A recessed
 // crossmember behind the opening separates it from the capacitor tray.
 box(chassis,[.003,.074,.468],[.612,.131,0],'orangeShadow','front-bay-bulkhead');
 box(chassis,[.003,.066,.346],[.611,.200,0],'orangeShadow','front-bay-upper-return');
 box(chassis,[1.16,.03,.05],[0,.06,0],'black','chassis-keel');
 for(const side of [1,-1]){
  box(chassis,[.035,.045,.70],[side*(.625),.104,0],'orangeDark');
  box(chassis,[.014,.012,.70],[side*.676,.079,0],'black');
  for(const x of [-.58,-.36,.36,.58])box(chassis,[.05,.02,.06],[x,.024,side*.235],'black');
 }
 // lower skirt: two orange tiers split by the horizontal gap in the side view
 for(const side of [1,-1]){
  const skirtRuns=[[-.50,.31],[.49,.33]];
  skirtRuns.push([-.3225,.055,'rear-step-skirt-fill']);
  for(const [x,width,name] of skirtRuns){
   {
    box(chassis,[width,.059,.014],[x,.0765,side*.344],'orangeDark',name);
    box(chassis,[width,.029,.014],[x,.0325,side*.344],'rubber','side-bottom-edge');
   }
  }
  for(const [x0,x1] of [[-.295,-.132],[.152,.325]])box(chassis,[x1-x0,.029,.012],[(x0+x1)/2,.0325,side*.343],'rubber','arch-bottom-edge');
 }

 // ---- top platform: thin plate, long-edge folds, central opening and bent tab ----
 const platform=assembly('platform','顶升框架与载货平台',[0,.80,0],'lift-system','平台按总图 T12DY.0 和实拍展示长边折边、中央矩形开口、折弯片、包边及风琴护套。紧固点按俯视图分布示意，孔位未实测。');
 const deckHole=new THREE.Path();
 {deckHole.moveTo(-.083,-.040);deckHole.lineTo(.053,-.040);deckHole.lineTo(.053,.040);deckHole.lineTo(-.083,.040);deckHole.closePath()}
 // T12DY.0, top view. The operator end is on the left in the drawing (+X).
 flat(platform,1.31,.70,.006,.434,'deckPlate',.048,0,[deckHole]).name='platform-deck';
 flat(platform,1.31,.70,.011,.423,'rubber',.048,0,[roundedShape(1.28,.684,.034)]).name='deck-edge-trim';
 for(const side of [-1,1]){
  box(platform,[1.22,.026,.034],[0,.421,side*.295],'plate','deck-frame-rail');
  for(const x of [-.59,.59])cylinder(platform,.006,.001,[x,.4405,side*.299],'plate').name='deck-corner-fastener';
 }
 for(const z of [-.285,0,.285])for(const x of [-.504,-.205,.205,.504,...(z===0?[.328]:[])]){
  cylinder(platform,.008,.0008,[x,.4404,z],'plate').name='deck-fastener-seat';
  cylinder(platform,.0055,.0007,[x,.44115,z],'alloy').name='deck-fastener-head';
 }
 for(const x of [-.59,-.205,.205,.328,.59])box(platform,[.038,.026,.556],[x,.421,0],'plate','deck-frame-tie');
 for(const z of [-.105,.105])for(const x of [-.205,.205,.328])box(platform,[.038,.018,.045],[x,.399,z],'rim','deck-rail-pad');
 {
  // User's close-up: threaded proximity switch inside the CENTRAL opening,
  // below the bent flap, with the sensing face pointing along the deck.
  // Cylinder size and mounting bracket are illustrative, not measured CAD.
  cylinder(platform,.0075,.050,[-.012,.427,0],'steel','x').name='load-proximity-body';
  cylinder(platform,.0075,.003,[-.0385,.427,0],'black','x').name='load-proximity-face';
  const bracket=roundedShape(.032,.030,.002),hole=new THREE.Path();
  hole.absarc(0,.004,.008,0,Math.PI*2,true);bracket.holes.push(hole);
  const bracketGeo=new THREE.ExtrudeGeometry(bracket,{depth:.002,bevelEnabled:false,curveSegments:12});bracketGeo.rotateY(Math.PI/2);
  mesh(platform,bracketGeo,'steel',.002,.423,0).name='load-proximity-bracket';
  for(const x of [-.001,.007]){
   const nut=new THREE.Shape();for(let i=0;i<6;i++){const a=i*Math.PI/3;if(i===0)nut.moveTo(.011*Math.cos(a),.011*Math.sin(a));else nut.lineTo(.011*Math.cos(a),.011*Math.sin(a))}nut.closePath();
   const bore=new THREE.Path();bore.absarc(0,0,.0076,0,Math.PI*2,true);nut.holes.push(bore);
   const geo=new THREE.ExtrudeGeometry(nut,{depth:.003,bevelEnabled:false,curveSegments:12});geo.rotateY(Math.PI/2);
   mesh(platform,geo,'alloy',x,.427,0).name='load-proximity-locknut';
  }
  bundle(platform,[[.014,.427,0],[.035,.427,0],[.048,.414,.012],[.075,.400,.022]],0x24282b,.002).name='load-proximity-cable';
  // Folded pocket under the load switch. Retain the aperture and the
  // cable bend, but close the line of sight down into the lift mechanism.
  box(platform,[.172,.002,.088],[0,.395,0],'dark','load-switch-pocket');
  for(const side of [-1,1]){
   box(platform,[.002,.038,.088],[side*.085,.415,0],'plate','load-switch-pocket-end');
   box(platform,[.168,.038,.002],[0,.415,side*.043],'plate','load-switch-pocket-side');
  }
  platform.userData.description+=' 接近开关按用户实物照片移至中央开口内、折弯片下方，圆柱体、锁紧螺母与线缆为安装关系示意。';
 }
 {
  // Long-edge upturned folds along the two 1310 mm sides of the thin deck.
  for(const side of [1,-1])box(platform,[1.22,.019,.004],[0,.4495,side*.348],'deckPlate','deck-fold-long');
  for(const x of [-.088,.058])box(platform,[.010,.003,.096],[x,.4415,0],'rim','deck-opening-lip');
  for(const z of [-.044,.044])box(platform,[.136,.003,.008],[-.015,.4415,z],'rim','deck-opening-lip');
  // The two bends meet along the same edge above the horizontal proximity switch.
  for(const profile of [
   [[.040,.443],[.040,.446],[-.008,.458],[-.008,.455]],
   [[-.008,.455],[-.008,.458],[-.035,.458],[-.035,.455]]
  ])facePlate(platform,profile,-.080,'deckPlate',.130).name='deck-bent-flap';
  // A continuous pleated skin: ridge/valley perimeter changes at every half-fold.
  // Overlapping boxes at identical x/z would make a flat wall, not bellows.
  const rings=[],vertices=[];
  for(let i=0;i<=12;i++){
   const ridge=i%2===1,hx=ridge?.638:.628,hz=ridge?.340:.330,r=.018,ring=[];
   for(const [cx,cz,start] of [[hx-r,hz-r,0],[-hx+r,hz-r,Math.PI/2],[-hx+r,-hz+r,Math.PI],[hx-r,-hz+r,Math.PI*1.5]])for(let j=0;j<=4;j++){
    const angle=start+j*Math.PI/8;ring.push([cx+Math.cos(angle)*r,.384+i*.004,cz+Math.sin(angle)*r]);
   }
   rings.push(ring);
  }
  for(let i=0;i<12;i++)for(let j=0;j<rings[i].length;j++){
   const k=(j+1)%rings[i].length,a=rings[i][j],b=rings[i][k],c=rings[i+1][k],d=rings[i+1][j];vertices.push(...a,...c,...b,...a,...d,...c);
  }
  const bellowsGeo=new THREE.BufferGeometry();bellowsGeo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));bellowsGeo.computeVertexNormals();
  const bellowsMat=materials.rubber.clone();bellowsMat.side=THREE.DoubleSide;
  mesh(platform,bellowsGeo,bellowsMat).name='deck-bellows';
  flat(platform,1.26,.664,.002,.432,'rubber',.020,0,[roundedShape(1.212,.615,.015)]).name='bellows-top-gasket';
  flat(platform,1.27,.667,.003,.382,'rubber',.020,0,[roundedShape(1.206,.607,.015)]).name='bellows-foot-gasket';
  // Sewn longitudinal joins and clamp strips remain part of the flexible
  // cover assembly. They follow the pleats instead of a straight floating rod.
  for(const side of [-1,1]){
   const seam=[];for(let i=0;i<=12;i++)seam.push([-.06,.384+i*.004,side*(i%2?.3405:.3305)]);
   bundle(platform,seam,0x383a3d,.0012).name='bellows-sewn-seam';
   for(const y of [.384,.432])box(platform,[1.20,.003,.012],[0,y,side*.330],'black','bellows-clamp-strip');
  }
  for(const x of [-.625,.625])for(const y of [.384,.432])box(platform,[.012,.003,.62],[x,y,0],'black','bellows-end-clamp');
 }

 // ---- side covers: one extruded profile with the wheel arch ----
 const left=assembly('left-cover','左侧护罩',[0,.48,.46],'body-without-covers','左侧护罩按side-b原图：红色侧壳、轮拱、圆角横格散热孔与黑色腰线贴花；两侧散热细节按各自原图，不做机械镜像；拆装顺序非实车顺序。');
 const right=assembly('right-cover','右侧护罩',[0,.48,-.46],'body-without-covers','右侧护罩按side-a原图：红色侧壳、轮拱、竖向银色百叶散热孔与黑色腰线贴花；两侧散热细节按各自原图，不做机械镜像；拆装顺序非实车顺序。');
 for(const [group,side] of [[left,1],[right,-1]]){
  {
   // Separate folded skins, not one 20 mm thick beveled extrusion. The 4 mm
   // centre joint and cooling aperture are actual missing material.
   const panels=[
    [[-.655,.270],[-.655,.355],[-.625,.365],[-.062,.365],[-.062,.282],[-.085,.282],[-.20,.115],[-.30,.270]],
    [[-.058,.282],[.105,.282],[.22,.115],[.627,.115],[.627,.355],[.625,.365],[-.058,.365]]
   ];
   const ventX=side===1?-.38:.34;
   for(let j=0;j<panels.length;j++){
    const s=new THREE.Shape(panels[j].map(v=>new THREE.Vector2(...v)));
    if((side===1&&j===0)||(side===-1&&j===1)){
     const hole=roundedShape(.098,.072,side===1?.018:.003);
     s.holes.push(new THREE.Path(hole.getPoints(12).map(v=>v.add(new THREE.Vector2(ventX,.315)))));
    }
    mesh(group,new THREE.ExtrudeGeometry(s,{depth:.002,bevelEnabled:false,curveSegments:12}),'orange',0,0,side*.348-.001).name='side-cover-skin';
   }
   for(const [a,b] of [[-.625,-.062],[-.058,.625]]){
    const shoulder=facePlate(group,[[-side*.349,.365],[-side*.328,.385],[-side*.326,.383],[-side*.347,.363]],a,'orange',b-a);shoulder.name='side-shoulder-fold';
    const upper=box(group,[b-a,.002,.022],[(a+b)/2,.384,side*.317],'orangeDark','side-upper-return');
    const channel=box(group,[b-a,.018,.002],[(a+b)/2,.372,side*.307],'orangeDark','side-inner-channel');
    if(b>0)for(const edge of [shoulder,upper,channel]){
     const positions=edge.geometry.attributes.position;
     const roll=(d,r)=>d<=0?0:r-Math.sqrt(Math.max(0,r*r-Math.min(d,r)**2));
     for(let i=0;i<positions.count;i++){const x=positions.getX(i)+edge.position.x;if(x<b-1e-5)continue;const y=positions.getY(i)+edge.position.y,z=positions.getZ(i)+edge.position.z;positions.setX(i,.664-roll(y-.365,.037)-roll(Math.abs(z)-.307,.038)-edge.position.x)}
     positions.needsUpdate=true;edge.geometry.computeVertexNormals();
    }
   }
   // Return flanges, attachment studs and the small inner accessory visible in
   // photo06 remain on their own removable cover, not on the chassis.
   for(const x of [-.642,.616])box(group,[.002,.23,.033],[x,.237,side*.331],'orangeDark','side-end-return');
   for(const x of [-.56,.42])for(const y of [.18,.35])cylinder(group,.003,.020,[x,y,side*.332],'steel','z').name='cover-stud';
   if(side===1){
    // Photo06 documents one accessory-equipped cover, not a mirrored pair.
    box(group,[.34,.023,.016],[.28,.350,side*.319],'clear','cover-inner-accessory');
    for(const x of [.14,.42])box(group,[.010,.030,.018],[x,.35,side*.319],'red','cover-accessory-clamp');
    box(group,[.40,.009,.003],[.28,.325,side*.329],'blue','cover-inner-strip');
    group.userData.innerAccessoryEvidence='photo06; one observed cover, side/size illustrative, no mirror inference';
   }
  }
  // The black waist stripe is applied over a painted skin, not an open
  // triangular cutout. The curved return follows the outside of the tyre.
  const arch=new THREE.Shape();
  arch.moveTo(-.30,.270);arch.lineTo(-.20,.115);arch.lineTo(-.085,.282);
  arch.lineTo(.105,.282);arch.lineTo(.22,.115);arch.lineTo(.441,.115);
  arch.lineTo(.441,.106);arch.lineTo(.325,.106);
  arch.lineTo(.325,.047);arch.lineTo(.152,.047);arch.lineTo(.152,.135);
  arch.absarc(.01,.135,.142,0,Math.PI,false);
  arch.lineTo(-.132,.047);arch.lineTo(-.295,.047);arch.lineTo(-.295,.106);arch.lineTo(-.30,.106);arch.closePath();
  mesh(group,new THREE.ExtrudeGeometry(arch,{depth:.002,bevelEnabled:false,curveSegments:24}),'orange',0,0,side*.348-.001).name='wheel-arch-skin';
  const liner=new THREE.Shape();liner.absarc(.01,.135,.142,0,Math.PI,false);liner.absarc(.01,.135,.139,Math.PI,0,true);liner.closePath();
  mesh(group,new THREE.ExtrudeGeometry(liner,{depth:.018,bevelEnabled:false,curveSegments:24}),'orangeDark',0,0,side*.34-.009).name='wheel-arch-return';
  // The liner lifts away with the arch. Its inboard edge meets the axle
  // cheek and its straight ends land on the belly pan, clear of the tyre.
  const well=new THREE.Shape();
  well.moveTo(.152,.082);well.lineTo(.152,.135);well.absarc(.01,.135,.142,0,Math.PI,false);
  well.lineTo(-.132,.082);well.lineTo(-.129,.082);well.lineTo(-.129,.135);
  well.absarc(.01,.135,.139,Math.PI,0,true);well.lineTo(.149,.082);well.closePath();
  mesh(group,new THREE.ExtrudeGeometry(well,{depth:.098,bevelEnabled:false,curveSegments:24}),'rubber',0,0,side*.282-.049).name='wheel-well-liner';
  // Recessed inside the pressed vent, an offset baffle screens the cable
  // duct. The slats and cut-out still have depth and a peripheral air gap.
  const vent=side===1?-.38:.34;
  box(group,[.112,.096,.002],[vent,.315,side*.337],'black','vent-baffle');
  for(const edge of [-1,1])box(group,[.002,.085,.010],[vent+edge*.055,.315,side*.342],'dark','vent-fold');
  for(const edge of [-1,1])box(group,[.108,.002,.0085],[vent,.315+edge*.038,side*.34275],'black','vent-deflector');
  box(group,[.012,.083,.003],[-.06,.3235,side*.3455],'orangeShadow','cover-joint-rebate');
  facePlate(group,[[-side*.347,.365],[-side*.326,.385],[-side*.308,.385],[-side*.308,.381],[-side*.325,.381],[-side*.344,.362]],-.066,'orangeShadow',.012).name='shoulder-joint-rebate';
  {
   // Recessed side wall is set inboard of the outer lip, not flush with it.
   box(group,[.355,.080,.002],[-.4775,.230,side*.322],'orangeShadow','rear-side-inner-shell');
   box(group,[.355,.130,.002],[-.4775,.125,side*.349],'orange','rear-side-step');
   box(group,[.355,.002,.037],[-.4775,.1905,side*.3315],'orange','rear-side-step-ledge');
   box(group,[.355,.002,.037],[-.4775,.269,side*.3315],'orangeShadow','rear-side-cove-ceiling');
   box(group,[.002,.080,.037],[-.3005,.230,side*.3315],'orange','rear-side-cove-return');
   box(group,[.355,.002,.037],[-.4775,.060,side*.3315],'orangeDark','rear-side-step-floor');
   // The two site photos show different cooling details on the two sides; neither
   // side is a mirror of the other. side-b (left, +Z) has a rounded horizontal
   // grille, side-a (right, -Z) has vertical silver louvres.
   if(side===1){
    const grilleShape=roundedShape(.112,.086,.020),grilleInner=roundedShape(.090,.064,.014);grilleShape.holes.push(grilleInner);
    const grille=new THREE.Mesh(new THREE.ExtrudeGeometry(grilleShape,{depth:.004,bevelEnabled:false,curveSegments:8}),materials.black);
    grille.name='side-vent-grille-frame';grille.position.set(-.38,.315,side*.3545);grille.castShadow=grille.receiveShadow=true;group.add(grille);
    for(let i=0;i<6;i++)box(group,[.098,.006,.003],[-.38,.315+(i-2.5)*.011,side*.358],'dark','side-vent-grille');
   }else{
    const louverFrame=roundedShape(.120,.086,.004),louverHole=roundedShape(.098,.072,.003);louverFrame.holes.push(louverHole);
    mesh(group,new THREE.ExtrudeGeometry(louverFrame,{depth:.002,bevelEnabled:false}),'orangeDark',.34,.315,side*.350).name='side-vent-louver-frame';
    for(let i=0;i<8;i++)box(group,[.006,.070,.004],[.34+(i-3.5)*.013,.315,side*.3575],'steel','side-vent-louver');
   }
  }
  for(const [x,y] of ([[.60,.25],[.60,.35],[-.60,.35]]))cylinder(group,.0045,.004,[x,y,side*.351],'steel','z');
  {
   const decalZ=side*.3515;
   // Visible body-side split above the wheel arch (both sides, photos).
   box(group,[.003,.068,.0015],[-.06,.349,decalZ],'black','side-seam');
   const stripe=new THREE.Shape();
   const contour=[[-.655,.094],[-.30,.094],[-.085,.282],[.105,.282],[.22,.115],[.627,.115],[.627,.160],[.25,.160],[.13,.322],[-.11,.322],[-.30,.139],[-.655,.139]];
   stripe.moveTo(...contour[0]);for(const pt of contour.slice(1))stripe.lineTo(...pt);stripe.closePath();
   const stripeGeo=new THREE.ExtrudeGeometry(stripe,{depth:.002,bevelEnabled:false});
   mesh(group,stripeGeo,'black',0,0,decalZ-.001).name='side-lower-decal';
  }
 }

 // The site side view shows a complete deep end hood. Its longitudinal return
 // belongs to this removable hood, not to the adjacent long side-cover panel.
 const hoodRearX=y=>.445+.020*THREE.MathUtils.clamp((y-.104)/.297,0,1);
 root.updateMatrixWorld(true);
 for(const cover of [left,right])cover.traverse(object=>{
  if(!object.isMesh)return;
  const bounds=new THREE.Box3().setFromObject(object);
  if(bounds.min.x>.470){object.position.x+=hoodRearX((bounds.min.y+bounds.max.y)/2)-.012-bounds.max.x;object.updateMatrixWorld(true)}
  const position=object.geometry.attributes.position,inverse=object.matrixWorld.clone().invert(),point=new THREE.Vector3();let changed=false;
  for(let i=0;i<position.count;i++){point.fromBufferAttribute(position,i).applyMatrix4(object.matrixWorld);const limit=hoodRearX(point.y)-.003;if(point.x<=limit)continue;point.x=limit;point.applyMatrix4(inverse);position.setXYZ(i,point.x,point.y,point.z);changed=true}
  if(changed){position.needsUpdate=true;object.geometry.computeVertexNormals();object.geometry.computeBoundingBox();object.geometry.computeBoundingSphere()}
 });
 // The rear close-ups also show a deep removable end shell. Stop the old-car
 // long covers at its joint; the short-end returns must leave with rear-cover.
 for(const cover of [left,right])cover.traverse(object=>{
  if(!object.isMesh)return;
  const bounds=new THREE.Box3().setFromObject(object);
  if(bounds.max.x<-.445){object.position.x+=-.432-bounds.min.x;object.updateMatrixWorld(true)}
  const attr=object.geometry.attributes.position,inverse=object.matrixWorld.clone().invert(),point=new THREE.Vector3();let changed=false;
  for(let i=0;i<attr.count;i++){point.fromBufferAttribute(attr,i).applyMatrix4(object.matrixWorld);if(point.x>=-.442)continue;point.x=-.442;point.applyMatrix4(inverse);attr.setXYZ(i,point.x,point.y,point.z);changed=true}
  if(changed){attr.needsUpdate=true;object.geometry.computeVertexNormals();object.geometry.computeBoundingBox();object.geometry.computeBoundingSphere()}
 });
 // ---- deep front hood with the 700 mm operator face ----
 // Rebated seams behind the removable end hoods. Leave a narrow dark joint
 // visible from outside without a through slit between adjacent panels.
 for(const side of [-1,1]){
  for(const [bottom,top,z] of [[.104,.190,.345],[.190,.270,.319],[.270,.385,.345]]){
   box(chassis,[.009,top-bottom,.003],[-.445,(bottom+top)/2,side*z],'orangeShadow','rear-joint-seal');
  }
  box(chassis,[.009,.004,.028],[-.445,.188,side*.332],'orangeDark','rear-joint-step');
  box(chassis,[.003,.026,.023],[-.444,.177,side*.335],'orangeDark','rear-joint-end');
  box(chassis,[.010,.114,.042],[-.445,.327,side*.325],'orangeDark','rear-shoulder-joint');
  for(const [a,b] of [[.115,.365],[.365,.385]]){
   const z=y=>side*(.344-Math.max(0,y-.365)*1.05);
   const strip=new THREE.Shape([[hoodRearX(a)-.009,a],[hoodRearX(a),a],[hoodRearX(b),b],[hoodRearX(b)-.009,b]].map(v=>new THREE.Vector2(...v)));
   const geo=new THREE.ExtrudeGeometry(strip,{depth:.003,bevelEnabled:false}),attr=geo.attributes.position;
   for(let i=0;i<attr.count;i++)attr.setZ(i,attr.getZ(i)+z(attr.getY(i))-.0015);
   geo.computeVertexNormals();
   mesh(chassis,geo,'orangeShadow').name='front-joint-seal';
  }
 }
 const panel=assembly('operator-panel','车头罩与操作面板',[.48,.03,0],'operator-panel','车头罩按拆罩侧视图形成完整深包端罩，包含前脸、两侧长回包、上折面和后缘接缝；不是浅操作面板。中央绿色液晶屏带数字键盘和侧键，左右接口/急停/复位按本车配置保留；中部后退凹面与底部敞口。壳深、曲率与斜度按照片比例示意，不是实测制造尺寸。');
 {
  // Front photo: a formed U-shaped shell with a broad rolled shoulder and
  // wraparound cheeks, not a flat plate containing a rectangular punched hole.
  // Native shape X is -world Z; its bottom notch remains open to the lower tier.
  const shape=new THREE.Shape();
  shape.moveTo(-.307,.401);shape.lineTo(-.3175,.393);shape.lineTo(-.328,.385);shape.lineTo(-.339,.375);shape.lineTo(-.350,.365);
  shape.lineTo(-.350,.126);shape.quadraticCurveTo(-.350,.102,-.326,.102);
  shape.lineTo(-.248,.102);shape.quadraticCurveTo(-.220,.102,-.220,.130);
  shape.lineTo(-.220,.214);shape.quadraticCurveTo(-.220,.232,-.202,.232);
  shape.lineTo(.202,.232);shape.quadraticCurveTo(.220,.232,.220,.214);
  shape.lineTo(.220,.130);shape.quadraticCurveTo(.220,.102,.248,.102);
  shape.lineTo(.326,.102);shape.quadraticCurveTo(.350,.102,.350,.126);
  shape.lineTo(.350,.365);shape.lineTo(.339,.375);shape.lineTo(.328,.385);shape.lineTo(.3175,.393);shape.lineTo(.307,.401);shape.closePath();
  const formed=new THREE.ExtrudeGeometry(shape,{depth:.002,bevelEnabled:false,curveSegments:12});formed.rotateY(Math.PI/2);
  // Subdivide before forming so the shoulder is curved across the whole face,
  // including its centre, rather than just bending the outline vertices.
  let triangles=Array.from(formed.attributes.position.array);formed.dispose();
  const mid=(a,b)=>a.map((v,i)=>(v+b[i])/2);
  for(let pass=0;pass<3;pass++){const next=[];for(let i=0;i<triangles.length;i+=9){const a=triangles.slice(i,i+3),b=triangles.slice(i+3,i+6),c=triangles.slice(i+6,i+9),ab=mid(a,b),bc=mid(b,c),ca=mid(c,a);next.push(...a,...ab,...ca,...ab,...b,...bc,...ca,...bc,...c,...ab,...bc,...ca)}triangles=next}
  const roll=(distance,radius)=>distance<=0?0:radius-Math.sqrt(Math.max(0,radius*radius-Math.min(distance,radius)**2));
  for(let i=0;i<triangles.length;i+=3)triangles[i]+=.663-roll(triangles[i+1]-.365,.037)-roll(Math.abs(triangles[i+2])-.307,.038);
  const skin=new THREE.BufferGeometry();skin.setAttribute('position',new THREE.Float32BufferAttribute(triangles,3));skin.computeVertexNormals();
  const normals=skin.attributes.normal,vertices=skin.attributes.position,sums=new Map(),keys=[];
  for(let i=0;i<vertices.count;i++){const key=[vertices.getX(i),vertices.getY(i),vertices.getZ(i)].map(v=>Math.round(v*1e6)).join(',');keys.push(key);const n=sums.get(key)||new THREE.Vector3();n.add(new THREE.Vector3().fromBufferAttribute(normals,i));sums.set(key,n)}
  for(const n of sums.values())n.normalize();for(let i=0;i<vertices.count;i++){const n=sums.get(keys[i]);normals.setXYZ(i,n.x,n.y,n.z)}
  mesh(panel,skin,'orange').name='front-formed-u-shell';
  box(panel,[.1725,.002,.614],[.55125,.401,0],'orangeDark','front-top-return');
  for(const side of [-1,1]){
   // A ruled thin shell spans roughly 200 mm from the operator face to the
   // rear seam. The upper return inclines inwards beneath the bellows.
   const rows=[[.104,.350],[.130,.350],[.230,.350],[.330,.350],[.365,.350],[.375,.339],[.385,.328],[.393,.3175],[.401,.307]];
   const positions=[],pushQuad=(a,b,c,d)=>positions.push(...a,...b,...c,...a,...c,...d);
   const point=(row,front,inner=false)=>{const [y,z]=rows[row];return [front ? .664-roll(y-.365,.037)-roll(z-.307,.038) : hoodRearX(y),y,side*(z-(inner ? .002 : 0))]};
   for(let i=0;i<rows.length-1;i++){
    if(!(side===-1&&rows[i+1][0]<=.365)){
     pushQuad(point(i,false),point(i,true),point(i+1,true),point(i+1,false));
     pushQuad(point(i,false,true),point(i+1,false,true),point(i+1,true,true),point(i,true,true));
    }
    pushQuad(point(i,false),point(i+1,false),point(i+1,false,true),point(i,false,true));
    pushQuad(point(i,true),point(i,true,true),point(i+1,true,true),point(i+1,true));
    // Rear return flange is part of the same hood and gives its visible seam.
    const a=point(i,false,true),b=point(i+1,false,true);pushQuad(a,b,[b[0],b[1],b[2]-side*.012],[a[0],a[1],a[2]-side*.012]);
   }
   for(const row of [0,rows.length-1])pushQuad(point(row,false),point(row,false,true),point(row,true,true),point(row,true));
   const wall=new THREE.BufferGeometry();wall.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));wall.computeVertexNormals();
   mesh(panel,wall,'orange').name='front-end-return';
   // The developed side and front bends have different radii at the top.
   // A triangular corner return closes the mitre on the inside of the roll.
   const corner=new THREE.Shape();corner.moveTo(.620,.355);
   for(let j=0;j<=16;j++){
    const y=.355+.041*j/16,z=.346-.046*j/16;
    corner.lineTo(.6635-roll(y-.365,.037)-roll(z-.307,.038),y);
   }
   corner.lineTo(.620,.396);corner.closePath();
   const gusset=new THREE.ExtrudeGeometry(corner,{depth:.003,bevelEnabled:false});
   const points=gusset.attributes.position;
   for(let j=0;j<points.count;j++)points.setZ(j,side*(.346-(points.getY(j)-.355)*.046/.041-points.getZ(j)));
   gusset.computeVertexNormals();mesh(panel,gusset,'orangeDark').name='front-corner-gusset';
   facePlate(panel,[[-side*.346,.351],[-side*.346,.366],[-side*.309,.398],[-side*.300,.398],[-side*.300,.392]],.620,'orangeDark',.003).name='front-corner-end';
   if(side===-1){
    const skin=new THREE.Shape([[hoodRearX(.104),.104],[.664,.104],[.664,.365],[hoodRearX(.365),.365]].map(p=>new THREE.Vector2(...p)));
    const hole=roundedShape(.055,.029,.004);skin.holes.push(new THREE.Path(hole.getPoints(12).map(p=>p.add(new THREE.Vector2(.55,.139)))));
    mesh(panel,new THREE.ExtrudeGeometry(skin,{depth:.002,bevelEnabled:false,curveSegments:8}),'orange',0,0,-.350).name='front-tim-side-skin';
   }
   for(const y of [.170,.335])cylinder(panel,.0045,.005,[hoodRearX(y)+.009,y,side*.352],'steel','z').name='hood-rear-fastener';
  }
  for(const z of [-.220,.220]){
   box(panel,[.049,.102,.002],[.6395,.181,z],'orangeDark','front-cavity-return');
  }
  box(panel,[.049,.002,.440],[.6395,.232,0],'orangeDark','front-cavity-roof');
  for(const side of [-1,1]){
   box(panel,[.003,.066,.052],[.617,.200,side*.197],'orangeShadow','front-cavity-cheek');
   box(panel,[.005,.003,.052],[.614,.1665,side*.197],'orangeShadow','front-cavity-sill');
   box(panel,[.009,.066,.003],[.614,.200,side*.172],'orangeShadow','front-cavity-fold');
   box(panel,[.051,.063,.003],[.638,.135,side*.221],'orangeDark','front-cavity-foot');
   box(panel,[.003,.027,.028],[.652,.1165,side*.235],'orangeDark','front-cavity-toe');
  }
 }
 {
  // One integrated operator unit: green LCD, ten-key row directly beneath it and
  // function keys either side, all inside the same dark bezel (site photos).
  roundedFace(panel,.251,.135,.012,.664,.009,'dark',.318).name='panel-display-bezel';
  box(panel,[.002,.076,.199],[.674,.331,0],'screenGreen','panel-screen');
  const displayRim=roundedShape(.251,.135,.012);
  displayRim.holes.push(roundedShape(.241,.125,.009));
  const rim=new THREE.ExtrudeGeometry(displayRim,{depth:.002,bevelEnabled:false});rim.rotateY(Math.PI/2);
  mesh(panel,rim,'alloy',.673,.318,0).name='panel-display-rim';
  box(panel,[.002,.024,.220],[.674,.267,0],'plate','panel-keypad-plate');
  for(let i=0;i<10;i++)box(panel,[.002,.012,.013],[.676,.267,-.0918+i*.0204],'alloy','panel-keypad-key');
  for(const z of [-.114,.114])for(const y of [.358,.337,.316,.295])box(panel,[.002,.013,.012],[.674,y,z],'alloy','panel-function-key');
  // Viewer-left group (+Z): round connector, key switch, rotary selector, red button.
  box(panel,[.004,.052,.052],[.668,.375,.300],'steel','panel-connector-plate');
  cylinder(panel,.014,.012,[.672,.375,.300],'black','x').name='panel-connector';
  cylinder(panel,.016,.010,[.670,.318,.300],'steel','x').name='panel-key-switch';
  box(panel,[.014,.008,.016],[.676,.318,.300],'black','panel-key');
  cylinder(panel,.016,.012,[.670,.262,.300],'black','x').name='panel-rotary-switch';
  box(panel,[.004,.012,.026],[.676,.262,.300],'steel','panel-rotary-handle');
  cylinder(panel,.013,.014,[.671,.208,.300],'red','x').name='panel-red-button';
  // Viewer-right group (-Z): E-stop then green/red/green buttons (not mirrored).
  for(const y of [.345,.293,.241,.189]){
   box(panel,[.003,.042,.048],[.6655,y,-.300],'plate','panel-switch-plate');
   box(panel,[.002,.036,.008],[.668,y,-.282],'gold','panel-switch-marker');
   if(y===.345){
    cylinder(panel,.014,.009,[.6715,y,-.300],'dark','x').name='panel-estop-base';
    cylinder(panel,.022,.010,[.681,y,-.300],'red','x').name='panel-estop';
   }else{
    const color=y===.241?'red':'green';
    cylinder(panel,.016,.006,[.670,y,-.300],'steel','x').name='panel-button-bezel';
    cylinder(panel,.0125,.006,[.676,y,-.300],color,'x').name='panel-button-'+color;
   }
  }
 }
 {
  // Red inset slopes back under the upper face; its lower trapezoidal cutout
  // stays open above the separate red bumper ledge. No black rectangular plug.
  const inset=facePlate(panel,[[-.220,.232],[.220,.232],[.220,.112],[.172,.155],[-.172,.155],[-.220,.112]],.614,'orangeDark',.002);
  const position=inset.geometry.attributes.position;for(let i=0;i<position.count;i++)position.setX(i,position.getX(i)+Math.max(0,.232-position.getY(i))*.20);position.needsUpdate=true;inset.geometry.computeVertexNormals();inset.name='front-cavity';
  cylinder(panel,.0045,.405,[.632,.181,0],'alloy','z').name='front-silver-bar';
  // Static lens colour from the slide 5 photograph, independent of telemetry.
  box(panel,[.002,.007,.392],[.6375,.181,0],'indicator','front-indicator-lens');
  box(panel,[.018,.042,.70],[.658,.082,0],'orangeDark','front-lower-band');
  box(panel,[.008,.010,.70],[.663,.056,0],'rubber','front-lower-trim');
  box(panel,[.020,.030,.72],[.660,.036,0],'rubber','front-rubber-bumper');
 }

 // ---- rear cover: two end beams with a central recessed navigation scanner ----
 const rear=assembly('rear-cover','后端护罩与安全触边',[-.48,.03,0],'body-without-covers','后壳按2026-11-14用户确认的俯视轮廓作本地预览：内槽两端斜向过渡，中间平直；槽外到按钮侧、左右两边的中部空腔无内挡板或水平隔板。上下外壳及其折边均保留，连同壳体侧缘、绿色按钮、急停、圆形接口、银色饰条及安全触边构成可拆护罩；中央导航扫描口贯通，导航头为独立部件。槽内折弯薄板与尺寸比例为看图示意，未实测，不是制造CAD。');
 {
  // The close-up photos show an EMPTY slot between the two end beams: only the
  // scanner (black cap + red transparent window) sits in it. Do not fill the
  // slot with a housing or a bright fake wall; internals stay behind it.
  roundedFace(rear,.654,.133,.010,-.665,.002,'orange',.3365).name='rear-upper-skin';
  roundedFace(rear,.65,.088,.010,-.665,.002,'orange',.146).name='rear-lower-skin';
  // Outer top/bottom skins enclose the removable hood. The confirmed empty
  // region is its middle cavity, not a deletion of these exterior surfaces.
  // Follow the front wraparound corners and reach both side skins; the old
  // narrow rectangle left an unintended seam behind the front and side lips.
  const outerPlan=new THREE.Shape();outerPlan.moveTo(-.445,-.349);outerPlan.lineTo(-.643,-.349);
  outerPlan.quadraticCurveTo(-.665,-.349,-.665,-.327);outerPlan.lineTo(-.665,.327);
  outerPlan.quadraticCurveTo(-.665,.349,-.643,.349);outerPlan.lineTo(-.445,.349);outerPlan.closePath();
  for(const [name,y]of [['rear-skin-return',.402],['rear-lower-return',.101]]){
   const skin=new THREE.ExtrudeGeometry(outerPlan,{depth:.002,bevelEnabled:false,curveSegments:12});skin.rotateX(-Math.PI/2);
   if(name==='rear-skin-return'){
    const vertices=skin.getAttribute('position');
    for(let i=0;i<vertices.count;i++)vertices.setY(i,vertices.getY(i)-Math.max(0,vertices.getX(i)+.643)*.019/.198);
    vertices.needsUpdate=true;skin.computeVertexNormals();
   }
   mesh(rear,skin,'orangeDark',0,y,0).name=name;
  }
  for(const side of [-1,1])for(const [top,height] of [[.403,.133],[.190,.130]]){
   const a=side===1?Math.PI/2:Math.PI,b=a+Math.PI/2,s=new THREE.Shape();
   s.absarc(0,0,.022,a,b,false);s.absarc(0,0,.020,b,a,true);s.closePath();
   const g=new THREE.ExtrudeGeometry(s,{depth:height,bevelEnabled:false,curveSegments:8});g.rotateX(Math.PI/2);
   mesh(rear,g,'orange',-.643,top,side*.327).name='rear-wraparound-fold';
  }
  for(const side of [-1,1]){
   box(rear,[.003,.012,.016],[-.6615,.396,side*.322],'orangeDark','rear-corner-fold');
   const shape=new THREE.Shape([new THREE.Vector2(-.643,.270),new THREE.Vector2(-.445,.270),new THREE.Vector2(-.445,.384),new THREE.Vector2(-.643,.403)]);
   mesh(rear,new THREE.ExtrudeGeometry(shape,{depth:.002,bevelEnabled:false}),'orange',0,0,side*.348-.001).name='rear-end-return';
   const lowerSide=roundedShape(.198,.088,.001);
   if(side===1){const cut=roundedShape(.055,.029,.004);lowerSide.holes.push(new THREE.Path(cut.getPoints(12).map(p=>p.add(new THREE.Vector2(-.006,-.007)))))}
   mesh(rear,new THREE.ExtrudeGeometry(lowerSide,{depth:.002,bevelEnabled:false,curveSegments:8}),'orange',-.544,.146,side*.348-.001).name='rear-side-step';
   for(const y of [.145,.355])cylinder(rear,.0045,.005,[-.454,y,side*.350],'steel','z').name='rear-joint-fastener';
  }
  // Confirmed plan: \___/ with a straight middle. The small channel floor is
  // INSIDE that contour (toward +x); the middle cavity outside it, toward the
  // rear button face and both sides, has no added floor or internal baffles.
  // Exterior top/bottom skins remain above/below the slot; the top follows
  // the outer side skins' shallow slope instead of leaving a triangular seam.
  const groovePlan=[[-.445,-.325],[-.574,-.145],[-.574,.145],[-.445,.325]];
  rear.userData.groovePlan=groovePlan.map(p=>[...p]);
  // Form clearances in the inboard shelf for the scanner carrier, support
  // feet and the new variant's under-shelf capacitor. The slot outline stays common.
  const shelfPlan=[groovePlan[0],groovePlan[1],[-.574,-.058],[-.56,-.058],[-.56,.058],[-.574,.058],groovePlan[2],groovePlan[3]];
  shelfPlan.push([-.445,.095],[-.518,.095],[-.518,-.085],[-.445,-.085]);
  const grooveShape=new THREE.Shape(shelfPlan.map(([x,z])=>new THREE.Vector2(x,-z)));
  function shelfHole(x,z,dx,dz){
   const hole=new THREE.Path();
   hole.moveTo(x-dx,z-dz);hole.lineTo(x+dx,z-dz);hole.lineTo(x+dx,z+dz);hole.lineTo(x-dx,z+dz);hole.closePath();
   grooveShape.holes.push(hole);
  }
  for(const sign of [-1,1]){
   shelfHole(-.548,sign*.145,.006,.006);
   shelfHole(-.505,sign*.115,.014,.010);
  }
  const grooveFloor=new THREE.ExtrudeGeometry(grooveShape,{depth:.002,bevelEnabled:false});grooveFloor.rotateX(-Math.PI/2);
  mesh(rear,grooveFloor,'orangeDark',0,.188,0).name='rear-groove-floor';
  // Fold back the open edges *inside* the upper and lower beams. Keep the
  // entire scanner channel clear between them, including both angled ends.
  const zs=[-.327,-.285,-.255,.255,.285,.327],xs=[-.643,-.665,-.631,-.631,-.665,-.643];
  for(const [base,edge] of [[.282,.270],[.165,.190]]){
   const beamPlan=new THREE.Shape();
   beamPlan.moveTo(-.445,.347);beamPlan.lineTo(-.643,.347);
   if(base>edge){
    beamPlan.quadraticCurveTo(-.663,.347,-.663,.327);beamPlan.lineTo(-.663,-.327);
    beamPlan.quadraticCurveTo(-.663,-.347,-.643,-.347);
   }else{
    for(let i=0;i<zs.length;i++)beamPlan.lineTo(xs[i],-zs[i]);
    beamPlan.lineTo(-.643,-.347);
   }
   beamPlan.lineTo(-.445,-.347);
   for(const [x,z] of groovePlan)beamPlan.lineTo(x,z);
   beamPlan.closePath();
   const turn=new THREE.ExtrudeGeometry(beamPlan,{depth:.002,bevelEnabled:false,curveSegments:12});
   turn.rotateX(-Math.PI/2);
   mesh(rear,turn,'orangeShadow',0,base,0).name='rear-beam-inner-skin';
   const lower=Math.min(base,edge),height=Math.abs(base-edge);
   for(const sign of [-1,1]){
    const dx=.129,dz=sign*.180;
    const fold=box(rear,[Math.hypot(dx,dz),height,.002],[-.5095,lower+height/2,sign*.235],'orangeDark','rear-beam-groove-fold');
    fold.rotation.y=-Math.atan2(dz,dx);
    box(rear,[.002,height,.090],[-.574,lower+height/2,sign*.100],'orangeDark','rear-beam-centre-fold');
   }
  }
  for(const side of [-1,1]){
   const a=new THREE.Vector3(-.574,.230,side*.145),b=new THREE.Vector3(-.445,.230,side*.325),delta=b.clone().sub(a);
   const wall=box(rear,[delta.length(),.080,.002],a.clone().add(b).multiplyScalar(.5).toArray(),'orange','rear-groove-sloped-wall');wall.rotation.y=-Math.atan2(delta.z,delta.x);
   // Keep the existing central navigation aperture, rather than adding a wall
   // across the optical path. Its two coplanar margins form the flat middle.
   box(rear,[.002,.080,.090],[-.574,.230,side*.100],'orangeDark','rear-groove-straight-wall');
  }
  const oldLower=rear.getObjectByName('rear-lower-skin');rear.remove(oldLower);oldLower.geometry.dispose();
  const vertices=[];
  for(let i=0;i<zs.length-1;i++){
   const a=[xs[i],.102,zs[i]],b=[xs[i+1],.102,zs[i+1]],c=[xs[i+1],.190,zs[i+1]],d=[xs[i],.190,zs[i]];
   vertices.push(...a,...b,...c,...a,...c,...d);
  }
  const lowerGeo=new THREE.BufferGeometry();lowerGeo.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));lowerGeo.computeVertexNormals();mesh(rear,lowerGeo,'orange').name='rear-lower-skin';
  // Upper-beam controls visible in rear.jpg (no "12"/management sticker).
  box(rear,[.004,.045,.045],[-.666,.335,.225],'steel','rear-connector-plate');
  cylinder(rear,.014,.012,[-.672,.335,.225],'black','x').name='rear-round-connector';
  cylinder(rear,.013,.014,[-.668,.350,-.285],'green','x').name='rear-green-button';
  cylinder(rear,.024,.008,[-.668,.350,-.238],'gold','x').name='rear-estop-base';
  cylinder(rear,.021,.020,[-.674,.350,-.238],'red','x').name='rear-estop';
  box(rear,[.025,.028,.026],[-.640,.350,-.238],'black','rear-estop-contact-block');
  for(const z of [-.252,-.224])box(rear,[.014,.028,.006],[-.620,.350,z],'gold','rear-button-terminal');
  cylinder(rear,.012,.024,[-.638,.335,.225],'black','x').name='rear-connector-back';
  for(const [i,color]of [[0,0x3977a0],[1,0x433a38],[2,0xb44b3f]])bundle(rear,[[-.620,.350,-.238+i*.004],[-.615,.378,-.21],[-.610,.380,.12],[-.620,.350,.225]],color,.0015).name='rear-retained-control-lead';
  // Lower band: painted step, central reflector bar and black rubber bumper.
  box(rear,[.018,.042,.70],[-.658,.082,0],'orangeDark','rear-lower-band');
  box(rear,[.006,.012,.42],[-.636,.145,0],'alloy','rear-silver-bar');
  box(rear,[.008,.010,.70],[-.663,.056,0],'rubber','rear-lower-trim');
  box(rear,[.020,.030,.72],[-.660,.036,0],'rubber','rear-rubber-bumper');
 }

 // ---- drive units: wheel, gearmotor, encoder, swing arm, caster ----
 for(const side of [1,-1]){
  const drive=assembly(side===1?'drive-left':'drive-right',side===1?'左驱动轮组':'右驱动轮组',[0,0,0],'drive-system','依据驱动图与现场照片示意行走轮：深色金属轮面、棕色聚氨酯外缘、六颗轮毂螺栓（不建大金色亮轮毂）及减速电机、编码器、摆臂连接底座、调整杆、弹簧与万向轮；轮径、安装点及减震行程未由实车标定。');
  const z=side*.278;
  cylinder(drive,.135,.088,[.01,.135,z],'tyre','z').name='drive-tyre';
  {
   // Site photos: dark metal wheel face inside a brown polyurethane rim, six bolts,
   // no polished gold hub.
   cylinder(drive,.117,.005,[.01,.135,z+side*.0465],'rim','z').name='drive-wheel-face';
   collar(drive,.083,.116,.011,.01,.135,z+side*.0545,'rim','drive-wheel-rim');
   collar(drive,.081,.083,.009,.01,.135,z+side*.0535,'dark','drive-wheel-recess');
   cylinder(drive,.032,.007,[.01,.135,z+side*.0525],'dark','z').name='drive-wheel-hub';
   cylinder(drive,.025,.004,[.01,.135,z+side*.058],'steel','z').name='drive-wheel-cap';
   for(let i=0;i<6;i++){
    const angle=i*Math.PI/3,x=.01+Math.cos(angle)*.052,y=.135+Math.sin(angle)*.052;
    cylinder(drive,.008,.003,[x,y,z+side*.0505],'dark','z').name='drive-wheel-washer';
    cylinder(drive,.0058,.005,[x,y,z+side*.0545],'alloy','z').name='drive-wheel-bolt';
   }
  }
  // Fixed gearmotor is inboard of the tyre's inner face (|z|=.234).
  box(drive,[.16,.13,.090],[-.06,.205,side*.183],'steel','drive-gearbox');
  cylinder(drive,.025,.018,[.01,.145,side*.220],'steel','z').name='drive-output-flange';
  cylinder(drive,.014,.050,[.01,.135,side*.245],'steel','z').name='drive-output-shaft';
  cylinder(drive,.018,.010,[-.1425,.212,side*.183],'steel','x').name='drive-motor-coupling';
  cylinder(drive,.046,.17,[-.23,.212,side*.183],'dark','x').name='drive-motor';
  for(let i=0;i<8;i++)box(drive,[.15,.006,.006],[-.23,.212+Math.cos(i*Math.PI/4)*.048,side*.183+Math.sin(i*Math.PI/4)*.048],'steel');
  cylinder(drive,.03,.04,[-.33,.212,side*.183],'steel','x');
  cylinder(drive,.022,.05,[-.365,.212,side*.183],'black','x').name='drive-encoder';
  box(drive,[.85,.03,.045],[-.01,.145,side*.205],'steel','drive-rocker');
  // The trailing caster sits beneath the pivot arm. The other support
  // wheel mounts to the front floor, below the power equipment tray.
  box(drive,[.098,.030,.045],[-.484,.145,side*.205],'steel','rocker-end-arm');
  box(drive,[.042,.036,.06],[-.510,.112,side*.218],'rim','rocker-end-foot');
  box(drive,[.10,.04,.08],[-.29,.114,side*.215],'dark','drive-pivot-base');
  cylinder(drive,.018,.08,[-.29,.143,side*.215],'steel','z');
  // Low saddle supports the end coil, not a solid block around four turns.
  const springX=.26;
  box(drive,[.05,.018,.045],[springX,.169,side*.215],'steel','drive-adjustment-seat');
  cylinder(drive,.008,.082,[springX,.219,side*.215],'steel','y').name='drive-adjustment-stem';
  cylinder(drive,.023,.006,[springX,.263,side*.215],'dark','y').name='drive-spring-cap';
  box(drive,[.008,.10,.046],[springX+.032,.216,side*.215],'rim','drive-adjustment-upright');
  box(drive,[.061,.006,.046],[springX+.0055,.269,side*.215],'rim','drive-adjustment-arm');
  box(drive,[.024,.006,.042],[springX+.037,.163,side*.215],'rim','drive-adjustment-foot');
  for(const dx of [-.021,.021])box(drive,[.008,.012,.008],[springX+dx,.154,side*.2315],'steel','drive-spring-seat-foot');
  // A schematic spring around the adjustment stem, not a suspension simulation.
  const springPoints=[];for(let i=0;i<=120;i++){const a=i/120*Math.PI*12;springPoints.push(new THREE.Vector3(springX+Math.cos(a)*.018,.1815+i/120*.075,side*.215+Math.sin(a)*.018))}
  const spring=mesh(drive,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(springPoints),120,.0035,6,false),'steel');spring.name='drive-spring';
  for(const x of [-.51,.48]){
   const cz=side*.245;
   cylinder(drive,.034,.03,[x,.034,cz],'tyre','z').name='drive-caster';
   for(const sign of [-1,1]){
    box(drive,[.026,.048,.004],[x,.049,cz+sign*.019],'rim','caster-clevis');
    cylinder(drive,.007,.004,[x,.034,cz+sign*.023],'steel','z').name='caster-axle-cap';
   }
   box(drive,[.044,.004,.042],[x,.075,cz],'rim','caster-crown');
   cylinder(drive,.020,.005,[x,.0795,cz],'steel','y').name='caster-swivel';
  }
  // Three distinct restrained runs from the fixed encoder/motor side; no
  // artificial connector on the rotating hub and no path through the tyre.
  for(let i=0;i<3;i++){
   const lane=side*(.143+i*.008),x=-.388+i*.007;
   bundle(drive,[[x,.218,side*.177],[x,.222,lane],[x,.248,lane],[-.35,.310,lane],[-.18,.330,lane]],i===0?0xb74948:0x3d6d9d,.0023).name='drive-fixed-harness';
  }
 }

 // ---- Lift, slide 9: solid links with bushed pivots, fixed and sliding ends ----
 const lift=assembly('lift','丝杆升降与剪叉导向',[0,0,0],'lift-system','剪叉导向臂通过铜套和销轴连接，一端铰接，另一端沿导轨滑动。上、下到位开关与平台载货开关分开展示。90毫米为说明书额定举升值，本模型不模拟或验证举升运动。');
 const fixedX=-.35,slidingX=.33,low=.164,high=.344,midX=(fixedX+slidingX)/2,midY=(low+high)/2;
 lift.userData.installationReference='培训第8、9页。以操作面板为前端，升降机在固定铰端，滑块和到位检测位于另一端。';
 const linkSpan=Math.hypot(slidingX-fixedX,high-low),inclination=Math.atan2(high-low,slidingX-fixedX);
 const leaf=roundedShape(linkSpan+.046,.046,.022);
 for(const x of [-linkSpan/2,0,linkSpan/2]){
  const bore=new THREE.Path();bore.absarc(x,0,.0145,0,Math.PI*2,true);leaf.holes.push(bore);
 }
 const armGeometry=new THREE.ExtrudeGeometry(leaf,{depth:.016,bevelEnabled:false,curveSegments:16}).translate(0,0,-.008);
 for(const z of [-.105,.105]){
  for(const dir of [-1,1]){
   const plane=z-dir*.012,arm=mesh(lift,armGeometry,'rim',midX,midY,plane);
   arm.rotation.z=dir*inclination;arm.name=dir===1?'scissor-arm-a':'scissor-arm-b';
   for(const [x,y] of [[fixedX,dir===1?low:high],[midX,midY],[slidingX,dir===1?high:low]]){
    // Allow for the different angular phase of the 32-sided bore and sleeve.
    collar(lift,.0102,.0144,.018,x,y,plane,'gold','scissor-bushing');
   }
  }
  cylinder(lift,.010,.052,[midX,midY,z],'steel','z').name='scissor-center-pin';
  box(lift,[.78,.025,.045],[0,.1225,z],'dark','lift-lower-rail');
  box(lift,[.78,.018,.045],[0,.381,z],'dark','lift-upper-rail');
  for(const x of [fixedX,slidingX]){
   box(lift,[.074,.016,.045],[x,.102,z],'rim','lift-rail-foot');
   for(const y of [low,high]){
    const end=x===slidingX?'lift-slider':'lift-hinge',side=(x===slidingX?-1:1)*(y===low?1:-1);
    box(lift,[.065,.005,.045],[x,y===low?.1375:.3695,z],'steel',end);
    const cheek=roundedShape(.036,.040,.004),eye=new THREE.Path();
    eye.absarc(0,y===low?.004:-.003,.0102,0,Math.PI*2,true);cheek.holes.push(eye);
    mesh(lift,new THREE.ExtrudeGeometry(cheek,{depth:.016,bevelEnabled:false,curveSegments:16}),'steel',x,y===low?.160:.347,z+side*.012-.008).name=end+'-cheek';
    cylinder(lift,.010,.044,[x,y,z],'plate','z').name='scissor-end-pin';
   }
  }
 }
 // In the assembly view the screw drive is on the navigation side of the
 // road wheel. The slider and its limit switches are at the operator end.
 cylinder(lift,.012,.40,[.02,.205,0],'steel','x').name='lift-screw';
 const thread=[];
 for(let i=0;i<=320;i++){
  const angle=i*Math.PI/8;
  thread.push(new THREE.Vector3(-.177+i*.00123,.205+.013*Math.cos(angle),.013*Math.sin(angle)));
 }
 const helix=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(thread),320,.0017,6,false);
 // TubeGeometry omits end caps. Close the two hexagonal end rings so the
 // thread remains a closed solid when the nut is inspected in section.
 const indices=Array.from(helix.index.array),last=helix.parameters.tubularSegments*7;
 for(let i=1;i<5;i++)indices.push(0,i,i+1,last,last+i+1,last+i);
 helix.setIndex(indices);
 mesh(lift,helix,'rim').name='lift-screw-thread';
 const nut=roundedShape(.050,.046,.004),passage=new THREE.Path();
 passage.absarc(0,0,.015,0,Math.PI*2,true);nut.holes.push(passage);
 const nutBody=new THREE.ExtrudeGeometry(nut,{depth:.055,bevelEnabled:false,curveSegments:16}).rotateY(Math.PI/2);
 mesh(lift,nutBody,'gold',.0725,.205,0).name='lift-nut';
 box(lift,[.035,.026,.165],[slidingX,.153,0],'steel','lift-yoke');
 box(lift,[.035,.026,.042],[.10,.205,.046],'steel','lift-nut-lug');
 beam(lift,[.10,.205,.057],[slidingX,.153,.057],.018,'steel').name='lift-linkage';
 box(lift,[.075,.070,.075],[-.2175,.205,0],'steel','lift-gearbox');
 box(lift,[.070,.076,.070],[-.2175,.132,0],'rim','lift-gearbox-pedestal');
 box(lift,[.070,.018,.0475],[-.2175,.119,-.05875],'plate','lift-gearbox-foot');
 box(lift,[.041,.086,.050],[.2405,.137,0],'rim','lift-screw-bearing-stand');
 cylinder(lift,.025,.041,[.2405,.205,0],'plate','x').name='lift-screw-bearing';
 box(lift,[.041,.018,.0575],[.2405,.119,-.05375],'plate','lift-bearing-foot');
 cylinder(lift,.034,.088,[-.299,.205,0],'dark','x').name='lift-servo';
 for(const x of [.262,.297]){
  box(lift,[.023,.020,.019],[x,.145,-.068],'green','lift-limit-switch').userData.limit=x<.28?'upper':'lower';
  cylinder(lift,.005,.008,[x,.159,-.068],'steel','y').name='lift-limit-probe';
 }
 box(lift,[.078,.008,.027],[.279,.131,-.069],'rim','lift-limit-rail');
 box(lift,[.038,.004,.018],[.297,.168,-.068],'steel','lift-limit-flag');
 box(lift,[.005,.012,.018],[.314,.160,-.068],'steel','lift-limit-flag-tab');

 // ---- controller and electrical group ----
 const control=assembly('control','控制器与电气组件',[0,0,0],'body-without-covers','依据拆罩图和现场照片示意控制器散热壳、继电器、驱动器、开关电源及端子。托架、器件数量、安装坐标与线槽走向为便于辨识的布局示意，不是实车安装图或电路图。');
 const plc=assembly('plc',variant==='old'?'SEW MOVI-PLC控制器':'PLC控制器（电路组成示意）',[-.65,.66,-.12],'control','独立PLC，不与车辆主控合并。老车08铭牌为DHR41B/MOVI-PLC红色长盒；新车只采用自身电路组成，不据照片确认型号。');
 const relays=assembly('relay-bank','继电器排',[.30,.58,.55],'control','侧面长导轨继电器排，老车按照片01/02形态；可见件数仅示意，不作完整BOM。');
 const aux=assembly('aux-power','辅助电源',[-.60,.40,.52],'control','独立辅助电源外壳与接线端，功能与参数以本车型图纸为准。');
 const dcdc=assembly('dcdc','车载稳压电源',[.60,.28,-.48],'power','独立48V稳压电源。#19标500V→48V；#20/#26 PDF23标AC600V→DC48V 1500W，保留资料差异，不宣称实车输入额定值已核定。壳体与坐标为示意。');
 const io=variant==='old'?assembly('io-board','车辆主控、板卡与端子组件',[.65,.64,.65],'control','照片中主控/板卡与插接件，独立于SEW储能PLC；板号与每根信号尚未实测映射。'):control;
 const fuses=variant==='old'?assembly('fuse-panel','熔断器安装板',[.65,.40,.42],'control','照片01/03所见双层熔断器座与底板；不臆测遮挡编号和完整数量。'):control;
 const auxiliary=variant==='old'?assembly('auxiliary-unit','竖置有筋设备（身份待核）',[-.60,.38,-.55],'control','照片05蓝色竖置设备，按外形辨识，不擅自认作驱动器或第二管理器。'):control;
 // Schematic zones, not measured mounting coordinates. Keep the side electrical
 // bays clear of the central lift and drive motors.
 box(control,[.18,.012,.24],[-.470,.25,0],'dark','controller-shelf');
 if(variant==='new')box(control,[.32,.012,.13],[.39,.28,.23],'dark','relay-shelf');
 const rearShelfX=-.387,rearShelfY=variant==='old'?.241:.255,rearShelfZ=.230;
 for(const side of [-1,1])box(control,[.142,.012,.13],[rearShelfX,rearShelfY,side*rearShelfZ],'dark','rear-equipment-shelf');
 for(const z of [-.115,.115])box(control,[.025,.141,.018],[-.505,.1735,z],'steel','controller-shelf-leg');
 if(variant==='new'){
  for(const z of [-.300,.300])box(control,[.62,.014,.012],[-.075,.307,z],'dark','cable-duct');
  for(const x of [-.548,-.44])for(const z of [-.065,.065])box(control,[.018,.010,.018],[x,.261,z],'black');
 }
 if(variant==='old')box(control,[.14,.005,.12],[rearShelfX,rearShelfY+.0085,rearShelfZ],'black');
 if(variant==='old'){
  // The detached nameplate photo establishes the unit, not its coordinates.
  // Keep it inboard of the side cards, clear of the transverse power shelf.
  box(plc,[.34,.060,.115],[-.266,.302,0],'red','plc-housing');
  box(plc,[.33,.008,.12],[-.266,.268,0],'dark','plc-base');
  box(plc,[.15,.001,.045],[-.32,.333,0],'alloy','plc-nameplate');
  for(const x of [-.39,-.30,-.18])box(plc,[.030,.020,.018],[x,.294,.065],'black','plc-connector');
  box(control,[.30,.008,.12],[-.245,.260,0],'plate','plc-carrier');
  // Elevated rear controller bridge; its legs stay behind the scissor arms.
  for(const x of [-.548,-.405]){
   box(control,[.020,.008,.30],[x,.260,0],'dark','plc-support-crossbar');
   const base=x<-.445?.103:.094;
   for(const z of [-.145,.145])box(control,[.010,.256-base,.010],[x,(.256+base)/2,z],'steel','plc-support-leg');
  }
  for(const z of [-.085,.085])box(control,[.018,.020,.016],[-.548,.274,z],'steel','rear-shelf-riser');
 }else{
  box(plc,[.17,.072,.17],[-.480,.302,0],'alloy','controller-housing');
  for(let i=0;i<12;i++)box(plc,[.007,.030,.165],[-.554+i*.0135,.353,0],'alloy');
 }
 // Photos 01/02/04. Outward-facing banks sit on the side rails above
 // the wheel. Positions and visible counts are illustrative.
 if(variant==='old'){
  for(const sign of [-1,1]){
   const cx=sign===1?-.133:.012;
   box(control,[.36,.009,.110],[cx,.2895,sign*.235],'rim','relay-shelf');
   box(relays,[.304,.048,.008],[cx,.322,sign*.246],'steel','relay-din-rail');
   for(let i=0;i<12;i++){
    const x=cx+(i-5.5)*.025;
    box(relays,[.021,.047,.035],[x,.3215,sign*.2675],'dark','relay-housing');
    box(relays,[.020,.033,.012],[x,.324,sign*.291],'clear','relay-clear-cap');
    box(relays,[.012,.018,.003],[x,.324,sign*.2865],'steel','relay-armature');
    for(const y of [.299,.347])box(relays,[.014,.006,.008],[x,y,sign*.285],'blue','relay-terminal');
   }
   for(const x of [cx-.14,cx+.14])box(relays,[.017,.004,.048],[x,.296,sign*.260],'dark','rail-clip');
   box(control,[.410,.013,.020],[cx,.2865,sign*.302],'dark','cable-duct');
   for(let i=0;i<4;i++){
    const z=sign*(.302+i*.005);
    bundle(control,[[cx-.165,.335,z],[cx-.14,.304,z],[cx-.05,.298,z],[cx+.14,.298,z],[cx+.18,.325,z]],i%2?0xb74948:0x3d6d9d,.0021).name='relay-loom';
   }
  }
 }else{
  box(relays,[.30,.010,.014],[.39,.291,.23],'steel','relay-din-rail');
  for(let i=0;i<5;i++){
   const x=.25+i*.055;
   box(relays,[.037,.045,.055],[x,.314,.23],'dark','relay-housing');
   box(relays,[.031,.014,.048],[x,.3435,.23],'clear','relay-clear-cap');
   for(const z of [.201,.259])box(relays,[.012,.010,.009],[x,.300,z],'blue','relay-terminal');
  }
 }
 box(dcdc,[.202,.012,.13],[.43,.108,-.23],'dark','dcdc-tray');
 box(dcdc,[.21,.066,.115],[.43,.147,-.23],'alloy','dcdc-housing');
 for(let i=0;i<9;i++)box(dcdc,[.012,.016,.11],[.34+i*.0225,.188,-.23],'steel','dcdc-fin');
 box(dcdc,[.014,.035,.080],[.542,.164,-.23],'green','dcdc-terminals');
 for(const child of dcdc.children)child.position.y+=.065;
 for(const x of [.43,.53])box(dcdc,[.012,.073,.094],[x,.1305,-.221],'dark','dcdc-tray-support');
 if(variant==='old'){
  // Training slide 8 and photo 01, operator end at image left (-Z view).
  // The twin card cages sit beyond the wheel toward the scanner.
  box(io,[.266,.006,.120],[-.301,.302,-.236],'rim','io-upper-tray');
  for(const x of [-.418,-.340])box(control,[.012,.052,.014],[x,.273,-.277],'steel','io-tray-standoff');
  for(const x of [-.360,-.235]){
   for(const dx of [-.048,.048])for(const z of [-.196,-.274])cylinder(io,.004,.013,[x+dx,.3115,z],'gold').name='pcb-standoff';
   box(io,[.110,.003,.095],[x,.3195,-.236],'green','io-pcb');
   for(let i=0;i<4;i++)box(io,[.016,.012,.018],[x-.035+i*.024,.327,-.227],i%2?'black':'alloy','pcb-component');
   for(const dx of [-.027,.027]){
    box(io,[.046,.017,.027],[x+dx,.3295,-.273],'white','io-plug');
    for(let i=0;i<5;i++)box(io,[.003,.008,.002],[x+dx-.016+i*.008,.330,-.287],'plate','io-pin');
   }
   box(io,[.091,.018,.012],[x,.335,-.194],'green','io-terminal-strip');
   for(const dx of [-.058,.058])box(io,[.004,.044,.110],[x+dx,.327,-.236],'steel','io-cage-side');
  }
  // Photo 03 shows vertical mounting with two horizontal rows of fuses.
  box(fuses,[.176,.171,.005],[.355,.2695,-.295],'plate','fuse-mounting-panel');
  for(const x of [.279,.398])box(fuses,[.012,.090,.005],[x,.139,-.2975],'rim','fuse-panel-foot');
  for(const [y,name] of [[.231,'fuse-lower-tray'],[.313,'fuse-upper-tray']]){
   box(fuses,[.166,.064,.005],[.355,y,-.300],'steel',name);
   for(let i=0;i<6;i++){
    const x=.355+(i-2.5)*.026;
    box(fuses,[.023,.038,.021],[x,y,-.313],'dark','fuse-holder');
    box(fuses,[.022,.033,.006],[x,y,-.3265],'clear','fuse-window');
    box(fuses,[.012,.023,.001],[x,y,-.330],i===0?'red':'gold','fuse-tab');
    for(const sign of [-1,1])box(fuses,[.013,.009,.013],[x,y+sign*.023,-.312],'steel','fuse-terminal');
   }
   for(const sign of [-1,1])bundle(fuses,[[.280,y+sign*.027,-.315],[.330,y+sign*.034,-.318],[.420,y+sign*.033,-.32],[.438,y+sign*.024,-.319]],sign>0?0xb74038:0x25282a,.0025).name='fuse-loom';
  }
  // No identification is inferred from the dark shield on the opposite side.
  const shield=new THREE.Shape([[.211,.190],[.375,.190],[.375,.156],[.412,.156],[.412,.309],[.211,.309]].map(v=>new THREE.Vector2(...v)));
  mesh(control,new THREE.ExtrudeGeometry(shield,{depth:.003,bevelEnabled:false}),'plate',0,0,.326).name='front-electrical-guard';
  for(const x of [.24,.399])box(control,[.014,.096,.006],[x,.142,.326],'dark','guard-stanchion');
  for(let i=0;i<5;i++){
   const wire=bundle(control,[[.048,.307,.296],[.17,.282,.301],[.218,.192,.305],[.29,.149,.301],[.36,.169,.297-i*.005]],i%2?0xb74948:0x3d6d9d,.002);
   wire.position.y=i*.005;wire.name='guard-loom';
  }
  // Photo 05 shows the upright blue device under the rear shelf.
  box(auxiliary,[.060,.135,.052],[-.373,.1675,.264],'blue','auxiliary-finned-housing');
  box(auxiliary,[.062,.006,.056],[-.373,.097,.264],'plate','auxiliary-foot');
  for(let i=0;i<8;i++)box(auxiliary,[.004,.115,.008],[-.3975+i*.007,.168,.294],'rim','auxiliary-rib');
  for(const y of [.135,.169,.203])cylinder(auxiliary,.007,.004,[-.405,y,.264],'dark','x').name='auxiliary-socket';
  box(aux,[.14,.060,.12],[rearShelfX,rearShelfY+.041,rearShelfZ],'alloy','smps-housing');
  for(let i=0;i<5;i++)cylinder(aux,.005,.008,[rearShelfX-.055+i*.027,rearShelfY+.076,rearShelfZ],'steel','y');
 }else{
  // Separate new-car drive housings occupy the rear side shelves. Move the
  // illustrative auxiliary supply above the side motor, not through a driver.
  box(control,[.16,.008,.13],[-.248,.272,.23],'dark','smps-shelf');
  for(const x of [-.295,-.20]){
   box(control,[.01,.174,.01],[x,.181,.285],'steel','smps-support');
   box(control,[.02,.004,.02],[x,.278,.23],'black');
  }
  box(aux,[.14,.060,.12],[-.248,.310,.23],'alloy','smps-housing');
  for(let i=0;i<5;i++)cylinder(aux,.005,.008,[-.303+i*.027,.345,.23],'steel','y');
 }
 if(variant==='old'){
  box(control,[.128,.006,.105],[.138,.302,.230],'rim','terminal-rail');
  for(const side of [-1,1]){
   for(const x of [-.191,.179]){
    box(control,[.012,.191,.012],[x,.1895,side*.272],'rim','electrical-rail-stand');
    box(control,[.052,.006,.083],[x,.282,side*.249],'rim','electrical-rail-flange');
   }
  }
  box(control,[.168,.005,.096],[.12,.2965,.230],'rim','terminal-rail-extension');
  for(let i=0;i<6;i++)box(control,[.018,.042,.054],[.088+i*.020,.326,.250],'steel','terminal-block');
 }else{
  for(let i=0;i<5;i++)box(control,[.023,.024,.04],[.26+i*.052,.304,.290],'steel','terminal-block');
  for(const side of [-1,1])for(let i=0;i<4;i++)bundle(control,[[-.56,.355+i*.004,side*.285],[-.32,.35+i*.004,side*.299],[.18,.35+i*.004,side*.299],[.50,.35+i*.004,side*.285]],i===0?0xb74948:0x3d6d9d,.0022);
  bundle(control,[[-.51,.34,.08],[-.54,.36,.18],[-.52,.35,.29]],0x468a72,.004);
 }
 // ---- power conversion, pickup, coupler, supercapacitor ----
 const tpm=assembly('tpm','TPM电源变换器',[0,0,0],'wireless-power','知识#19标注TPM12B030-ENE-5A2-2及两块THM取电板；此处仅示意散热壳体，安装坐标与端子接线未由资料确认。');
 tpm.userData.sourceKnowledgeId=19;
 if(variant==='old'){
  // Photos 05/07: the finned face is vertical and spans the navigation
  // head. The small connector box sits on the same tray, not under it.
  tpm.userData.labelAnchor=[-.59,.356,-.05];
  box(tpm,[.133,.006,.488],[-.5315,.287,.018],'rim','tpm-tray');
  box(tpm,[.088,.080,.298],[-.515,.330,-.052],'alloy','tpm-housing');
  for(let i=0;i<19;i++)box(tpm,[.032,.073,.0035],[-.575,.328,-.187+i*.015],'alloy','tpm-cooling-fin');
  box(tpm,[.07,.037,.015],[-.517,.329,.1045],'dark','tpm-connectors');
  const connections=assembly('wireless-connectors','无线取电邻接连接盒',[-.60,.65,.38],'power','照片05/07银长壳邻接的独立端子盒；内部功能待核，未新增第二TPM或管理器。');
  box(connections,[.112,.043,.128],[-.526,.3115,.190],'alloy','wireless-junction-box');
  for(const z of [.158,.222]){
   box(connections,[.061,.027,.045],[-.529,.3465,z],'dark','wireless-socket');
   cylinder(connections,.013,.013,[-.566,.3465,z],'steel','x').name='wireless-cable-gland';
  }
  bundle(tpm,[[-.523,.325,.114],[-.581,.311,.117],[-.597,.303,.054],[-.597,.301,-.188],[-.564,.303,-.217]],0x25292d,.005).name='tpm-loom';
 }else{
  tpm.userData.labelAnchor=[.44,.375,-.23];
  box(tpm,[.24,.012,.15],[.44,.27,-.23],'dark','tpm-tray');
  box(tpm,[.18,.009,.10],[.44,.2805,-.23],'black');
  box(tpm,[.20,.070,.13],[.44,.32,-.23],'alloy','tpm-housing');
  for(let i=0;i<7;i++)box(tpm,[.009,.014,.14],[.350+i*.028,.362,-.23],'alloy','tpm-cooling-fin');
  box(tpm,[.016,.045,.10],[.548,.32,-.23],'dark','tpm-connectors');
 }
 const pickup=assembly('pickup','THM平板型取电板（两块）',[.03,.10,.60],'wireless-power','知识#19列出两块THM10E015取电板；示意安装于车底，从无线供电设施获取能量，不是电池。展开时移到侧前方展示底面，不代表实际拆装方向。');
 pickup.userData.sourceKnowledgeId=19;pickup.userData.labelAnchor=[.42,.048,0];
 for(const x of [-.42,.42]){box(pickup,[.24,.012,.24],[x,.028,0],'alloy','pickup-plate');box(pickup,[.215,.008,.215],[x,.019,0],'dark');cylinder(pickup,.009,.03,[x,.05,0],'dark');bundle(pickup,[[x,.062,0],[x,.07,.07],[x+.04,.07,.12]],0x252d35,.004)}
 const ekk=assembly('ekk','EKK储能管理器',[0,0,0],'wireless-power','EKK管理器就是MOVI-DPS Energy Interface，独立于EKS超级电容。新补照片确认EKK-A-D500-I06-500-0-0/E12的黑色平盖、银色箱体、两端红色端盖、四只圆形接口及三只大矩形插接件；不把盖板画成顶置散热齿。端口编号按照片辨识，接线功能仍按图纸核对；托架、坐标和尺寸为示意。');
 ekk.userData.sourceKnowledgeId=19;ekk.userData.labelAnchor=[.49,.265,.23];
 box(ekk,[.272,.012,.13],[.465,.173,.23],'dark','ekk-tray');
 for(const x of [.43,.59])box(ekk,[.012,.073,.11],[x,.1305,.23],'dark','ekk-tray-support');
 if(variant==='old'){
  box(ekk,[.255,.078,.10],[.46,.218,.23],'alloy','ekk-housing');
  box(ekk,[.253,.005,.111],[.46,.2595,.23],'black','ekk-flat-lid');
  for(const x of [.325,.595]){
   box(ekk,[.014,.094,.112],[x,.226,.23],'red','ekk-red-end-cover');
   for(const y of [.187,.207,.247,.267])box(ekk,[.026,.008,.124],[x,y,.23],'red','ekk-end-flange');
  }
  for(const x of [.35,.57])for(const z of [.187,.273])cylinder(ekk,.003,.002,[x,.263,z],'steel').name='ekk-lid-screw';
  box(ekk,[.135,.001,.052],[.474,.263,.23],'white','ekk-port-diagram');
  const signalPorts=[['X5221',.350,.242],['X5111',.386,.242],['X4102',.350,.202],['X4101',.386,.202]];
  for(const [id,x,y]of signalPorts){
   cylinder(ekk,.008,.009,[x,y,.2845],'steel','z').name='ekk-signal-port';
   const insert=cylinder(ekk,.0055,.003,[x,y,.291],'black','z');insert.name='ekk-signal-insert';insert.userData.connector=id;
  }
  for(const [id,x,w]of [['X2381',.435,.033],['X2361',.490,.033],['X1501',.550,.040]]){
   const shell=box(ekk,[w,.045,.024],[x,.222,.292],'steel','ekk-power-connector');shell.userData.connector=id;
   box(ekk,[w-.006,.036,.020],[x,.222,.313],'black','ekk-power-plug');
   for(const dx of [-1,1])box(ekk,[.003,.039,.011],[x+dx*(w/2+.0015),.222,.300],'steel','ekk-connector-latch');
  }
  Object.assign(ekk.userData,{photoReference:'site-20261113-ekk',connectorIds:['X5221','X5111','X4102','X4101','X2381','X2361','X1501'],placement:'illustrative'});
 }else{
  box(ekk,[.16,.060,.10],[.52,.209,.23],'alloy','ekk-housing');
  box(ekk,[.016,.100,.112],[.606,.220,.23],'red','ekk-red-end-cover');
  for(let i=0;i<3;i++)cylinder(ekk,.008,.014,[.475+i*.045,.229,.286],'dark','z').name='ekk-connector';
 }
 const capacitor=assembly('supercapacitor','EKS超级电容单元',[0,0,0],'wireless-power','老车EKS138A系列超级电容，与EKK管理器分别建模。新增照片显示三段封装、黑色端盖、灰色带菱形孔护板、连接耳和端部插接件，不能简化为裸电芯或车尾小盒。安装在车内前段内侧、剪叉前端下方，侧面电气件之后；实际尺寸、孔数和安装坐标未测量。新车只以自身电路确认储能功能，外壳仍为示意。');
 capacitor.userData.sourceKnowledgeId=19;capacitor.userData.labelAnchor=[-.505,.225,0];
 if(variant==='old'){
  capacitor.userData.labelAnchor=[.50,.31,0];
  Object.assign(capacitor.userData,{photoReference:'site-20261113-eks-and-installed-location',visiblePackSections:3,placement:'photo-relative-position-dimensions-illustrative'});
  box(capacitor,[.210,.017,.164],[.504,.1025,0],'dark','capacitor-tray');
  for(const x of [.436,.504,.572]){
   // Three sealed cassettes form ONE selectable EKS assembly. The perforated
   // protective skin is separate from the dark sealed body behind the holes.
   box(capacitor,[.062,.194,.144],[x,.208,0],'dark','capacitor-enclosure');
   const panel=new THREE.Shape();panel.moveTo(-.027,-.097);panel.lineTo(.027,-.097);
   for(let i=0;i<5;i++)panel.quadraticCurveTo(.035,-.097+(i+.5)*.0388,.027,-.097+(i+1)*.0388);
   panel.lineTo(-.027,.097);
   for(let i=0;i<5;i++)panel.quadraticCurveTo(-.035,.097-(i+.5)*.0388,-.027,.097-(i+1)*.0388);
   panel.closePath();
   for(const y of [-.065,-.022,.022,.065])for(const dx of [-.016,.016]){
    const h=new THREE.Path();h.moveTo(dx-.007,y);h.lineTo(dx,y+.009);h.lineTo(dx+.007,y);h.lineTo(dx,y-.009);h.closePath();panel.holes.push(h);
   }
   mesh(capacitor,new THREE.ExtrudeGeometry(panel,{depth:.002,bevelEnabled:false,curveSegments:8}),'alloy',x,.208,.074).name='capacitor-perforated-side';
   box(capacitor,[.062,.194,.002],[x,.208,-.075],'black','capacitor-installed-side');
   box(capacitor,[.065,.008,.152],[x,.309,0],'black','capacitor-end-cap');
   for(const z of [-.069,.069])cylinder(capacitor,.003,.004,[x,.314,z],'steel').name='capacitor-cap-screw';
   const lug=box(capacitor,[.018,.030,.004],[x+.024,.270,.080],'alloy','capacitor-mounting-ear');
   for(const y of [.261,.279])cylinder(capacitor,.003,.003,[lug.position.x,y,.084],'dark','z').name='capacitor-ear-bolt';
  }
  for(const z of [-.036,.036]){
   cylinder(capacitor,.009,.018,[.436,.323,z],'steel').name='capacitor-connector';
   cylinder(capacitor,.008,.020,[.436,.338,z],'black').name='capacitor-plug';
   bundle(capacitor,[[.436,.347,z],[.419,.359,z],[.390,.357,z*1.8],[.378,.34,z*2.5]],0x282c31,.0035).name='capacitor-fixed-lead';
  }
  cylinder(capacitor,.009,.010,[.431,.270,-.082],'steel','z').name='capacitor-monitor-connector';
  box(capacitor,[.031,.013,.001],[.463,.270,-.077],'white','capacitor-xs221-marker');
 }else{
 // The illustrative new-car casing sits in the common shelf relief.
 const capacitorX=-.430;
 box(capacitor,[.166,.014,.16],[capacitorX,.104,0],'dark','capacitor-tray');
 box(capacitor,[.15,.090,.15],[capacitorX,.157,0],'dark','capacitor-enclosure');
 for(const offset of [-.079,.079])box(capacitor,[.008,.105,.16],[capacitorX+offset,.1635,0],'alloy','capacitor-end-plate');
 for(const z of [-.078,.078])box(capacitor,[.15,.105,.004],[capacitorX,.1635,z],'alloy','capacitor-side-panel');
 const eksTop=flat(capacitor,.166,.16,.002,.216,'alloy',.003);eksTop.position.x=capacitorX;eksTop.name='capacitor-lid';
 box(capacitor,[.025,.028,.035],[capacitorX,.185,.098],'black','capacitor-connector');
 bundle(capacitor,[[capacitorX,.185,.115],[-.440,.23,.125],[-.488,.24,.15]],0x282c31,.004).name='capacitor-fixed-lead';
 }

 // ---- navigation radar (rear centre recess) and one TIM per end ----
 const navigation=assembly('navigation','导航扫描头',[-.90,.28,0],'safety','导航头与前后TIM分别选择/展开；安装位置按对应车型证据示意，不能作安全标定。');
 const timFront=assembly('tim-front','前端TIM避障组件',[.88,.18,-.54],'safety','前端右下侧的TIM避障传感器。');
 const timRear=assembly('tim-rear','后端TIM避障组件',[-.88,.18,.54],'safety','后端右下侧的TIM避障传感器。');
 const sensors=assembly('sensors','导航雷达与TIM避障组件',[0,0,0],'body-without-covers','按rear与rear-recess近照把导航雷达置于无屏端横向中部的**空槽**：上下端梁之间只有黑上盖+红色透明扫描头，周围为空，没有黑色填充壳或亮红假墙；槽顶/底为红台阶面，深色背/侧壁，内部电器收在槽后、不得外露；不偏置到角部，也不放在平台顶面。前后各1只TIM避障组件，位于面对该端右下角（front=-Z、rear=+Z，相反Z侧），蓝黑外壳、黑色圆柱朝下，并与导航雷达分开命名。器件安装坐标与扫描范围未按实车标定，不能用于标定或安全验收。');
 {
  // The slot is empty in the photos: only the scanner sits between the beams.
  box(sensors,[.070,.010,.110],[-.600,.195,0],'dark','navigation-bracket');
  // The rear hood aperture stays through-drilled. The stationary sensor
  // carrier behind it screens the electronics without spanning the slot.
  box(sensors,[.003,.094,.114],[-.5635,.214,0],'dark','navigation-mount-back');
  box(sensors,[.003,.023,.110],[-.5725,.2725,0],'dark','navigation-mount-header');
  box(sensors,[.009,.003,.110],[-.5695,.2595,0],'dark','navigation-mount-fold');
  box(sensors,[.009,.003,.110],[-.5695,.1665,0],'dark','navigation-mount-foot');
  for(const side of [-1,1])box(sensors,[.009,.094,.002],[-.5695,.214,side*.056],'dark','navigation-mount-return');
  cylinder(sensors,.036,.010,[-.625,.191,0],'black');
  const navWindow=cylinder(sensors,.034,.070,[-.625,.228,0],'navWindow');navWindow.name='navigation-scan-window';
  cylinder(sensors,.030,.056,[-.625,.228,0],'dark').name='navigation-scan-head';
  cylinder(sensors,.042,.014,[-.625,.262,0],'black').name='navigation-scan-cap';
  // The blue base sits inside the lower beam, below the red window.
  box(navigation,[.052,.022,.100],[-.602,.114,0],'blue','navigation-base');
  box(navigation,[.052,.040,.100],[-.602,.145,0],'rubber','navigation-base-cover');
  box(navigation,[.038,.019,.064],[-.608,.1765,0],'dark','navigation-neck');
  // Exactly one TIM per end, at the lower-right corner seen from that end:
  // front end (viewed at +X) is -Z, rear end (viewed at -X) is +Z.
  for(const [prefix,x,side]of [['tim-front',.55,-1],['tim-rear',-.55,1]]){
   // Fit a bezel around the real black TIM face rather than a blind cover.
   for(const edge of [-1,1]){
    box(sensors,[.060,.006,.003],[x,.139+edge*.014,side*.3465],'black','sensor-window-gasket');
    box(sensors,[.0085,.022,.003],[x+edge*.02575,.139,side*.3465],'black','sensor-window-gasket');
   }
   box(sensors,[.046,.030,.026],[x,.132,side*.335],'blue',prefix+'-housing');
   box(sensors,[.043,.022,.002],[x,.139,side*.349],'black',prefix+'-face');
   box(sensors,[.046,.018,.030],[x,.113,side*.331],'black',prefix+'-base');
   cylinder(sensors,.016,.052,[x,.086,side*.331],'black','y').name=prefix+'-cylinder';
  }
  for(let i=0;i<3;i++)bundle(sensors,[[-.560,.20,-.03+i*.005],[-.552,.230,-.09+i*.005],[-.54,.24,-.12+i*.005]],i===0?0x252d35:0x3d6d9d,.002);
 }

 // Reparent components into direct root assemblies; mounts and fixed loom
 // deliberately stay in the nonempty compatibility sensors group.
 for(const child of [...sensors.children]){
  if(child.name.startsWith('tim-front'))timFront.add(child);
  else if(child.name.startsWith('tim-rear'))timRear.add(child);
  else if(child.geometry?.type==='CylinderGeometry'&&child.position.x<-.62&&child.position.y>.18)navigation.add(child);
 }
 sensors.userData.label='传感器支架与固定线束';
 for(const side of [-1,1]){
  // The bracket is fixed inboard of the shell return. Its arm passes above
  // the return and meets the inside face of the sensor at the side aperture.
  box(sensors,[.034,.012,.054],[-side*.425,.100,side*.297],'steel','tim-fixed-foot');
  box(sensors,[.128,.008,.032],[-side*.489,.110,side*.297],'steel','tim-fixed-arm');
  box(sensors,[.038,.037,.010],[-side*.55,.1325,side*.317],'steel','tim-fixed-bracket');
 }
 root.userData.referenceKnowledgeIds=[17,19,20,21,36];
 if(variant==='new'){
  root.userData.referenceKnowledgeIds=[19,21,26];
  root.userData.confirmedNewElectricalFeatures=['A5/A6-Kinco-drive-circuits','Y1/Y2-separate-drive-brake-circuits','A7-lift-servo-circuit'];
  root.userData.variantComparisonNote='列出的是#26确认的新车电气组成，不据此断言抱闸/顶升等功能只在新车存在，也不代表老新机械安装差异。';
  root.userData.newMechanicalAssemblyAvailable=false;
  control.userData.sourceKnowledgeIds=[21,26];
  control.userData.description='新车电路#26列出左右驱动器A5/A6及顶升伺服驱动器A7。A5/A6单列显示，A7放在本电气组。器件外形和安装位置为示意。';
  for(const sensor of [timFront,timRear])sensor.userData.sourcePdfPages=[18];
  // The new-car PDF has three cover/index pages: PDF pages 12/13/14
  // correspond to printed electrical sheets 9/10/11 of 25, respectively.
  for(const [id,label,z,ref,driveId,motorRef,encoderRef,brakeRef] of [
   ['kinco-left','步科左驱动器 A5',.245,'A5','drive-left','M9','E1','Y1'],
   ['kinco-right','步科右驱动器 A6',-.245,'A6','drive-right','M10','E2','Y2']
  ]){
   const driver=assembly(id,label,[0,0,0],'new-drive-circuit','新车电路#26的PDF第12页（图纸9/25）列出左右驱动器A5/A6与X1—X5接口，第13页（10/25）列出独立抱闸回路。壳体、接口排布和后侧安装位置只作电气组成示意，未取得新车机械总装图。');
   // Stay forward of the sloped hood return at X = -445 mm.
   const driverX=-.386;
   Object.assign(driver.userData,{sourceKnowledgeId:26,sourcePdfPages:[12,13],sourceSheetNumbers:[9,10],deviceReference:ref,motorReference:motorRef,encoderReference:encoderRef,brakeReference:brakeRef,placement:'illustrative',labelAnchor:[driverX,.404,z]});
   for(const offset of [-.035,.035])box(driver,[.02,.009,.02],[driverX+offset,rearShelfY+.0105,z],'black','kinco-mount-foot');
   box(driver,[.11,.12,.085],[driverX,rearShelfY+.075,z],'blue','kinco-drive-housing');
   for(let i=0;i<5;i++){
    const port=box(driver,[.013,.018,.016],[driverX-.042+i*.021,rearShelfY+.144,z],'green','kinco-port-X'+(i+1));
    port.userData={sourceKnowledgeId:26,connectorReference:'X'+(i+1),placement:'illustrative'};
    box(driver,[.006,.075,.09],[driverX-.04+i*.018,rearShelfY+.095,z],'steel','kinco-fin');
   }
   const drive=parts.find(part=>part.name===driveId);
   Object.assign(drive.userData,{sourceKnowledgeIds:[21,26],electricalKnowledgeId:26,sourcePdfPages:[12,13],motorReference:motorRef,encoderReference:encoderRef,brakeReference:brakeRef});
   drive.userData.description+=' 新车电路对应'+motorRef+'电机、'+encoderRef+'增量编码器和'+brakeRef+'抱闸；附加标识环只用于辨识抱闸回路，不代表已确认机械安装形式。';
   const collar=cylinder(drive,.034,.014,[-.323,.212,z>0?.183:-.183],'dark','x');collar.name='drive-brake-collar';
   collar.userData={sourceKnowledgeId:26,deviceReference:brakeRef,geometryEvidence:'circuit-symbol-only',placement:'illustrative'};
  }
  // A7 stays within the existing control part: no new public part ID or
  // interaction contract is needed to represent the third servo circuit.
  box(control,[.13,.01,.08],[.52,.267,.12],'dark','kinco-lift-shelf');
  for(const x of [.48,.56]){
   box(control,[.012,.168,.012],[x,.183,.13],'steel','kinco-lift-support');
   box(control,[.018,.003,.018],[x,.2735,.12],'black');
  }
  const liftDriver=box(control,[.105,.08,.07],[.52,.315,.12],'blue','kinco-lift-housing');
  liftDriver.userData={sourceKnowledgeId:26,sourcePdfPages:[14],sourceSheetNumbers:[11],deviceReference:'A7',placement:'illustrative'};
  for(let i=0;i<4;i++)box(control,[.008,.014,.075],[.48+i*.026,.362,.12],'steel');
  for(const [i,ref] of ['X3','X4','X5'].entries()){
   const port=box(control,[.012,.016,.018],[.48+i*.04,.377,.12],'green','kinco-lift-port-'+ref);
   port.userData={sourceKnowledgeId:26,connectorReference:ref,placement:'illustrative'};
  }
  // PDF p23 (sheet 20/25) confirms the same power-component families, not
  // their exact SKUs, block count or mechanical layout on the new vehicle.
  for(const part of [tpm,pickup,ekk,capacitor])Object.assign(part.userData,{sourceKnowledgeId:26,referenceKnowledgeIds:[19,26],sourcePdfPages:[23],sourceSheetNumbers:[20],placement:'illustrative'});
  tpm.userData.description='新车电路#26的PDF第23页（图纸20/25）列出TPM变换器；外壳沿用知识#19的器件辨识示意，不据此断言新车具体型号、尺寸、位置或端子接线。';
  pickup.userData.description='新车电路#26的PDF第23页（图纸20/25）列出两块THM取电板；外形及车底位置为示意，不是电池。展开移到侧前方只为展示底面，不代表实际拆装方向。';
  pickup.userData.sourceComponentCount=2;
  ekk.userData.description='新车电路#26的PDF第23页（图纸20/25）列出EKK耦合器；外壳、托架、插口和位置沿用辨识示意，不能据此确认型号、安装或接线。';
  capacitor.userData.description='新车电路#26的PDF第23页（图纸20/25）列出EKV储能模块，属于超级电容而非电池。界面按用户认件称EKS，组合级图纸仍保留EKV字样；整体封装示意不代表新车型号、内部电芯数量及实际布线。';
 }
 // Joint seals leave with their respective end hoods in the open view.
 for(const edge of [...chassis.children]){
  if(edge.name==='front-joint-seal')panel.add(edge);
  if(edge.name.startsWith('rear-joint-')||edge.name==='rear-shoulder-joint')rear.add(edge);
 }
 root.userData.frontShellEvidence='用户确认新老两车共用外壳。作为同一机械外观，深包端罩、圆弧和凹口沿用实拍比例。';
 root.userData.rearShellEvidence='后端左右凹进，正中留导航扫描口，TIM装在下部侧角并由车内支架固定。前后各一只。';
 if(variant==='old')root.userData.storageEvidence='用户认件：EKS为超级电容、EKK为独立管理器。三段EKS和EKK接口按老车照片，安装位置为示意。';
 root.userData.mechanicalCorrections=['fixed-side-separated-harness','inboard-gearbox-with-shafts','exposed-spring-working-coils','caster-crossmember-relief'];
 const systemMembers={control:['control','plc','relay-bank','fuse-panel','io-board','aux-power','auxiliary-unit'],power:['tpm','pickup','ekk','supercapacitor','wireless-connectors','dcdc'],safety:['sensors','navigation','tim-front','tim-rear']};
 for(const part of parts){
  const system=Object.keys(systemMembers).find(key=>systemMembers[key].includes(part.name));
  if(system)Object.assign(part.userData,{systemId:system,system,placement:'illustrative',evidenceBoundary:variant==='old'?'site-photos-20261112-and-own-wiring':'own-wiring-26-no-old-photo-identity'});
 }
 control.userData.label='电气安装托架与主干';control.userData.explodeOffset=[-.48,.42,-.30];
 sensors.userData.explodeOffset=[-.70,.34,-.72];
 for(const p of [control,sensors])p.userData.presentationOffset=[...p.userData.explodeOffset];
 if(variant==='new')for(const p of [plc,relays,aux,dcdc,navigation,timFront,timRear])Object.assign(p.userData,{sourceKnowledgeId:26,sourceKnowledgeIds:[26],geometryEvidence:'illustrative-not-old-photo-identity'});
 root.updateMatrixWorld(true);
 return {root,parts,materials};
}
