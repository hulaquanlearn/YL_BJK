import test from 'node:test'
import assert from 'node:assert/strict'
import {isPageAssetError,watchSlowNavigation} from '../src/utils/page-load-error.mjs'
test('expired page assets have a recoverable refresh prompt without treating permissions as version errors',()=>{
 for(const message of ['Failed to fetch dynamically imported module: /assets/old.js','Importing a module script failed.','error loading dynamically imported module','Loading chunk 5 failed.'])assert.equal(isPageAssetError(new Error(message)),true)
 for(const message of ['权限不足','Request failed with status code 403','Failed to fetch',''])assert.equal(isPageAssetError(new Error(message)),false)
})

test('a slow page notice follows the latest navigation and clears on completion or error',async()=>{
 const hooks={}, router={
  beforeEach:fn=>hooks.start=fn,afterEach:fn=>hooks.done=fn,onError:fn=>hooks.error=fn
 }
 let active=0
 const tick=()=>new Promise(resolve=>setTimeout(resolve,10))
 watchSlowNavigation(router,()=>{active++;return {close(){active--}}},1)
 const first={},second={}
 hooks.start(first)
 hooks.done(first)
 await tick()
 assert.equal(active,0)
 hooks.start(first)
 await tick()
 assert.equal(active,1)
 hooks.start(second)
 assert.equal(active,0)
 hooks.done(first)
 await tick()
 assert.equal(active,1)
 hooks.error(new Error('offline'),second)
 assert.equal(active,0)
})
