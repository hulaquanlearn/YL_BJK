// Normalized, seekable demonstration timings, independent of the playback speed.
const ramp=(t,a,b)=>Math.min(1,Math.max(0,(t-a)/(b-a)))
function ease(t,a,b){
 const r=ramp(t,a,b)
 return r*r*(3-2*r)
}
export function feeding(step,t){
 const tip=step===7?t:step>7?1:0
 const feed=step===8?t:step>8?1:0
 const angle=Math.PI*(ease(tip,.23,.51)-ease(tip,.79,.995))
 const unload=ramp(tip,.52,.76)
 const chain=ramp(feed,.03,.48)
 const gate=ease(feed,.54,.61)-ease(feed,.79,.85)
 const ready=ease(feed,.25,.49)-ease(feed,.87,.99)
 const hopper=ease(tip,.56,.77)-ease(feed,.04,.34)
 const reserve=ease(feed,.17,.51)-ease(feed,.62,.81)
 const phase=tip<.23?'小车对位':tip<.51?'转运斗翻转':tip<.79?'倒扣卸糟':'空斗复位'
 const action=feed<.2?'喂料机启动':feed<.5?'链板向机器人暂存斗送糟':feed<.61?'机器人到位，暂存斗开闸':feed<.79?'暂存斗向布料头放糟':feed<.87?'闸板关闭':'布料头离开接料位'
 return {tip,feed,angle,unload,travel:ease(tip,0,.22),chain,gate,ready,hopper,reserve,
  label:step===7?phase+' · '+Math.round(angle*180/Math.PI)+'°':action}
}
