// Local demonstration times in seconds, independent of the PLC cycle.
export const layerTime=6
export const filledLayers=5
export const capTime=layerTime*filledLayers
export const handoffTime=capTime+4
export const driveTime=handoffTime+3
export const pressTime=driveTime+3
export const stationTime=key=>key==='press'?pressTime:12

const filling=['接曲','步进','抓取','放架','码垛']
export function playback(key,seconds){
 const duration=stationTime(key),station=Math.floor(seconds/duration)%2,t=seconds%duration
 if(key!=='press')return {station,step:Math.floor(t/3),times:[1.5,4.5,7.5,10.5],names:['到站','卸架','码垛','出垛']}
 const index=Math.min(filledLayers-1,Math.floor(t/layerTime)),start=index*layerTime
 const u=t-start
 const step=t>=driveTime?7:t>=handoffTime?6:t>=capTime?5:u<1.2?0:u<2.3?1:u<3.4?2:u<4.2?3:4
 const detail=step===5?'第 6 架空架盖顶':step>5?'5 层曲块 · 6 个曲架':'第 '+(index+1)+' / 5 层 · '+(u<1.65?'拆垛机供空架':step<4?'ABB 机器人装架':'码垛机叠架')
 return {station,step,detail,names:[...filling,'盖顶','交接','运出'],
  times:[...[.65,1.8,2.69,3.92,5.47].map(n=>start+n),capTime+3.86,handoffTime+1.95,driveTime+1.35]}
}
