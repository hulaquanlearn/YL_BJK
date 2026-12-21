import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as Vue from 'vue'
import { compile } from '@vue/compiler-dom'
import { engineeringHomePath } from '../src/utils/feature-access.mjs'

const source = file => fs.readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')

test('窄屏快捷导航只渲染可见板块并按对应卡片定位',()=>{
  const home=source('views/Portal.vue')
  const nav=home.match(/<nav [^>]*class="park-jump"[\s\S]*?<\/nav>/)[0]
  const render=new Function('Vue',compile(nav,{mode:'function'}).code)(Vue)
  const names=['spare','engineering','work']
  const cards=[...home.matchAll(/<article v-if="hasEntries\((\w+)\)" ref="(\w+)"/g)]
  assert.deepEqual(cards.map(m=>[m[1],m[2]]),names.map(n=>[n+'Paths',n+'Card']))
  for(const visible of [names,['spare','work'],['engineering','work'],['work']]){
    const hits=[]
    const ctx={immersive:true,expanded:false,hasEntries:n=>visible.includes(n),jumpTo:card=>hits.push(card)}
    for(const n of names){ctx[n+'Paths']=n;ctx[n+'Card']=n}
    const buttons=render(ctx,[]).children.filter(v=>v.type==='button')
    for(const button of buttons)button.props.onClick()
    assert.deepEqual(hits,visible)
  }
})

test('园区在工作台内展示，三个中心按权限直达默认页',()=>{
  const home=source('views/Portal.vue')
  for (const n of ['App.vue','views/Portal.vue','router/index.js','utils/feature-access.mjs']) {
    assert.doesNotMatch(source(n), /park-model|FireParkModel/)
  }
  assert.match(home,/isFeatureEntryVisible\(user,'\/fire-inspection'\)&&canReadFeature/)
  assert.match(home,/data-building=/)
  assert.match(home,/ParkInquiry/)
  assert.equal(home.match(/class="center-home"/g).length,3)
  assert.equal(engineeringHomePath({role:'admin'}),'/knowledge')
  assert.equal(engineeringHomePath({role:'raw_grain',featureVisibility:{knowledge:'hide','intelligent-inquiry':'hide','agv-vehicles':'hide','robot-program':'hide'}}),'/portal')
})
test('园区按北京时间自动切换照明', async()=>{
  const {parkLight}=await import('../src/utils/park-solar.mjs')
  for(const month of [0,5,11]){
    assert.equal(parkLight(Date.UTC(2026,month,12,4)).day,true)
    assert.equal(parkLight(Date.UTC(2026,month,12,16)).day,false)
  }
})
