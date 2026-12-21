import * as THREE from 'three'

// Static assembly illustrations: knowledge #13/#14, electrical #25/#24.
// x = vehicle length / forward, y = up, z = width; units are metres.
// Only the overall envelope is dimension-constrained. Profiles, chain pitch,
// wall thicknesses, fasteners and internal positions are illustrative, not CAD.
// No motion simulation, detailed wiring or off-vehicle charging equipment.
export function buildForkliftAgvModel(family){
 if(!['counterweight','flipping'].includes(family))throw Error('Unknown AGV family')
 const flip=family==='flipping',root=new THREE.Group(),parts=[]
 const manual=flip?13:14,electrical=flip?25:24
 const rear=-1.3,tip=flip?1.402:1.657,halfWidth=flip?.642:.521,mx=.2
 const reference=name=>`knowledge #${manual}: ${manual}-${name}.png`
 root.name=family+'-agv';root.userData={family,sourceKnowledgeId:manual,electricalKnowledgeId:electrical,bodyEnvelopeMm:flip?[2702,1284,2111]:[2957,1042,2114],overallEnvelopeMm:flip?[2702,1284,2111]:[2957,1042,2114],envelopeNote:'Modelled overall bounding box equals the documented drawing envelope within 1 mm on all three axes; local profiles, mounting points and clearances remain illustrative.',purpose:'structural-illustration',internalPlacement:'illustrative',coordinateSystem:'x-forward,y-up,z-width; metres',geometryAccuracy:'illustrative; overall envelope only, not measured mounting coordinates',pose:'static illustrative assembly; no kinematic or clearance validation',sourceReferences:[reference('image1'),reference('image2'),reference('image6'),reference('image7'),reference('image8'),reference('image9'),`knowledge #${electrical}: main circuit, pump control, battery power management`],dimensionNote:flip?'Original handoff mistakenly recorded H=2114 mm; corrected to H=2111 mm from #13 parameter text and dimension drawing. This is a source-record correction, not a user-requested dimension.':'Overall envelope from #14 dimension drawing; local profiles are illustrative.'}
 root.userData.dimensionScope='Vehicle only: rear safety bumper to fork tip, outer vehicle sides, ground to scanner cap. Off-vehicle charger shown beside the source drawings is excluded.'
 root.userData.envelopeMethod='Dimension-constrained local coordinates; no whole-vehicle or wheel scaling. Envelope agreement does not imply local CAD accuracy.'
 root.userData.geometryRevision='forklift-mechanical-20261212'
 root.userData.mechanicalReference={trainingSlides:flip?[5,17,18,19,20]:[5,12,13,14,15],model:flip?'9618-02-FZ':'9618-02-ZY',ratedLoadKg:1200,vehicleMassKg:flip?2500:2000,liftHeightMm:flip?500:1500,scope:'training data for the illustrated type, not a calibrated stroke'}
 const materials=Object.fromEntries(Object.entries({red:0xc83132,dark:0x292e33,steel:0x9da8b0,rubber:0x181d22,green:0x397b48,gold:0xb4984a,blue:0x287ba9,screen:0x266185,orange:0xdb7c23,lcd:0xb3c962,tail:0x812131,graphite:0x45494f,white:0xd8e1e7}).map(([k,color])=>[k,new THREE.MeshStandardMaterial({color,metalness:k==='rubber'?.02:.42,roughness:k==='rubber'?.9:.43})]))
 materials.lcd.emissive.setHex(0x344411)
 function group(id,label,description,offset){
  const g=new THREE.Group();g.name=id
  const electric=['battery','control','charging','operator-panel','sensors','steering-drive','pump'].includes(id)
  g.userData={label,description,partId:id,sourceKnowledgeId:manual,presentationOffset:offset,placement:'illustrative',detailAccuracy:'illustrative geometry; not measured installation coordinates',sourceReferences:[reference('image1'),reference(id==='clamp'||id==='rotation'||id==='side-plates'?'image7':id==='operator-panel'?'image8':'image6'),...(electric?[`knowledge #${electrical}: circuit and functional references; not a spatial wiring map`]:[])]}
  root.add(g);parts.push(g);return g
 }
 function mesh(g,geometry,pos,mat,name){const m=new THREE.Mesh(geometry,materials[mat]);m.position.set(...pos);m.name=name||`${g.name}-${g.children.length+1}`;g.add(m);return m}
 const boxes=new Map(),cylinders=new Map()
 function box(g,size,pos,mat='dark',name){
  const key=size.join(',');if(!boxes.has(key))boxes.set(key,new THREE.BoxGeometry(...size));
  return mesh(g,boxes.get(key),pos,mat,name)
 }
 function cyl(g,r,h,pos,mat='steel',axis='y',name){
  const key=`${r},${h}`;if(!cylinders.has(key))cylinders.set(key,new THREE.CylinderGeometry(r,r,h,24));
  const m=mesh(g,cylinders.get(key),pos,mat,name);if(axis==='z')m.rotation.x=Math.PI/2;if(axis==='x')m.rotation.z=Math.PI/2;return m
 }
 function beam(g,a,b,r=.02,mat='steel',name){const from=new THREE.Vector3(...a),to=new THREE.Vector3(...b),m=cyl(g,r,from.distanceTo(to),from.clone().add(to).multiplyScalar(.5).toArray(),mat,'y',name);m.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),to.sub(from).normalize());return m}
 // Extruded side profiles leave the service bay hollow, rather than filling it.
 function profile(g,points,z,depth,mat,name){const s=new THREE.Shape();points.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return mesh(g,new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:false,steps:1}),[0,0,z],mat,name)}
 // A rounded plate on the -X operator face, with local Z across its width.
 function fascia(g,x,y,z,w,h,depth,r,mat,name){
  const s=new THREE.Shape(),a=w/2,b=h/2
  s.moveTo(-a+r,-b);s.lineTo(a-r,-b);s.quadraticCurveTo(a,-b,a,-b+r)
  s.lineTo(a,b-r);s.quadraticCurveTo(a,b,a-r,b);s.lineTo(-a+r,b)
  s.quadraticCurveTo(-a,b,-a,b-r);s.lineTo(-a,-b+r);s.quadraticCurveTo(-a,-b,-a+r,-b);s.closePath()
  const geo=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:false,curveSegments:5}).rotateY(-Math.PI/2).translate(depth/2,0,0)
  return mesh(g,geo,[x,y,z],mat,name)
 }
 function tube(g,points,r=.009,mat='rubber',name){const curve=new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));return mesh(g,new THREE.TubeGeometry(curve,24,r,8,false),[0,0,0],mat,name)}
 function ring(g,r,t,pos,mat='steel',axis='x',name){const m=mesh(g,new THREE.TorusGeometry(r,t,8,32),pos,mat,name);if(axis==='x')m.rotation.y=Math.PI/2;if(axis==='y')m.rotation.x=Math.PI/2;return m}
 function hydraulic(g,a,b,bodyRadius=.035,bodyRatio=.65,name='hydraulic-cylinder'){
  const start=new THREE.Vector3(...a),end=new THREE.Vector3(...b),join=start.clone().lerp(end,bodyRatio)
  beam(g,a,join.toArray(),bodyRadius,'steel',`${name}-barrel`);beam(g,join.toArray(),b,bodyRadius*.45,'steel',`${name}-rod`)
  for(const [i,p] of [a,b].entries())cyl(g,bodyRadius*1.2,.045,p,'dark','z',`${name}-eye-${i}`)
 }
 function wheel(g,x,y,z,r,width,name){cyl(g,r,width,[x,y,z],'rubber','z',`${name}-tread`);for(const side of [-1,1])cyl(g,r*.57,.008,[x,y,z+side*(width/2+.004)],'gold','z',`${name}-hub-${side}`)}
 const chassis=group('chassis','底盘与车架','承载车体、门架和行走机构，把货物载荷传递到各车轮。',[0,0,0])
 chassis.userData.fixed=true
 box(chassis,[1.08,.055,.72],[-.285,.155,0],'dark','frame-floor-tray')
 for(const z of [-.5,.5]){
  box(chassis,[1.09,.085,.042],[-.485,.135,z],'dark',`frame-side-sill-${z}`)
  box(chassis,[1.27,.075,.045],[-.42,.255,z*.9],'red')
 }
 // Floor and low crossmembers stop before the rear drive / front roller bays.
 for(const x of [-.80,-.52,0])box(chassis,[.065,.09,.72],[x,.21,0],'dark','frame-crossmember')
 // The pan wraps around the traction tyre. The caster and its fork stay
 // below a separate swivel pocket, clear of the fixed spring mounting.
 for(const [x0,x1,z0,z1] of [
  [-1.22,-1.20,-.39,.39],[-1.20,-.85,-.39,-.246],[-1.20,-.85,-.034,.266],
  [-1.20,-1.102,.266,.39],[-.978,-.85,.266,.39],[-.85,-.825,-.39,.39]
 ])box(chassis,[x1-x0,.012,z1-z0],[(x0+x1)/2,.166,(z0+z1)/2],'dark','rear-bay-pan')
 for(const side of [-1,1]){
  box(chassis,[.35,.17,.006],[-1.025,.245,-.14+side*.109],'dark','traction-well-side')
  box(chassis,[.006,.17,.212],[-1.025+side*.178,.245,-.14],'dark','traction-well-end')
  box(chassis,[.009,.018,.124],[-1.04+side*.0575,.168,.328],'dark','swivel-pocket')
  box(chassis,[.106,.018,.008],[-1.04,.168,.33+side*.060],'dark','swivel-pocket')
  box(chassis,[.89,.013,.119],[-.38,.171,side*.4195],'dark','side-floor-wing')
  box(chassis,[.195,.013,.089],[-.9225,.171,side*.4345],'dark','rear-sill-join')
  box(chassis,[1.085,.055,.020],[-.4775,.205,side*.475],'red','lower-side-apron')
 }
 box(chassis,[.35,.004,.212],[-1.025,.332,-.14],'dark','traction-well-cap')
 tube(chassis,[[-1.03,.095,-.5],[-1.23,.095,-.36],[rear+.02,.095,0],[-1.23,.095,.36],[-1.03,.095,.5]],.02,'rubber','rounded-rear-safety-bumper')
 const hood=group('hood','后部机罩与配重','保护车内电气及液压部件；后部配重用于平衡前方货物。',[-.85,.3,0])
 // Rear casting / skirts and removable skins, not an opaque full body block.
 profile(hood,[[-1.26,.16],[-1.24,.35],[-1.20,.35],[-1.22,.16]],-.43,.86,'red','rear-low-counterweight-casting')
 for(const z of [-.43,.39])profile(hood,[[-1.22,.16],[-1.20,.35],[-1.02,.35],[-1.01,.16]],z,.04,'red','counterweight-side-return')
 for(const side of [-1,1]){
  const z=side>0?.471:-.489
  profile(hood,[[-1.23,.23],[-1.14,.83],[-.99,1.0],[-.40,1.0],[-.35,.23]],z,.018,'red',`rear-curved-side-skin-${side}`)
  profile(hood,[[-.37,.23],[-.37,1.0],[.15,.97],[.15,.23]],z,.018,'red',`front-side-skin-${side}`)
  // The charging side in the photographs is a red panel, not a second door.
  if(side===1){
   box(hood,[.325,.62,.012],[-.66,.59,.495],'dark','battery-door-gasket')
   box(hood,[.29,.585,.009],[-.66,.59,.5055],'graphite','battery-service-door')
   for(const y of [.34,.83])box(hood,[.025,.045,.012],[-.815,y,.507],'steel','service-door-hinge')
   box(hood,[.018,.09,.018],[-.55,.66,.511],'dark','service-door-latch')
  }
  for(const x of [-.95,-.36,.11])for(const y of [.29,.92])cyl(hood,.009,.009,[x,y,side*.51],'steel','z')
 }
 box(hood,[.56,.018,.942],[-.67,1.0,0],'red','service-bay-top-cross-skin')
 box(hood,[.374,.018,.942],[-.143,.96,0],'dark','front-bay-lid')
 // The removable engine bay has a folded step between its two lids.
 // The mast and lift hoses remain outside the return at the front.
 profile(hood,[[-.39,1.009],[-.33,.969],[-.33,.951],[-.39,.991]],-.471,.942,'red','hood-lid-step')
 box(hood,[.006,.774,.942],[.041,.5645,0],'graphite','mast-bay-bulkhead')
 for(const side of [-1,1]){
  const z=side*.465-.006
  profile(hood,[[-.410,.23],[-.410,.991],[-.39,.991],[-.33,.951],[-.33,.23]],z,.012,'rubber','hood-seam-rebate')
  profile(hood,[[-1.222,.23],[-1.193,.35],[-1.007,.35],[-1.007,.16],[-1.222,.16]],side*.4505-.021,.042,'red','rear-sill-return')
  box(hood,[.196,.012,.076],[-1.116,.1835,side*.428],'dark','rear-sill-flange')
  box(hood,[.10,.175,.032],[-.97,.245,side*.406],'red','counterweight-to-sill')
 }
 const rake=-.17
 const rearCover=box(hood,[.022,.61,.86],[-1.155,.64,0],'graphite','inclined-rear-service-panel');rearCover.rotation.z=rake
 function serviceFace(distance,height,z,width,h,depth,r,mat,name){
  const m=fascia(hood,0,0,0,width,h,depth,r,mat,name)
  m.position.set(-distance-depth/2,height,z).applyAxisAngle(new THREE.Vector3(0,0,1),rake).add(rearCover.position)
  m.rotation.z=rake
 }
 serviceFace(.011,.174,0,.67,.166,.012,.053,'rubber','hood-access-surround')
 serviceFace(.023,.174,0,.63,.132,.008,.043,'dark','hood-access-inset')
 for(const z of [-.21,.15,.235])serviceFace(.031,.174,z,.052,.052,.005,.025,'rubber','hood-access-plug')
 for(const sign of [-1,1]){
  profile(hood,[[-1.222,.341],[-1.118,.943],[-.960,1.009],[-.95,1.009],[-.95,.97],[-1.084,.89],[-1.184,.341]],sign*.4505-.0205,.041,'graphite','hood-rolled-shoulder')
  profile(hood,[[-1.221,.34],[-1.116,.943],[-.998,1.009],[-.950,1.009],[-.950,.968],[-1.078,.89],[-1.18,.34]],sign*.469-.002,.004,'red','hood-shoulder-hem')
 }
 profile(hood,[[-1.114,.943],[-1.00,1.009],[-.95,1.009],[-.95,.98],[-1.103,.923]],-.43,.86,'graphite','hood-upper-return')
 box(hood,[.39,.075,.91],[-.705,1.0465,0],'dark','console-plinth')
 const mast=group('mast','升降门架与导轨','门架导轨约束货叉升降方向，滚轮让货叉架沿门架运动。',[0,.55,-.75])
 const mastMat=flip?'green':'dark'
 for(const side of [-1,1]){
  const z=side*.355
  box(mast,[.13,1.76,.018],[mx,1.08,z+side*.047],mastMat,`outer-guide-web-${side}`)
  for(const x of [mx-.056,mx+.056])box(mast,[.018,1.76,.108],[x,1.08,z],mastMat,`outer-guide-flange-${side}-${x}`)
  box(mast,[.082,1.53,.014],[mx+.025,1.145,z-side*.031],'steel',`inner-guide-web-${side}`)
  for(const x of [mx-.008,mx+.058])box(mast,[.014,1.53,.07],[x,1.145,z-side*.06],mastMat,'inner-guide-flange')
  box(mast,[.015,1.49,.022],[mx+.071,1.145,z-side*.065],'steel','guide-running-surface')
  box(mast,[.20,.075,.14],[mx,.235,z],mastMat,'mast-foot-bracket')
 }
 for(const y of [.27,1.93])box(mast,[.14,.065,.82],[mx,y,0],mastMat,'mast-cross-tie')
 box(mast,[.11,.055,.67],[mx+.025,1.87,0],'steel','inner-mast-top-tie')
 const lift=group('hydraulic-lift','起升油缸、链条与滑架','起升泵向油缸供油，链条带动滑架和货叉升降；高度检测信号反馈给控制器。',[.1,.5,.65])
 hydraulic(lift,[mx-.075,.32,0],[mx-.075,1.66,0],.051,.64,'central-lift-cylinder')
 box(lift,[.18,.065,.55],[mx-.015,1.68,0],mastMat,'chain-pulley-crosshead')
 const carriageBottom=flip?.49:.12,carriageTop=flip?1.48:.68
 for(const side of [-1,1]){
  const z=side*.235,px=mx+.025,py=1.72,r=.063
  cyl(lift,r,.034,[px,py,z],'steel','z',`lift-chain-pulley-${side}`)
  ring(lift,r*.81,.007,[px,py,z],'dark','z','pulley-groove')
  cyl(lift,.021,.05,[px,py,z],'gold','z','pulley-axle')
  // Leaf-chain links and two runs over the head pulley, not a gold solid rod.
  for(const [run,x] of [[0,px-r],[1,px+r]]){
   const bottom=run===0?.35:carriageTop-.03,count=Math.ceil((py-bottom)/.035),pitch=(py-bottom)/count
   for(let i=0;i<count;i++){
    const y=bottom+(i+.5)*pitch
    box(lift,[.014,pitch*.78,.026],[x,y,z],'dark',`leaf-chain-${side}-${run}-${i}`)
    cyl(lift,.005,.032,[x,y+pitch*.30,z],'steel','z','chain-pin')
   }
   box(lift,[.042,.05,.055],[x,bottom,z],'steel','chain-anchor')
  }
  const wrap=mesh(lift,new THREE.TorusGeometry(r,.012,6,16,Math.PI),[px,py,z],'dark','leaf-chain-top-wrap')
  wrap.userData.detail='illustrative leaf-chain wrap; not measured pitch'
  box(lift,[.08,carriageTop-carriageBottom,.06],[mx+.18,(carriageTop+carriageBottom)/2,side*.33],mastMat,`carriage-side-stile-${side}`)
  for(const y of [carriageBottom+.10,carriageTop-.09]){
   cyl(lift,.052,.055,[mx+.065,y,side*.305],'steel','z',`carriage-guide-roller-${side}-${y}`)
   cyl(lift,.018,.067,[mx+.065,y,side*.305],'gold','z','carriage-roller-axle')
  }
 }
 for(const y of [carriageBottom+.04,carriageTop-.04])box(lift,[.09,.075,.86],[mx+.18,y,0],mastMat,'open-carriage-crossbar')
 tube(lift,[[mx-.11,.34,.12],[mx-.14,.58,.12],[mx-.14,.88,.12],[mx-.09,.98,.12]],.009,'rubber','lift-cylinder-local-hose')
 box(lift,[.05,.045,.07],[mx+.23,carriageTop-.08,0],'steel','fork-height-detection-bracket')
 const forks=group('forks',flip?'下层承载货叉':'承载货叉','货叉从货物下方承托载荷，随滑架升降；左右叉间距需适应货物。',[.7,.1,0])
 const forkRoot=flip?.5075:.425,forkY=flip?.49:.035
 for(const side of [-1,1]){
  const z=side*(flip?.29:.43),width=flip?.105:.095
  profile(forks,[[forkRoot,forkY],[tip-.03,forkY],[tip,forkY+.008],[tip,forkY+.017],[tip-.15,forkY+.04],[forkRoot+.055,forkY+.055],[forkRoot,forkY+.055]],z-width/2,width,mastMat,`tapered-lower-fork-${side}`)
  const heelHeight=flip?.12:.5875
  box(forks,[.055,heelHeight,width],[forkRoot+.0275,forkY+.055+heelHeight/2,z],mastMat,`lower-fork-heel-${side}`)
  if(!flip)box(forks,[.09,.028,width],[forkRoot+.010,.6915,z],'graphite','fork-carriage-hook')
 }
 if(flip){
  const outriggers=group('outriggers','支腿与前承重轮','车身前部支腿和轮组支撑载荷，与后部驱动轮共同承重。',[.15,.07,.8])
  for(const side of [-1,1]){
   const z=side*(halfWidth-.0625)
   box(outriggers,[.22,.045,.0445],[-.10,.20,side*.49725],'red','outrigger-frame-return')
   box(outriggers,[1.10,.105,.12],[.325,.17,z],'red',`front-support-leg-${side}`)
   profile(outriggers,[[-.11,.2225],[-.11,.49],[.04,.49],[.31,.2225]],z-.055,.11,'red','outrigger-triangular-gusset')
   for(const dz of [-.054,.054])profile(outriggers,[[.875,.1175],[.966,.057],[1.022,.057],[1.063,.095],[1.063,.157],[.875,.211]],z+dz-.0085,.017,'red','load-roller-clevis')
   wheel(outriggers,.995,.09,z,.09,.074,`outrigger-load-roller-${side}`)
   cyl(outriggers,.018,.125,[.995,.09,z],'steel','z','outrigger-roller-axle')
  }
  const rotation=group('rotation','翻转机构与回转支承','驱动货叉夹持架翻转；回转限位检测用于确认翻转位置。',[.6,.75,-.6])
  rotation.userData.mechanismNote='Illustrative x-axis bearing and hydraulic crank support, static pose; no inferred transmission ratio or swept-volume claim.'
  for(const x of [.36,.455])ring(rotation,.19,.028,[x,.995,0],'gold','x',`rotation-bearing-flange-${x}`)
  cyl(rotation,.072,.18,[.415,.995,0],'steel','x','longitudinal-flip-shaft')
  for(const z of [-.25,.25]){
   box(rotation,[.10,.39,.07],[.38,1.0,z],'steel','bearing-support-stile')
   for(const y of [.83,1.17])beam(rotation,[.38,y,z],[.455,.995,0],.022,'steel','bearing-support-spoke')
  }
  for(const y of [.54,1.43])box(rotation,[.065,.075,1.04],[.475,y,0],'green','rotating-frame-crossmember')
  for(const z of [-.49,.49])box(rotation,[.065,.815,.06],[.475,.985,z],'green','rotating-frame-upright')
  box(rotation,[.012,.815,.92],[.5015,.985,0],'graphite','rotating-frame-backplate')
  hydraulic(rotation,[.37,1.47,-.32],[.37,1.47,.20],.04,.62,'flip-actuator')
  profile(rotation,[[.31,1.40],[.31,1.22],[.43,1.12],[.43,1.43]],-.34,.035,'gold','flip-actuator-support-cheek')
  box(rotation,[.04,.06,.055],[.34,.805,-.23],'blue','rotation-limit-switch')
  const clamp=group('clamp','上层夹持叉与夹紧油缸','上层夹持叉压紧货物，与下层货叉配合，防止翻转时货物滑移。',[.65,1,.45])
  for(const side of [-1,1]){
   const z=side*.29
   profile(clamp,[[.555,1.505],[tip-.14,1.505],[tip,1.53],[tip,1.542],[tip-.03,1.55],[.555,1.55]],z-.0525,.105,'green',`upper-clamping-fork-${side}`)
   box(clamp,[.031,.14,.064],[.548,1.4025,side*.39],'green','upper-fork-guide-shoe')
   box(clamp,[.025,.815,.046],[.520,.985,side*.39],'steel','clamp-vertical-guide')
  }
  box(clamp,[.09,.075,.94],[.51,1.51,0],'green','upper-clamp-crossbar')
  hydraulic(clamp,[.553,.695,0],[.553,1.43,0],.035,.67,'vertical-clamping-cylinder')
  box(clamp,[.054,.015,.062],[.553,1.465,0],'green','upper-cylinder-tab')
  box(clamp,[.044,.075,.055],[.5295,.695,0],'green','lower-cylinder-tab')
  for(const y of [.71,1.36])box(clamp,[.034,.035,.042],[.5245,y,-.33],'blue','clamp-limit-switch')
  tube(clamp,[[.553,.76,.035],[.55,.92,.114],[.55,1.08,.114],[.553,1.15,.035]],.008,'rubber','clamp-local-hydraulic-loop')
  const plates=group('side-plates','货物侧向挡板','翻转属具的一侧设有挡板，另一侧敞开。上下货叉分别承担夹紧和托举作用。',[.6,.35,-1])
  // Slide 17 plan and slide 19 attachment show one plate and an open side.
  for(const y of [.54,1.43])box(plates,[.065,.048,.090],[.475,y,-.565],'graphite','side-plate-mounting-shoe')
  profile(plates,[[.44,.50],[1.32,.50],[1.37,.55],[1.37,1.49],[1.31,1.55],[.44,1.55]],-.628,.018,'steel','thin-cargo-side-plate')
  for(const y of [.525,1.525])box(plates,[.82,.024,.012],[.88,y,-.634],'graphite','side-plate-fold')
  for(const x of [.51,.75,.99,1.23])for(const y of [.56,1.49])cyl(plates,.008,.006,[x,y,-.607],'dark','z','side-plate-fastener')
 }
 const steering=group('steering-drive','驱动转向轮组','行走电机带动驱动轮，转向电机控制方向，外置编码器反馈转角。舵机与车架刚性连接，旁侧的弹簧万向轮补偿地面高差。',[-.8,.06,.78])
 wheel(steering,-1.025,.165,-.14,.165,.17,'rear-drive-wheel')
 box(steering,[.21,.146,.24],[-1.025,.407,-.14],'dark','traction-gearbox')
 cyl(steering,.085,.19,[-1.025,.653,-.14],'steel','y','traction-motor')
 cyl(steering,.09,.04,[-1.025,.50,-.14],'steel','y','steering-output-hub')
 ring(steering,.10,.01,[-1.025,.50,-.14],'gold','y','steering-ring')
 box(steering,[.20,.038,.46],[-1.025,.539,-.03],'graphite','rigid-steering-bridge')
 for(const y of [.578,.712,.74])ring(steering,.088,.003,[-1.025,y,-.14],'graphite','y','traction-cooling-ring')
 cyl(steering,.055,.16,[-1.015,.638,.126],'blue','y','steering-motor')
 cyl(steering,.029,.014,[-1.015,.725,.126],'steel','y','steering-encoder-coupling')
 cyl(steering,.037,.025,[-1.015,.7445,.126],'dark','y','steering-encoder')
 wheel(steering,-1.04,.075,.33,.075,.065,'rear-sprung-caster')
 for(const dz of [-.05,.05])box(steering,[.074,.114,.012],[-1.04,.102,.33+dz],'graphite','caster-fork')
 box(steering,[.106,.018,.112],[-1.04,.168,.33],'steel','caster-swivel-bridge')
 cyl(steering,.048,.024,[-1.04,.189,.33],'dark','y','caster-spring-seat')
 cyl(steering,.018,.156,[-1.04,.279,.33],'steel','y','caster-spring-post')
 const coils=Array.from({length:121},(_,i)=>new THREE.Vector3(-1.04+.036*Math.cos(i*Math.PI/10),.208+i*.142/120,.33+.036*Math.sin(i*Math.PI/10)))
 mesh(steering,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(coils),120,.007,6,false),[0,0,0],'gold','caster-damping-spring')
 box(steering,[.138,.022,.118],[-1.04,.368,.33],'graphite','caster-top-plate')
 box(steering,[.112,.141,.019],[-1.04,.3085,.2615],'graphite','caster-fixed-cheek')
 box(steering,[.16,.038,.142],[-1.025,.539,.271],'graphite','caster-chassis-tie')
 box(steering,[.064,.141,.055],[-1.04,.4495,.304],'graphite','caster-bracket')
 if(!flip){
  const wheels=group('load-wheels','前承重轮','支撑门架与前方载荷，与后驱动轮形成车辆的承重支点。',[.35,0,-.8])
  for(const side of [-1,1]){
   wheel(wheels,.20,.105,side*.443,.105,.12,`front-load-wheel-${side}`)
   const guard=new THREE.Shape()
   guard.moveTo(.045,.105);guard.lineTo(.07,.224);guard.lineTo(.276,.224);guard.lineTo(.32,.105)
   guard.absarc(.20,.105,.111,0,Math.PI,false);guard.closePath()
   mesh(wheels,new THREE.ExtrudeGeometry(guard,{depth:.066,bevelEnabled:false,curveSegments:24}),[0,0,side*.461-.033],'red','front-load-wheel-fender')
   cyl(wheels,.018,.15,[.20,.105,side*.443],'steel','z','front-load-wheel-axle')
  }
 }
 const battery=group('battery','锂电池与电池管理','储存车载电能，电池管理系统监测电压、温度和电池状态。',[-.45,.5,-.8])
 box(battery,[.43,.035,.69],[-.63,.26,0],'steel','battery-slide-tray')
 box(battery,[.42,.40,.63],[-.64,.4775,0],'dark','onboard-lithium-battery-case')
 box(battery,[.43,.022,.645],[-.64,.6885,0],'steel','battery-lid')
 for(const z of [-.25,.25]){
  box(battery,[.35,.02,.025],[-.64,.716,z],'dark','battery-retaining-strap')
  cyl(battery,.021,.025,[-.64,.716,z],z>0?'red':'blue','y','battery-protected-terminal')
 }
 box(battery,[.055,.09,.15],[-.405,.55,0],'blue','battery-management-interface')
 const pump=group('pump',flip?'起升油泵与翻转/夹紧阀组':'液压泵站与油箱',flip?'起升油泵与翻转/夹紧阀控回路；独立电路不等于已确认第二独立油泵':'液压泵将电能转换成液压动力，油箱与阀组为起升油缸供油。',[-.1,.45,1])
 pump.userData.circuitNote=flip?'#25 lift-pump page identifies a pump motor; the flip-pump page shows valve outputs and a clamp/flip sequence. Circuit-page titles do not establish a second physical pump. Actual pump count and installation layout require vehicle confirmation.':'#24 identifies the lift-pump motor and valves. Pump placement and short local hoses are illustrative.'
 if(flip)pump.userData.legacyLabelNote='Original two-pump label corrected to a lift pump and flip/clamp valve group; stable pump part ID and presentation offset retained. One illustrative pump motor plus a valve distributor, not a claim of two independent pumps.'
 // Both open rear views put the pump beside the steering drive, behind
 // the battery. The flipping view also identifies the tank below it.
 pump.userData.installationReference=flip?'培训第18页后舱剖视，油箱与泵电机同侧。':'培训第13、15页后舱和电池舱，相邻油箱位置示意。'
 const pumpX=-1.006,pumpZ=.303
 box(pump,[.218,.012,.215],[-1.012,.564,.305],'graphite','rear-pump-tray')
 box(pump,[.206,.124,.202],[-1.012,.632,.305],'steel','hydraulic-oil-reservoir')
 cyl(pump,.018,.015,[-1.088,.7015,.377],'dark','y','oil-reservoir-filler-cap')
 box(pump,[.009,.083,.023],[-1.1195,.632,.345],'gold','reservoir-level-indicator')
 cyl(pump,.047,.046,[pumpX,.717,pumpZ],'steel','y','hydraulic-pump-head')
 cyl(pump,.065,.182,[pumpX,.831,pumpZ],'dark','y','lift-pump-motor')
 for(const y of [.766,.831,.896])ring(pump,.068,.003,[pumpX,y,pumpZ],'steel','y','pump-motor-cooling-band')
 // Route a restrained run along the outer battery clearance to the front
 // valve rail. Endpoints and hose length are schematic.
 tube(pump,[[pumpX,.716,.349],[-.931,.711,.383],[-.80,.705,.382],[-.43,.697,.382],[-.28,.665,.34],[-.085,.62,.25],[-.004,.62,.15]],.010,'rubber','pump-side-delivery')
 box(pump,[.35,.017,.75],[-.19,.544,0],'graphite','hydraulic-valve-rail')
 for(const z of [-.334,.334])box(pump,[.032,.353,.025],[-.25,.359,z],'graphite','hydraulic-rail-post')
 box(pump,[.08,.0175,.29],[-.004,.56125,0],'dark','hydraulic-valve-foot')
 if(flip){
  box(pump,[.12,.0525,.14],[-.20,.57875,-.24],'dark','flip-distributor-foot')
  box(pump,[.22,.07,.15],[-.20,.64,-.24],'steel','flip-clamp-valve-distributor')
  for(const x of [-.27,-.20,-.13]){
   cyl(pump,.022,.06,[x,.705,-.24],'dark','y','illustrative-flip-clamp-solenoid')
   cyl(pump,.009,.025,[x,.64,-.325],'gold','z','valve-distributor-fitting')
  }
 }
 box(pump,[.08,.10,.30],[-.004,.62,0],'steel','hydraulic-valve-manifold')
 for(const z of [-.10,.10]){
  cyl(pump,.021,.075,[-.004,.69,z],'dark','y','valve-solenoid')
  tube(pump,[[.002,.65,z],[.021,.77,z],[.023,.88,z],[.029,.94,z]],.009,'rubber','local-mast-hydraulic-feed')
 }
 const control=group('control','控制器、驱动器与电气板','控制器处理导航、操作和检测信号，通过驱动器控制行走、转向及液压泵。',[-.65,.65,.55])
 box(control,[.018,.36,.68],[-.61,1.285,0],'steel','electrical-mounting-plate')
 for(const [i,z] of [-.22,0,.22].entries()){
  box(control,[.085,.22,.16],[-.67,1.30,z],i===1?'green':'blue',i===1?'vehicle-control-module':'motor-drive-module')
  for(let j=0;j<5;j++)box(control,[.012,.20,.009],[-.721,1.30,z-.055+j*.0275],'steel','drive-heat-sink-fin')
 }
 box(control,[.045,.05,.58],[-.65,1.145,0],'dark','illustrative-terminal-strip')
 for(let i=0;i<12;i++)box(control,[.008,.035,.025],[-.6765,1.145,-.264+i*.048],'gold','terminal-block')
 const operator=group('operator-panel','操作面板与手操器接口','用于查看车辆信息、切换允许的操作模式，连接手操器；急停按钮供紧急停止使用。',[-.75,.8,0])
 // A hollow tall console with a rear-facing fascia, as in both assembly views.
 box(operator,[.36,.018,.86],[-.71,1.565,0],'red','console-roof')
 box(operator,[.36,.018,.86],[-.71,1.093,0],'red','console-base')
 for(const z of [-.421,.421])box(operator,[.36,.454,.018],[-.71,1.329,z],'red','console-side-skin')
 box(operator,[.018,.454,.824],[-.539,1.329,0],'red','console-front-skin')
 box(operator,[.018,.055,.86],[-.899,1.1115,0],'red','console-apron')
 box(operator,[.004,.435,.824],[-.888,1.3565,0],'graphite','console-fascia-liner')
 fascia(operator,-.899,1.3565,0,.86,.435,.018,.025,'dark','rear-facing-operator-fascia')
 fascia(operator,-.916,1.466,0,.226,.106,.016,.016,'rubber','operator-display-bezel')
 fascia(operator,-.927,1.474,0,.18,.053,.006,.006,'lcd','operator-lcd')
 for(let i=0;i<10;i++)box(operator,[.004,.012,.012],[-.926,1.43,(i-4.5)*.018],'steel','operator-keypad-key')
 fascia(operator,-.913,1.257,0,.295,.198,.010,.021,'rubber','operator-switch-surround')
 fascia(operator,-.923,1.257,0,.27,.176,.010,.014,'steel','operator-button-subpanel')
 box(operator,[.008,.089,.094],[-.932,1.278,0],'dark','battery-status-frame')
 box(operator,[.004,.069,.075],[-.938,1.278,0],'screen','battery-status-display')
 for(const [y,z,c] of [[1.308,-.084,'orange'],[1.308,.084,'red'],[1.255,-.084,'green'],[1.255,.084,'rubber'],[1.202,-.084,'blue'],[1.202,-.031,'gold'],[1.202,.022,'white']]){
  cyl(operator,.020,.008,[-.932,y,z],'graphite','x','operator-status-bezel')
  cyl(operator,.015,.012,[-.942,y,z],c,'x','operator-status-button')
 }
 for(const sign of [-1,1]){
  for(const [mat,x,w,h] of [['rubber',-.912,.073,.290],['tail',-.92,.055,.270]]){
   const lens=fascia(operator,x,1.346,sign*.31,w,h,.008,.015,mat,'console-light-'+mat)
   lens.rotation.x=sign*.185
  }
  cyl(operator,.016,.023,[-.72,1.49,sign*.4415],'dark','z','emergency-stop-base')
  cyl(operator,.027,.018,[-.72,1.49,sign*.462],'red','z','emergency-stop-button')
 }
 cyl(operator,.019,.018,[-.937,1.202,.084],'dark','x','manual-controller-socket')
 const safety=group('sensors','导航雷达与安全扫描器','上方导航雷达参与定位，低位安全扫描器检测人员和障碍物；安全回路据此限制或停止运动。',[.2,.65,-1])
 box(safety,[.15,.032,.56],[mx,1.9785,0],'graphite','sensor-top-cross-bracket')
 box(safety,[.095,.117,.074],[.0775,1.936,0],'graphite','scanner-mast-tie')
 box(safety,[.33,.025,.075],[-.135,1.87,0],'graphite','navigation-scanner-outrigger-bracket')
 const scannerDrop=flip?.003:0
 cyl(safety,.045,.1125-scannerDrop,[-.23,1.93875-scannerDrop/2,0],'graphite','y','navigation-scanner-pedestal')
 cyl(safety,.067,.025,[-.23,2.007-scannerDrop,0],'blue','y','navigation-scanner-base')
 cyl(safety,.060,.070,[-.23,2.0545-scannerDrop,0],'red','y','navigation-laser-optical-head')
 cyl(safety,.069,.024,[-.23,2.102-scannerDrop,0],'dark','y','navigation-scanner-cap')
 box(safety,[.10,.012,.32],[-.23,1.8515,0],'graphite','light-crossarm')
 cyl(safety,.059,.022,[-.23,1.8345,.12],'dark','y','beacon-socket')
 cyl(safety,.052,.065,[-.23,1.791,.12],'red','y','warning-beacon')
 cyl(safety,.063,.058,[-.23,1.8165,-.12],'graphite','y','work-light-housing')
 cyl(safety,.055,.009,[-.23,1.783,-.12],'blue','y','work-light-lens')
 // The rear mount sits on the lower counterweight casting, behind the sloped cover.
 box(safety,[.066,.0675,.11],[-1.254,.38375,.30],'blue','low-safety-scanner-base')
 cyl(safety,.047,.075,[-1.252,.455,.30],'dark','y','low-safety-scanner-optical-head')
 box(safety,[.10,.075,.11],[.11,.38,-.43],'blue','low-safety-scanner-base')
 cyl(safety,.047,.075,[.11,.455,-.43],'dark','y','low-safety-scanner-optical-head')
 if(flip){
  box(safety,[.029,.32,.062],[.613,.815,0],'graphite','cargo-arrival-feeler')
  box(safety,[.035,.065,.06],[.645,.71,0],'blue','cargo-arrival-detection-switch')
  box(safety,[.091,.048,.062],[.553,.6165,0],'green','cargo-feeler-foot')
  box(safety,[.029,.062,.062],[.613,.624,0],'graphite','cargo-feeler-pivot')
 }else{
  box(safety,[.046,.245,.052],[.448,.3925,0],'graphite','cargo-arrival-feeler')
  box(safety,[.046,.0725,.052],[.402,.23375,0],'graphite','cargo-feeler-foot')
  box(safety,[.046,.052,.052],[.448,.244,0],'graphite','cargo-feeler-pivot')
  profile(safety,[[.471,.515],[.471,.47],[.565,.358],[.565,.403]],-.018,.036,'steel','cargo-arrival-paddle')
  box(safety,[.035,.065,.06],[.4885,.305,0],'blue','cargo-arrival-detection-switch')
 }
 const charging=group('charging','充电接口与连接器','充电接口连接车辆充电回路；连接器将车载电池、电气板及外部充电设施连接。',[-1,.25,-.5])
 charging.userData.scope='On-vehicle contact brush / manual connector only; no external station or latent-AGV inductive power components.'
 box(charging,[.285,.15,.018],[-.69,.47,-.498],'red','onboard-contact-surround')
 box(charging,[.25,.125,.008],[-.69,.47,-.511],'rubber','onboard-contact-insulator')
 for(const y of [.438,.502])box(charging,[.215,.034,.006],[-.69,y,-.518],'steel','onboard-charge-contact')
 box(charging,[.06,.055,.025],[-.78,.60,-.5015],'dark','manual-charge-connector')
 return {root,parts,materials}
}
