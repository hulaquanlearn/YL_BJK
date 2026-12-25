export const cpus = [
  {type:'S7-1200',name:'CPU 1214C',detail:'DC/DC/DC',code:'6ES7214-1AG40-0XB0',io:'14 DI / 10 DQ',pins:['X10 · 7','X10 · 8','X12 · 3'],pins5:['X10 · 7','X10 · 8','X10 · 9','X12 · 3','X12 · 4'],url:'https://cache.industry.siemens.com/dl/files/593/109741593/att_895707/v1/s71200_system_manual_es-ES_es-ES.pdf#page=1466'},
  {type:'S7-1500',name:'CPU 1511C-1 PN',detail:'紧凑型 CPU',code:'6ES7511-1CK01-0AB0',io:'16 DI / 16 DQ',pins:['X11 · 1','X11 · 2','X11 · 21'],pins5:['X11 · 1','X11 · 2','X11 · 3','X11 · 21','X11 · 22'],url:'https://cache.industry.siemens.com/dl/files/843/109752843/att_936129/v1/s71500_cpu1511c_1_pn_dtc_manual_en-US_en-US.pdf#page=94'}
]
export const courses = [
  {id:0,key:'latch',name:'电机启停与自保持',summary:'以启动常开、停止常闭按钮实现电机自保持。'},
  {id:1,key:'reversing',name:'电机正反转互锁',summary:'以正转、反转常开与停止常闭按钮实现双向自保持与软件互锁。'}
]
export const devices = {
 PS1:['直流电源','PM 1207','6EP1332-1SH71','DC 24 V · 2.5 A','为虚拟控制回路供电。交流侧已封装。'],
 PLC1:['控制器','','','','周期读取输入、执行 Main 并刷新输出。I/O 公共端和组供电由教学底座提供。'],
 KM1:['交流接触器','SIRIUS 3RT2','3RT2015-1BB41','DC 24 V 线圈 · 1 NO','线圈吸合后驱动模拟负载。动力侧及保护装置由虚拟台架封装。'],
 KM2:['反转接触器','SIRIUS 3RT2','3RT2015-1BB41','DC 24 V 线圈 · 1 NO','反转回路接触器，与 KM1 互锁控制电机反转。'],
 SB1:['启动按钮','SIRIUS ACT · 绿色','3SU1 系列示意','常开触点 NO','按下时接通，松开后断开。'],
 SB3:['反转按钮','SIRIUS ACT · 蓝色','3SU1 系列示意','常开触点 NO','按下时接通反转指令，松开后断开。'],
 SB2:['停止按钮','SIRIUS ACT · 红色','3SU1 系列示意','常闭触点 NC','按下时断开，松开后接通。'],
 M1:['三相电机','异步电动机','虚拟负载','额定转速示意 1 440 r/min','通过台架跟随接触器主触点。转动方向表示运行状态。']
}
export const ids=['PS1','PLC1','KM1','SB1','SB2','M1']
export const tags=['I0.0','I0.1','Q0.0','M0.0','M0.1']
export const symbols=['启动','停止许可','电机接触器','辅助位 1','辅助位 2']
export const ports={
 p:['PS1','L+'],n:['PS1','M'],l:['PLC1','L+'],m:['PLC1','M'],i:['PLC1','I0.0'],j:['PLC1','I0.1'],q:['PLC1','Q0.0'],
 a:['KM1','A1'],b:['KM1','A2'],s:['SB1','13'],t:['SB1','14'],u:['SB2','21'],v:['SB2','22'],
 k:['PLC1','I0.2'],r:['PLC1','Q0.1'],c:['KM2','A1'],d:['KM2','A2'],w:['SB3','13'],x:['SB3','14']
}
export const links=[['p','l'],['n','m'],['p','s'],['s','u'],['t','i'],['v','j'],['q','a'],['b','n']]
const revIds=['PS1','PLC1','KM1','KM2','SB1','SB3','SB2','M1']
const revTags=['I0.0','I0.1','I0.2','Q0.0','Q0.1','M0.0']
const revSymbols=['正转启动','停止许可','反转启动','正转接触器','反转接触器','辅助位 1']
const revLinks=[['p','l'],['n','m'],['p','s'],['s','w'],['w','u'],['t','i'],['v','j'],['x','k'],['q','a'],['b','n'],['r','c'],['d','b']]
const revFaults={start:'正转信号断线',rev:'反转信号断线',stop:'停止信号断线',coil:'正转线圈开路',coil2:'反转线圈开路'}
const latchFaults={start:'启动信号断线',stop:'停止信号断线',coil:'接触器线圈开路'}
export const latchPortKeys=['p','n','l','m','i','j','q','a','b','s','t','u','v']
export function courseConfig(course=0){
 if(course===1){
  return {
   id:1,name:courses[1].name,summary:courses[1].summary,
   ids:revIds,tags:revTags,symbols:revSymbols,links:revLinks,
   ports:Object.fromEntries(Object.entries(ports).filter(([,[d]])=>revIds.includes(d))),
   outTags:[3,4,5],requiredOutputs:[3,4],faults:revFaults,
   pinsFor:cpu=>cpus[cpu].pins5
  }
 }
 return {
  id:0,name:courses[0].name,summary:courses[0].summary,
  ids,tags,symbols,links,
  ports:Object.fromEntries(latchPortKeys.map(k=>[k,ports[k]])),
  outTags:[2,3,4],requiredOutputs:[2],faults:latchFaults,
  pinsFor:cpu=>cpus[cpu].pins
 }
}
export const portName=k=>ports[k].join(' · ')
export const contact=(tag=0,nc=false)=>({tag,nc})
export const rung=(out=2)=>({rows:[[]],out})
export function project(cpu=0,loaded=true,course=0){
 if(course===1){
  return {
   course:1,cpu,
   installed:loaded?[...revIds]:[],
   wires:loaded?revLinks.map(e=>[...e]):[],
   program:loaded?[
    {rows:[[contact(1),contact(0),contact(4,true)],[contact(1),contact(3),contact(4,true)]],out:3},
    {rows:[[contact(1),contact(2),contact(3,true)],[contact(1),contact(4),contact(3,true)]],out:4}
   ]:[rung(3),rung(4)]
  }
 }
 return {cpu,installed:loaded?[...ids]:[],wires:loaded?links.map(e=>[...e]):[],
  program:loaded?[{rows:[[contact(1),contact()],[contact(1),contact(2)]],out:2}]:[rung()]}
}
// Terminals sharing a net are interchangeable. Extra cross-net edges are rejected.
export function graph(wires,course=0){
 const cfg=courseConfig(course)
 const roots=Object.fromEntries(Object.keys(cfg.ports).map(k=>[k,k]))
 for(const [a,b] of wires){
  if(!(a in roots)||!(b in roots))continue
  const old=roots[b]
  for(const k in roots) if(roots[k]===old) roots[k]=roots[a]
 }
 return (a,b)=>a in roots&&b in roots&&roots[a]===roots[b]
}
const references={0:graph(links,0),1:graph(revLinks,1)}
export function validate(p){
 const course=p.course===1?1:0
 const cfg=courseConfig(course)
 const reference=references[course]
 const same=graph(p.wires,course)
 const bad=p.wires.filter(([a,b])=>!reference(a,b))
 const missing=cfg.links.filter(([a,b])=>!same(a,b))
 const absent=cfg.ids.filter(k=>!p.installed.includes(k))
 const errors=[]
 if(same('p','n')) errors.push('电源两极短接，已锁定仿真')
 if(absent.length) errors.push('未安装 '+absent.join('、'))
 if(bad.length) errors.push('存在 '+bad.length+' 条跨网络错线')
 if(missing.length) errors.push('缺少 '+missing.length+' 处必要连接')
 const outputs=new Set(),program=[]
 p.program.forEach(({rows,out},index)=>{
  if(!rows.length||rows.some(r=>!r.length))program.push('程序段 '+(index+1)+' 有空支路')
  if(outputs.has(out))program.push('重复线圈 %'+cfg.tags[out])
  outputs.add(out)
 })
 for(const req of cfg.requiredOutputs){
  if(!outputs.has(req))program.push('缺少 %'+cfg.tags[req]+' 输出线圈')
 }
 return {absent,bad,missing,errors,program,ok:!errors.length&&!program.length}
}
export const blank=(course=0)=>course===1?[false,false,false,false,false,false]:[false,false,false,false,false]
export function scan(program,previous,start,stop,fault='',rev=false,course=0){
 const bits=course===1
  ?[start&&fault!=='start',!stop&&fault!=='stop',rev&&fault!=='rev',...previous.slice(3)]
  :[start&&fault!=='start',!stop&&fault!=='stop',...previous.slice(2)]
 for(const {rows,out} of program){
  bits[out]=rows.some(row=>row.length>0&&row.every(c=>bits[c.tag]!==c.nc))
 }
 return bits
}
export function grade(p){
 const course=p.course===1?1:0
 const {errors,program,absent}=validate(p)
 const ready=!errors.length&&!program.length
 if(course===1){
  let bits=blank(1)
  function step(start,stop,rev,checkFn){
   let ok=true
   for(let i=0;i<8;i++){bits=scan(p.program,bits,start,stop,'',rev,1);if(!checkFn(bits))ok=false}
   return ok
  }
  const idle=step(false,false,false,b=>!b[3]&&!b[4])
  const fwdOn=step(true,false,false,b=>b[3]&&!b[4])
  const fwdHold=step(false,false,false,b=>b[3]&&!b[4])
  const blockRev=step(false,false,true,b=>!(b[3]&&b[4]))
  const stopAfterFwd=step(false,true,false,b=>!b[3]&&!b[4])
  bits=blank(1)
  const revOn=step(false,false,true,b=>!b[3]&&b[4])
  const revHold=step(false,false,false,b=>!b[3]&&b[4])
  const blockFwd=step(true,false,false,b=>!(b[3]&&b[4]))
  const stopAfterRev=step(false,true,false,b=>!b[3]&&!b[4])
  bits=blank(1)
  const bothSafe=step(true,false,true,b=>!(b[3]&&b[4]))
  const stopOverFwd=step(true,true,false,b=>!b[3]&&!b[4])
  const stopOverRev=step(false,true,true,b=>!b[3]&&!b[4])
  return [
   ['装齐八件设备',15,!absent.length],
   ['控制回路完整、无错线',20,!errors.length],
   ['程序编译通过',10,!program.length],
   ['正转启停与自保持有效',15,ready&&idle&&fwdOn&&fwdHold&&stopAfterFwd],
   ['反转启停与自保持有效',15,ready&&revOn&&revHold&&stopAfterRev],
   ['正反转互锁有效（不双吸合）',15,ready&&blockRev&&blockFwd&&bothSafe],
   ['停止优先有效',10,ready&&stopOverFwd&&stopOverRev]
  ]
 }
 let bits=blank()
 function test(start,stop,on){
  let ok=true
  for(let i=0;i<8;i++){bits=scan(p.program,bits,start,stop);if(bits[2]!==on) ok=false}
  return ok
 }
 const idle=test(false,false,false),fire=test(true,false,true),hold=test(false,false,true)
 const halt=test(false,true,false),reset=test(false,false,false),priority=test(true,true,false)
 const restart=test(false,false,false)
 return [
  ['装齐六件设备',15,!absent.length],
  ['控制回路完整、无错线',25,!errors.length],
  ['程序编译通过',10,!program.length],
  ['上电静止，按启动运行',15,ready&&idle&&fire],
  ['松开启动后保持运行',15,ready&&fire&&hold],
  ['停止有效，释放后保持停止',10,ready&&hold&&halt&&reset],
  ['同时按下时停止优先',10,ready&&fire&&priority&&restart]
 ]
}
