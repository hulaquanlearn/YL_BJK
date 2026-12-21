import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import * as Vue from 'vue'
import {parse,compileScript} from '@vue/compiler-sfc'
import {renderToString} from '@vue/server-renderer'
import * as evidence from '../src/utils/model-evidence.mjs'
import * as observations from '../src/utils/model-observation.mjs'
import * as bound from '../src/utils/bound-part-model.mjs'
import * as documents from '../src/utils/spare-documents.mjs'
import * as variants from '../src/utils/part-model-variants.mjs'

const url=new URL('../src/components/PartModelDetail.vue',import.meta.url)
const source=fs.readFileSync(url,'utf8')
const {descriptor}=parse(source,{filename:url.pathname})
const code=compileScript(descriptor,{id:'part-reference-preview',inlineTemplate:true}).content
 .replace(/^import\s*\{([^}]+)\}\s*from\s*['"]([^'"]+)['"];?/gm,(_all,names,module)=>`const {${names.replace(/\s+as\s+/g,':')}}=modules[${JSON.stringify(module)}];`)
 .replace('export default','globalThis.Component=')

async function harness(part){
 const captured=[]
 const Preview={inheritAttrs:false,setup(_props,{attrs}){captured.push({...attrs});return()=>Vue.h('figure',{'data-model':attrs['model-url']})}}
 const context=vm.createContext({modules:{vue:{...Vue,defineAsyncComponent:()=>Preview},'../utils/model-evidence.mjs':evidence,'../utils/model-observation.mjs':observations,'../utils/bound-part-model.mjs':bound,'../utils/spare-documents.mjs':documents,'../utils/part-model-variants.mjs':variants,'../utils/feature-access.mjs':{canReadFeature:()=>false},'../auth':{getUser:()=>null}}})
 vm.runInContext(code,context)
 const props=Vue.reactive({part,compact:false})
 const render=context.Component.setup(props,{expose(){}})
 const vnode=()=>render({},[])
 const html=()=>renderToString(Vue.createSSRApp({render:vnode}))
 return {captured,html}
}

test('evidence precedes the model and cannot turn a pending item into an installation drawing',async()=>{
 const {html}=await harness({categoryModelId:217,categoryModelUrl:'/models/pending-20261009/505018939.glb'})
 const rendered=await html()
 assert.match(rendered,/外形待核对/)
 assert.match(rendered,/sew-kaz67-2026.pdf/)
 assert.ok(rendered.indexOf('安装尺寸以原厂图纸或实测为准')>=0 && rendered.indexOf('安装尺寸以原厂图纸或实测为准')<rendered.indexOf('<figure'))
})

test('pending bound model is displayed immediately',async()=>{
 const part={id:1,categoryModelUrl:'/models/ledger-20261008/13.glb',categoryModelName:'参考模型'}
 const h=await harness(part)
 assert.doesNotMatch(await h.html(),/查看三维参考/)
 assert.equal(h.captured[0]['model-url'],part.categoryModelUrl)
 assert.equal(h.captured[0]['allow-unreviewed'],true)
 assert.equal(bound.partModelNeedsReview(part),true)
 assert.equal(bound.partModelReviewed(part),false)
})

test('missing model has no inspection button and does not borrow a model',async()=>{
 const h=await harness({id:1,categoryModelUrl:''})
 assert.doesNotMatch(await h.html(),/查看三维参考/)
 assert.equal(h.captured.length,0)
})
