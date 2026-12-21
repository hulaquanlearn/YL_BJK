import test from 'node:test'
import assert from 'node:assert/strict'
import {needsMe,repairers,workTime} from '../src/app/working-orders.mjs'

test('pending assignments are independent of read receipts and other recipients',()=>{
  const mine={mine:true,accepted_at:null}
  const other={mine:false,accepted_at:'2026-12-21 04:30:00'}
  const row={state:'working',read_at:'2026-12-21 05:00:00',targets:[mine,other]}
  assert.equal(needsMe(row),true)
  assert.equal(needsMe({...row,closed_at:'2026-12-21 06:00:00'}),false)
  assert.equal(needsMe({...row,targets:[other]}),false)
  mine.accepted_at='2026-12-21 05:30:00'
  assert.equal(needsMe(row),false)
})

test('working tickets distinguish assigned people from those who have actually accepted',()=>{
  const targets=[{person:'甲',accepted_at:null,mine:true},{person:'乙',accepted_at:'2026-12-21 04:30:00'}]
  assert.equal(repairers({targets}),'乙')
  targets[0].accepted_at='2026-12-21 05:00:00'
  assert.equal(repairers({targets}),'甲（我）、乙')
  assert.equal(repairers({targets:[]}),'暂无接单人')
})
test('work times retain a date for earlier workshop days across midnight in China',()=>{
  const now=new Date('2026-12-20T16:01:00Z')
  assert.equal(workTime('2026-12-20 16:00:00',now),'00:00')
  assert.equal(workTime('2026-12-20 15:59:00',now),'12/20 23:59')
})
