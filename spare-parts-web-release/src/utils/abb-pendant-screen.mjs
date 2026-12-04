import {screenAreas} from './abb-pendant-controls.mjs'
import {rapidTokens} from './rapid-reader.mjs'

const width=645,height=483,barTop=440
const ink='#1c1c1c',muted='#5f5b60',border='#b9b9b9',accent='#116c77',pointer='#823856'
const panel='#f7f7f6',command='#d7d7d6'
const menuSymbols={hotedit:'↗',io:'⇄',jog:'✥',production:'▶',program:'≡',data:'▤',backup:'⇩',calibrate:'⊕',control:'⚙',logs:'◷',files:'▱',info:'ⓘ'}

function flangeAngles({elements:m}){
 const pitch=Math.asin(-Math.max(-1,Math.min(1,m[2])))
 return Math.abs(m[2])<.9999999
  ? [Math.atan2(m[6],m[10]),pitch,Math.atan2(m[1],m[0])]
  : [0,pitch,Math.atan2(-m[4],m[5])]
}

export function drawPendantScreen(canvas,{title,step={},status='',background}={}){
 const c=canvas.getContext('2d'),page=step.page||'menu',choices=screenAreas(step.choices||[])
 const active=step.activeWindow
 const fill=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h)}
 const rule=(x,y,w,h=1)=>fill(x,y,w,h,border)
 const text=(value,x,y,{size=16,color=ink,bold=false,mono=false,max=width-x-8}={})=>{
  const label=String(value??'')
  if(!label||max<=0)return
  c.font=(bold?'600 ':'')+size+'px '+(mono?'Consolas,"Microsoft YaHei",monospace':'Arial,"Microsoft YaHei",sans-serif')
  c.fillStyle=color
  if(c.measureText(label).width<=max){c.fillText(label,x,y);return}
  let low=0,high=label.length
  while(low<high){const middle=Math.ceil((low+high)/2);if(c.measureText(label.slice(0,middle)+'…').width<=max)low=middle;else high=middle-1}
  if(low)c.fillText(label.slice(0,low)+'…',x,y)
 }
 const area=(id,label,left,top,right,bottom,options={})=>({id,label,left,top,right,bottom,...options})
 const footer=[]
 const core=[
  area('menu','ABB 菜单',0,0,90,50),
  area('close',page!==active?'返回当前窗口':'关闭当前窗口',592,0,645,50),
  area('quickset','快速设置',554,barTop,645,height)
 ]
 function tile(item,{background='#f4f4f3',color=ink,bold=false}={}){
  const {left,top,right,bottom,label}=item
  fill(left,top,right-left,bottom-top,background)
  rule(left,bottom-1,right-left)
  if(item.symbol){
   text(item.symbol,left+21,top+53,{size:37,color:pointer,bold:true})
   text(label,left+21,top+97,{size:18,bold:true,color,max:right-left-35})
  }else text(label,left+9,top+(bottom-top)/2+5,{color,bold,size:15,max:right-left-17})
 }
 const quickset=page==='quickset',overlay=page==='menu'||quickset
 if(overlay&&background)drawPendantScreen(canvas,background)
 c.setTransform(canvas.width/width,0,0,canvas.height/height,0,0)
 if(!overlay||!background)fill(0,0,width,height,'#fff')
 fill(0,0,width,50,panel);rule(0,49,width)
 fill(5,4,81,42,page==='menu'?accent:'#fff')
 c.strokeStyle=accent;c.lineWidth=1.5;c.strokeRect(5,4,81,42)
 const menuInk=page==='menu'?'#fff':accent
 text('☰',12,33,{size:24,color:menuInk});text('菜单',43,31,{size:15,color:menuInk,bold:true})
 const running=step.programRunning??/正在执行/.test(status)
 const mode=step.controllerMode==='auto'?'自动':'手动'
 const statusLabel=step.emergency?'急停':step.enableState===1?'已使能':'未使能'
 text('IRB 6700  /  '+mode,104,20,{size:15,bold:true})
 text('离线会话',104,41,{size:13,color:muted})
 rule(259,9,1,32)
 text(statusLabel,278,20,{size:14,color:step.emergency?'#a52434':ink,bold:true})
 text((running?'程序运行中':'程序已停止')+'  ·  '+(step.speedPercent??100)+'%',278,41,{size:14,color:muted})
 fill(596,4,43,42,'#fff');c.strokeStyle=accent;c.strokeRect(596,4,43,42);text('×',607,36,{size:30,color:accent})
 if(page==='menu'){
  fill(8,53,624,383,'#f7f7f6')
  c.strokeStyle=accent;c.lineWidth=1;c.strokeRect(8,53,624,383)
  for(const item of choices){
   fill(item.left,item.top,item.right-item.left,item.bottom-item.top,'#fff')
   rule(item.left,item.bottom-1,item.right-item.left)
   text(menuSymbols[item.id]||'·',item.left+13,item.top+30,{size:23,color:pointer,bold:true})
   text(item.label,item.left+47,item.top+29,{bold:true,max:item.right-item.left-55})
  }
  footer.push(area('session-logout','锁定会话',16,384,306,426),area('session-restart','重置离线会话',324,384,629,426))
  for(const item of footer)tile(item)
 }else if(quickset){
  fill(0,50,209,390,'#f0f0eee5')
  fill(210,53,427,383,'#fff');rule(527,54,1,381);rule(210,53,427)
  fill(528,54,109,381,panel)
  text('快速设置',226,80,{size:18,bold:true})
  if(step.quickTab==='speed'){
   text('运行速度',246,117,{size:17,bold:true})
   text((step.speedPercent??100)+'%',246,153,{size:29,mono:true})
  }
 }else{
  fill(0,50,width,29,'#f4f4f3');rule(0,78,width)
  const heading=title||'工作区'
  text(heading,10,70,{bold:true,max:step.address?170:400})
  if(step.address&&page!=='source-view')text(step.address,189,70,{size:14,color:muted})
  if(page==='source-view'&&step.address)text(step.address,151,70,{size:14,color:muted})
 }
 if(step.banner){
  text(step.banner.title,12,97,{size:16,bold:true,max:473})
  text(step.banner.text,12,117,{size:14,color:muted,max:475})
 }
 for(const pane of step.panes||[]){
  const {x,y,w,h,title,properties=[],labelWidth=139,empty}=pane
  fill(x,y,w,h,panel)
  c.strokeStyle=border;c.lineWidth=1;c.strokeRect(x+.5,y+.5,w-1,h-1)
  text(title,x+11,y+22,{bold:true,max:w-22})
  rule(x+9,y+30,w-18)
  if(empty)text(empty,x+11,y+53,{size:14,color:muted,max:w-22})
  for(const [i,[label,value]] of properties.entries()){
   const top=y+34+i*40
   rule(x+8,top+38,w-16)
   text(label,x+12,top+24,{color:muted,max:labelWidth-11})
   text(value,x+12+labelWidth,top+24,{bold:true,max:w-labelWidth-24})
  }
 }
 if(['program','production','source-view'].includes(page)){
  const current=step.current,start=page==='program'?109:82
  const rows=(current?.excerpt||[]).slice(0,page==='program'?13:14)
  for(const [index,row] of rows.entries()){
   const top=start+index*22,highlight=page!=='source-view'&&row.line===current.line
   fill(1,top,644,22,highlight?'#eee8ef':'#fff');rule(48,top,1,22)
   if(highlight)text('▸',4,top+16,{size:16,color:pointer,bold:true})
   text(row.line,13,top+18,{size:14,color:muted,mono:true,max:34})
   let x=57
   for(const token of rapidTokens(row.text)){
    const color={keyword:'#086117',instruction:'#086117',comment:'#6a736a',type:'#215e68',string:'#794536'}[token.kind]||(page==='production'?'#175424':ink)
    text(token.text,x,top+18,{size:20,mono:true,color})
    x+=c.measureText(token.text).width
    if(x>width-8)break
   }
  }
  if(!rows.length)text('在备份与恢复中选择备份，或在程序编辑器中选择例程。',18,153,{color:muted})
 }
 if(page==='jog'){
  fill(391,91,246,271,panel)
  c.strokeStyle=border;c.lineWidth=1;c.strokeRect(391.5,91.5,245,270)
  const pose=step.flangePose
  let readings=(step.joints||[]).map((value,index)=>['J'+(index+1),value,'°'])
  if(pose&&step.mode==='linear')readings=['X','Y','Z'].map((name,index)=>[name,pose.elements[12+index]*1000,' mm'])
  if(pose&&step.mode==='orient'){
   const angles=flangeAngles(pose)
   readings=['Rx','Ry','Rz'].map((name,index)=>[name,angles[index]*180/Math.PI,'°'])
  }
  text(step.mode==='joint'?'位置  /  关节':step.mode==='linear'?'法兰位置  /  基座':'法兰方向  /  基座',402,115,{bold:true})
  for(const [index,[label,value,unit]] of readings.entries()){
   const top=123+index*31,group=step.mode==='joint'&&Math.floor(index/3)===Math.floor(step.axis/3)
   if(group)fill(398,top,232,30,'#e4edef')
   rule(398,top+30,232)
   text(label,407,top+21,{color:group?accent:muted,bold:group})
   text(Number(value).toFixed(step.positionDigits??3)+unit,486,top+21,{mono:true,bold:group,size:17})
  }
  fill(391,370,246,62,panel)
  text('操纵杆方向',402,391,{size:14,bold:true})
  text(step.jogLegend,402,414,{size:13,color:accent,max:225})
 }
 if(step.table){
  const {heads,widths,rows,top:tableTop=79,rowHeight=38}=step.table
  for(const [i,row] of [heads,...rows].entries()){
   const top=i===0?tableTop:tableTop+31+(i-1)*rowHeight,h=i===0?31:rowHeight
   fill(3,top,638,h,i===0?command:i%2?'#fff':panel)
   let x=3
   row.forEach((value,index)=>{text(value,x+8,top+h/2+5,{size:15,bold:i===0,mono:i>0&&index===0,max:widths[index]-12});x+=widths[index]})
   rule(3,top+h-1,638)
  }
 }
 const rowTop=step.table?(step.table.top??79)+61:step.banner?151:107
 for(const [index,row] of (step.rows||[]).slice(0,9).entries())text(row,15,rowTop+index*30,{size:16,color:index?muted:ink})
 if(!overlay&&choices.some(item=>item.top>=398))fill(0,396,width,44,command)
 for(const item of choices){
  if(page==='menu'||item.overlay||item.popup)continue
  tile(item,{color:item.disabled?'#727272':item.selected?accent:ink,bold:item.selected,background:item.selected?'#e0eef0':item.disabled?'#e8e8e7':item.top>=398?command:panel})
 }
 if(step.popup){
  const {x,y,w,h}=step.popup
  fill(x,y,w,h,'#fff')
  c.strokeStyle=accent;c.lineWidth=1;c.strokeRect(x+.5,y+.5,w-1,h-1)
  for(const item of choices.filter(item=>item.popup))tile(item,{background:item.selected?'#e0eef0':'#fff',bold:item.selected,color:item.selected?accent:ink})
 }
 if(step.notice)text(step.notice,259,423,{size:14,color:muted})
 fill(0,barTop,width,height-barTop,'#fbfbfb');rule(0,barTop,width)
 const windowButtons=(step.taskbar||[]).map((tab,index)=>area('window:'+tab.id,tab.label,4+index*91,445,91+index*91,479,{selected:tab.selected,icon:menuSymbols[tab.id]||'·'}))
 for(const tab of windowButtons){
  fill(tab.left,tab.top,tab.right-tab.left,tab.bottom-tab.top,tab.selected?'#e0eef0':'#eeeeed')
  text(tab.icon,tab.left+5,tab.top+22,{size:14,color:pointer,bold:true})
  text(tab.label,tab.left+23,tab.top+21,{size:12,bold:tab.selected,max:tab.right-tab.left-26})
  if(tab.selected){c.strokeStyle=accent;c.lineWidth=1.5;c.strokeRect(tab.left+.5,tab.top+.5,tab.right-tab.left-1,tab.bottom-tab.top-1)}
 }
 tile(core[2],{background:quickset?accent:'#fff',color:quickset?'#fff':accent,bold:true})
 c.strokeStyle=accent;c.lineWidth=1;c.strokeRect(core[2].left+.5,barTop+.5,core[2].right-core[2].left-1,height-barTop-1)
 if(step.windowLimit){
  fill(0,50,width,390,'#1c1c1c36')
  fill(92,115,461,254,'#fff')
  c.strokeStyle=accent;c.lineWidth=1;c.strokeRect(92.5,115.5,460,253)
  fill(93,116,459,36,accent)
  text('窗口已满',109,140,{size:18,bold:true,color:'#fff'})
  text('最多同时打开 6 个窗口。',121,196,{size:19,bold:true})
  text('请先关闭一个底部窗口，再打开新页面。',121,233,{size:16})
  const dismiss=area('window-limit-dismiss','确定',259,303,387,348)
  tile(dismiss,{background:'#e0eef0',color:accent,bold:true})
  return [dismiss]
 }
 if(page==='locked')return choices.filter(item=>!item.disabled)
 return [...choices.filter(item=>!item.disabled),...footer,...windowButtons,...core]
}
