import test from 'node:test'
import assert from 'node:assert/strict'
import {canReadFeature} from '../src/utils/feature-access.mjs'
import {appPathAllowed} from '../src/app/surface.mjs'
import {isMobileNavigationAllowed, mobileWorkspaceEnabled} from '../src/utils/mobile-workspace.mjs'

test('the shared inbox is independent of workshop permissions on browser and native routes',()=>{
  for(const user of [
    {role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'employee'},
    {role:'brewing'}, {role:'qu_making'},
    {role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'maintenance',featurePermissions:{'repair-orders':'deny'}}
  ]){
    assert.equal(canReadFeature(user,'/messages'),true)
    const allowed=!user.featurePermissions
    assert.equal(canReadFeature(user,'/repair-orders'),allowed)
    assert.equal(appPathAllowed('/messages',user),true)
    for (const nativeAndroid of [true,false]){
      assert.ok(isMobileNavigationAllowed(user,'/messages',{nativeAndroid}))
      assert.ok(!isMobileNavigationAllowed(user,'/messages?redirect=/account',{nativeAndroid}))
      assert.equal(isMobileNavigationAllowed(user,'/repair-orders',{nativeAndroid}),allowed)
    }
  }
  assert.ok(!isMobileNavigationAllowed(null,'/messages'))
  assert.ok(mobileWorkspaceEnabled({userAgent:'DigitalWorkbenchHarmony/1.0'}))
})
