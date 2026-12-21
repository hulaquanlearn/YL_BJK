'use strict'
const { equipmentCount } = require('./inquiry-intent')
// Treat stock counts as one inquiry. The existing endpoint still handles access, scopes,
// unit semantics, follow-ups, limits and all non-stock questions.
const count=/(?:一共|总共|合计|总计)?(?:还?有|还?剩|余下?|是)?(?:多少[个件套台只根条米支包盒瓶种]?|几[个件套台只根条米支包盒瓶种])/
const other=/故障|报警|报错|异常|维修|更换过|维修记录|次数|图纸|说明书|资料|知识|手册|参数|端子|接口|输入点|输出点|接线|信号|功率|额定|电流|电压|转速|频率|阻值|温度|运行|安装|在用|在产|生产线|生产了|成本|钱|售价|价格|金额|单价|怎么|如何|原理|需要|品牌|支持|多少(?:年|月|天|分钟|秒|伏|瓦|千瓦|安|赫兹|度|次|元|公斤|千克|毫米|KW|HZ|V|A)/i
function request(body){
 if(typeof body?.question!=='string'||body.question.length>500||!['auto','inventory',undefined].includes(body.mode))return
 const q=body.question.normalize('NFKC').trim().replace(/[吗呢啊呀?。!，,？\s]+$/g,'')
 if(/库存|物料编码|多少种|补货|缺货|坏了|损坏|坏的|能用|可用/.test(q)||other.test(q))return
 const match=count.exec(q)
 if(!match)return
 if(body.mode!=='inventory'&&equipmentCount(q))return
 const remainder=(q.slice(0,match.index)+q.slice(match.index+match[0].length)).trim()
 if(!remainder||/^(?:那|它|这个|还|那它|现在|目前|当前|现在还|这款|那个)$/.test(remainder))return
 if(!/有|剩|余/.test(match[0])&&/多少$/.test(match[0])&&!/库存|备件|物料|数量|一共|总共/.test(q))return
 const types=match[0].endsWith('种')
 const question=q.replace(count,types?'有多少种':'有多少')
 if(question.length>500)return
 return {...body,mode:'inventory',question}
}
function format(result){
 if(result.kind!=='inventory'||!result.context?.subject||!Number.isInteger(result.total))return result
 const subject=result.context.subject
 const workshop=({raw_grain:'原粮车间',qu_making:'制曲车间',brewing:'酿酒车间'})[result.workshopCode]||'全部车间'
 const scope=[workshop,result.context.area,result.context.shelf&&result.context.shelf+'号货架',result.context.layer&&result.context.layer+'层'].filter(Boolean).join(' · ')
 if(result.total===0)return {...result,answer:scope+'的台账里没查到“'+subject+'”，无法确认库存数量。'}
 const rows=result.items
 if(!Array.isArray(rows)||rows.length!==result.total||rows.some(r=>!Number.isFinite(r.quantity)))return result
 const totals=new Map()
 for(const r of rows){
  const unit=String(r.unit||'').trim()||'未标单位'
  totals.set(unit,(totals.get(unit)||0)+r.quantity)
 }
 const amounts=Array.from(totals,([unit,n])=>Number(n.toFixed(4))+' '+unit).join('、')
 const noun=rows.length===1?rows[0].title:subject
 return {...result,answer:scope+'的'+noun+'库存共 '+amounts+'。'}
}
module.exports={request,format}
