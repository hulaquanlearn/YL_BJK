// A colleague taking the job doesn't acknowledge my assignment.
export function needsMe(row) {
  return !row.closed_at && row.targets.some(t=>t.mine&&!t.accepted_at)
}

// Only acknowledged assignments count as people currently repairing the equipment.
export function repairers(row) {
  return row.targets.filter(t=>t.accepted_at).map(t=>t.person+(t.mine?'（我）':'')).join('、') || '暂无接单人'
}

// The API returns UTC timestamps. Compare calendar days in the workshop's time zone.
const localDay = new Intl.DateTimeFormat('zh-CN',{
  timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit'
})
const localTime = new Intl.DateTimeFormat('zh-CN',{
  timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
})
export function workTime(stamp,now=new Date()) {
  const instant=new Date(stamp.replace(' ','T')+'Z')
  const day=localDay.format(instant)
  const clock=localTime.format(instant)
  return day===localDay.format(now)?clock:day.slice(5)+' '+clock
}
