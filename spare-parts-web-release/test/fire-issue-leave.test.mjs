import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=file=>readFileSync(new URL('../src/'+file,import.meta.url),'utf8')
test('issues are read-only in desktop, mobile, controller and API',()=>{
 for(const f of ['components/fire/FireIssues.vue','components/fire/FirePointDetail.vue','components/fire/FireCommonDialogs.vue','app/AppFireIssue.vue','app/AppFireIssueCard.vue','api-fire-inspection.js','utils/fire-inspection-controller.mjs']){
   assert.doesNotMatch(read(f),/待整改|待复核|登记整改|复核关闭|重新打开|openIssue\(|saveIssue\(|issueForm|put\(.{0,8}issues\//)
 }
 assert.match(read('components/fire/FireIssues.vue'),/导出异常记录/)
})
test('monthly list offers checked, pending and abnormal with no date range',()=>{
 const s=read('components/fire/FireRecords.vue')
 assert.doesNotMatch(s,/date-picker|recordDates|submittedAt/)
 for(const name of ['已点检','未点检','异常','导出未点检清单'])assert.ok(s.includes(name))
})
