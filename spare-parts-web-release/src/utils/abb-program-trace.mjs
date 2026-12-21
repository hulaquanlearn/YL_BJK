import {TRACE_LIMIT} from './abb-trace-limit.mjs'
import {robotFlangeMatrix} from './abb-kinematics.mjs'
import {poseMatrix} from './abb-inverse-kinematics.mjs'

// Sample only poses shown by the viewer. No interpolation or lookahead.
export function tracePoint(joints,event,frames={}){
 if(event?.type!=='motion'||joints?.length!==6||!joints.every(Number.isFinite))return null
 const tool=event.toolPose||frames.tools?.find(t=>t.name?.toLowerCase()===event.tool?.toLowerCase())
 const matrix=robotFlangeMatrix(joints,event.jointLimits||frames.jointLimits)
 if(tool)matrix.multiply(poseMatrix({pos:tool.pos||tool.tcp,quat:tool.quat}))
 else if(event.tool?.toLowerCase()!=='tool0')return null
 const [x,y,z]=matrix.elements.slice(12,15).map(m=>Math.round(m*1000)+0)
 if(![x,y,z].every(Number.isFinite))return null
 return {x,y,z}
}

export function projectTrace(points){
 if(!points.length)return null
 const xs=points.map(p=>p.x),ys=points.map(p=>p.y)
 const left=Math.min(...xs),right=Math.max(...xs),bottom=Math.min(...ys),top=Math.max(...ys)
 const scale=Math.min(222/Math.max(100,right-left),84/Math.max(100,top-bottom))
 const map=p=>[120+(p.x-(left+right)/2)*scale,50-(p.y-(top+bottom)/2)*scale]
 const last=points.at(-1),[cx,cy]=map(last)
 const path=points.map((p,i)=>(!i||p.start?'M':'L')+map(p).map(n=>n.toFixed(1)).join(' ')).join(' ')
 const segments=[]
 for(let i=1;i<points.length;i++){
  const p=points[i],color=p.color||'#008994'
  if(p.start)continue
  const xy=point=>map(point).map(n=>n.toFixed(1)).join(' ')
  let group=segments.at(-1)
  if(!group||group.color!==color||points[i-1].start){
   group={color,path:'M'+xy(points[i-1]),id:i}
   segments.push(group)
  }
  group.path+=' L'+xy(p)
 }
 return {path,cx,cy,last,segments}
}

// Halve the sampling frequency when the full-run buffer fills. A break
// anywhere in a discarded interval must survive in the retained path.

export function createTraceHistory(){
 let recent=[],all=[],stride=1,index=0,gap=false
 return {
  clear(){recent=[];all=[];stride=1;index=0;gap=false},
  push(point){
   recent.push(point)
   if(recent.length>600)recent.shift()
   gap||=point.start
   if(index++%stride)return
   all.push({...point,start:gap})
   gap=false
   if(all.length===TRACE_LIMIT){
    gap=all.at(-1).start
    all=all.flatMap((p,i)=>i%2?[]:[{...p,start:p.start||!!all[i-1]?.start}])
    stride*=2
   }
  },
  points(scope){
   if(scope!=='all')return recent.slice()
   const latest=recent.at(-1)
   return latest&&(index-1)%stride?[...all,{...latest,start:gap}]:all.slice()
  }
 }
}
