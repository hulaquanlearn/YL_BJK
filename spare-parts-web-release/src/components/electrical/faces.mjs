// Draw the faceplates at high resolution so engraved labels remain legible on zoom.
export function plate(w,h,paint,scale=4){
 const canvas=document.createElement('canvas')
 canvas.width=w*scale;canvas.height=h*scale
 const c=canvas.getContext('2d')
 c.scale(scale,scale)
 const rect=(x,y,a,b,color)=>{c.fillStyle=color;c.fillRect(x,y,a,b)}
 const txt=(str,x,y,size,color='white',bold=true,align='left')=>{
  c.fillStyle=color;c.textAlign=align;c.font=(bold?'bold ':'')+size+'px Arial, Microsoft YaHei';c.fillText(str,x,y)
 }
 const dot=(x,y,r,col)=>{c.fillStyle=col;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()}
 const grad=(a,b,top=0,height=h)=>{
  const g=c.createLinearGradient(0,top,0,top+height)
  g.addColorStop(0,a);g.addColorStop(1,b);return g
 }
 paint({c,rect,txt,dot,grad,w,h})
 return canvas
}
export const dims={PS1:[104,151,62],PLC1:[205,151,63],KM1:[89,153,77],KM2:[76,153,77],SB1:[87,105,32],SB3:[66,105,32],SB2:[87,105,32],M1:[155,105,61]}
export function dimsFor(course=0){
 if(course===1)return {...dims,PS1:[84,151,62],KM1:[76,153,77],KM2:[76,153,77],SB1:[66,105,32],SB3:[66,105,32],SB2:[66,105,32]}
 return dims
}
export function face(id,cpu=0,sizeOverride=null){
 const [w,h]=sizeOverride||dims[id]
 const sx=w/((id==='KM2'?dims.KM1:id==='SB3'?dims.SB1:dims[id])[0])
 return plate(w,h,({rect,txt,dot,grad})=>{
  const ink='#26383e',white='#e8eeed'
  function logo(x,y,s=1){
   rect(x,y,55*s,12*s,'#009b99');txt('SIEMENS',x+3*s,y+9.45*s,10.5*s)
  }
  function screws(n,x,y,gap,r=2.55){
   for(let i=0;i<n;i++){
    const u=x+gap*i
    dot(u,y,r+1,'#778385');dot(u,y,r+.5,'#142029');dot(u,y,r*.75,'#aeb9bb')
    rect(u-r*.6,y-.45,r*1.2,.9,ink);rect(u-.42,y-r*.6,.84,r*1.2,ink)
   }
  }
  function vents(x,y,n,dx,len){
   for(let i=0;i<n;i++){rect(x+i*dx,y,dx*.54,len,'#111f27');rect(x+i*dx,y+len,dx*.54,.75,'#859198')}
  }
  if(id==='M1'){
   rect(0,0,w,h,'#dce5eb')
   rect(22,26,95,62,'#376c93');rect(110,29,18,55,'#184d70')
   for(let i=0;i<8;i++)rect(22,29+i*7,82,3,'#659cc0')
   rect(50,14,38,16,'#19517b');rect(128,51,22,10,'#7b8e9c');return
  }
  if(id.startsWith('SB')){
   rect(0,0,w,h,grad('#f1f3f4','#b3bfc8'))
   for(const x of [7,w-7])for(const y of [7,h-7])screws(1,x,y,0,2)
   const start=id==='SB1',rev=id==='SB3',compact=w<75
   rect(compact?9:20,8,compact?w-18:47,13,'#27343c')
   txt(start?(compact?'SB1 FWD':'SB1   START'):rev?'SB3   REV':'SB2   STOP',w/2,17.5,compact?6.4:7.2,white,true,'center')
   const rOuter=compact?23:27
   dot(w/2,54,rOuter,ink);dot(w/2,54,rOuter-3,'#fdfefe');dot(w/2,54,rOuter-6,ink)
   dot(w/2,54,rOuter-9,start?'#12b67f':rev?'#1d6fd6':'#ef4239')
   txt(start?'I':rev?'Ⅱ':'O',w/2,59,compact?13:15,white,true,'center')
   txt(start||rev?(compact?'13  NO  14':'13     NO     14'):(compact?'21  NC  22':'21     NC     22'),w/2,91,compact?6.2:7,ink,true,'center')
   return
  }
  if(id==='KM1'||id==='KM2'){
   const isRev=id==='KM2'
   const gap=21.5*sx,x0=12*sx
   rect(0,0,w,h,grad('#3a4a52','#182830'))
   for(let i=0;i<4;i++){
    const x=x0+gap*i
    for(const y of [14,139]){
     rect(x-8*sx,y-12,16*sx,25,'#26383f');screws(1,x,y,0,5.8*Math.min(1,sx+.05))
    }
    txt(['1L1','3L2','5L3','13 NO'][i],x,30,5.6*Math.max(.85,sx),white,true,'center')
    txt(['2T1','4T2','6T3','14 NO'][i],x,126,5.6*Math.max(.85,sx),white,true,'center')
   }
   rect(3,34,w-6,87,grad('#f5f4ed','#ced4d4'))
   logo(6,38,.78*sx);txt(isRev?'KM2·REV':'SIRIUS',w-6,46,6.3*Math.max(.86,sx),isRev?'#1d5fb8':ink,true,'right')
   rect(7,51,w-14,1,'#99a8a9')
   txt('A1',7,63,6,ink);txt('A2',w-7,63,6,ink,true,'right')
   rect(w/2-13.5,57,27,32,'#536069');rect(w/2-9.5,60,19,25,'#1d2a32')
   txt('3RT2015-1BB41',w/2,100,7.4*Math.max(.86,sx),ink,true,'center')
   txt(isRev?'KM2 · 反转':'24 V DC   S00',w/2,111,6.6,ink,true,'center')
   return
  }
  if(id==='PLC1'&&cpu===1){
   rect(0,0,w,h,grad('#4a5962','#23323a'));logo(7,7,.95)
   txt('SIMATIC',8,35,11);txt('S7-1500',8,46,9)
   rect(7,53,67,46,'#14242d');rect(10,56,61,40,grad('#b2dbdf','#6198ae'))
   txt('CPU 1511C',14,69,8,ink);txt('PLC_1',14,81,6,ink)
   txt('X1   PROFINET',14,91,5,ink)
   for(const [x,y,s] of [[39,110,'▲'],[39,130,'▼'],[25,120,'◀'],[53,120,'▶'],[39,120,'OK']]){
    rect(x-6,y-4,12,9,'#75838b');txt(s,x,y+2,5,white,true,'center')
   }
   txt('L+',11.5,133,5,white,true,'center')
   txt('M',25.5,133,5,white,true,'center')
   for(let k=0;k<2;k++){
    const x=81+62*k
    rect(x,0,1,151,'#182932');txt(k?'X11   DI / DQ':'X10   AI / AQ',x+7,15,7)
    rect(x+6,21,50,121,'#bfcaca')
    for(let j=0;j<20;j++){
     const y=25+6*j
     screws(2,x+12,y,38,1.7)
     txt(j+1,x+20,y+1.7,4,ink);txt(j+21,x+34,y+1.7,4,ink)
     rect(x+28,y-1.5,2,2,'#526b60')
    }
   }
   return
  }
  const plc=id==='PLC1'
  rect(0,0,w,h,grad('#45555e','#23353e'))
  for(const y of [0,123]){
   rect(0,y,w,28,'#27373e')
   rect(0,y+27,w,1,'#819199')
   vents(5,y===0?0:143,Math.floor((w-8)/5),5,8)
   rect(4,y+9,w-8,11,'#111f28')
   if(plc){
    const count=y?12:20,spacing=y?11:9.75
    screws(count,10,y+14.5,spacing,3.25)
    for(let i=0;i<count;i++){
     const label=y?['3L+','3M'][i]??(i-2):['L+','M','⏚','L+','M','1M'][i]??(i-6)
     txt(label,10+spacing*i,y?y+7:26,5,white,false,'center')
    }
    if(y){rect(151,128,46,14,'#18242a');screws(3,160,135,14)}
   }else{
    const psx=w/104
    screws(4,18*psx,y+14.5,22*psx,3.8*Math.min(1,psx+.08))
    txt(y?'L1      N      PE':'L+     M     L+     M',w/2,y?y+7:26,5.8*Math.max(.88,psx),white,false,'center')
   }
  }
  rect(0,28,w,1,'#16242a');rect(0,29,w,1,'#829095')
  logo(7,36,plc?1.08:.86*(w/104))
  txt('SIMATIC',w-7,44,plc?10:6.8,white,true,'right')
  txt('S7-1200',w-7,plc?55:52,plc?9:6.8,white,true,'right')
  if(plc){
   for(const [i,s] of ['RUN / STOP','ERROR','MAINT'].entries()){
    rect(9,62+9*i,5,3.5,'#111e26');txt(s,18,65.5+9*i,5.2,white,false)
   }
   rect(65,33,1,59,'#28373c');rect(66,33,1,59,'#637078')
   for(let j=0;j<2;j++){
    const y=j?102:64
    txt(j?'DQ':'DI',74,y+3,6)
    for(let i=0;i<(j?10:14);i++){
     const x=90+i*7.65
     rect(x,y,4.8,4,'#101e26');txt(i%8,x+1,y+10,4.8,white,false)
    }
   }
   txt('CPU 1214C',7,103,9)
   txt('DC/DC/DC',7,114,7,white,false)
   txt('6ES7 214-1AG40-0XB0',w-9,120,5.5,white,false,'right')
   rect(0,92,w,1,'#132933');rect(0,93,w,1,'#626f74')
  }else{
   txt('PM 1207',8,73,w<95?8.5:10);txt('DC 24 V / 2.5 A',8,85,w<95?6:7)
   dot(11,98,3,'#1c2c30');txt('DC OK',18,100,6)
   txt('6EP1332-1SH71',8,117,w<95?5.3:6,white,false)
   vents(w-34,66,6,4.5,36)
  }
 })
}
