import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import * as scope from '../src/utils/inventory-scope.mjs'
import * as guards from '../src/utils/feature-access.mjs'
const code=fs.readFileSync(new URL('../src/utils/portal-stock.mjs',import.meta.url),'utf8').replace(/^import .*$/gm,'').replaceAll('export function','function')
function run(overrides={}){
 const calls=[]
 const api=async(params,options)=>{calls.push({params,options});return {total:19,data:[{}]}}
 const context=vm.createContext({...scope,...guards,ref:value=>({value}),onMounted:f=>f(),onBeforeUnmount(){},getParts:api,getReplenishment:api,AbortController,...overrides})
 vm.runInContext(code,context)
 return {context,calls}
}
test('restricted entries make no request and an unavailable count is never zero',async()=>{
 const {context,calls}=run({canReadFeature:()=>false})
 const state=context.portalStock({role:'admin'})
 assert.equal(state.low,false)
 assert.equal(state.refill,false)
 assert.equal(calls.length,0)
 for(const total of [null,undefined,'',' ',false,-1,1.5,Infinity,2])assert.equal(context.portalCount({data:[],total}),'—')
 assert.equal(context.portalCount({data:[],total:0}),'0')
 assert.equal(context.portalCount({success:false,data:[],total:0}),'—')
})
test('shortcuts and requests share workshop and low stock filter',async()=>{
 const {context,calls}=run()
 const state=context.portalStock({role:'admin'})
 assert.equal(state.counts.value.low,'…')
 await new Promise(setImmediate)
 assert.equal(calls.length,2)
 assert.equal(state.lowRoute.path,'/inventory')
 assert.equal(state.refillRoute.path,'/replenishment')
 assert.equal(state.lowRoute.query.lowStock,'1')
 assert.equal(calls[0].params.lowStock,state.lowRoute.query.lowStock)
 assert.equal(calls[0].params.workshopCode,'raw_grain')
 assert.equal(calls[1].params.workshopCode,state.refillRoute.query.workshopCode)
 assert.equal(state.counts.value.refill,'19')
})
test('failed count does not replace the successful counter or trigger hidden requests',async()=>{
 const {context,calls}=run({getParts:async()=>{throw Error()},isFeatureEntryVisible:(_,p)=>p==='/inventory'})
 const state=context.portalStock({role:'qu_making'})
 await new Promise(setImmediate)
 assert.equal(state.counts.value.low,'—')
 assert.equal(state.lowRoute.query.workshopCode,'qu_making')
 assert.equal(state.refill,false)
 assert.equal(calls.length,0)
})
