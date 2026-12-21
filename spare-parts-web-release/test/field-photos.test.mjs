import {test} from 'node:test'
import assert from 'node:assert/strict'
import {prepareFieldPhotos} from '../src/utils/field-photos.mjs'
import {mobileModules} from '../src/utils/mobile-workspace.mjs'
test('maintenance work is first for field repairers without granting locked tools',()=>{
 const groups=mobileModules({role:'viewer',staffWorkshopCode:'qu_making',staffPosition:'maintenance'},{nativeAndroid:true,fullCatalog:true})
 assert.equal(groups[0].id,'work')
 assert.deepEqual(groups[0].links.slice(0,2).map(l=>l.path),['/professional-inspection','/repair-orders'])
 assert.equal(groups.flatMap(g=>g.links).find(l=>l.path==='/tool-ledger').disabled,true)
})
test('same 6 MiB gallery and camera photo use identical resizing, cleanup and total limits',async()=>{
 let closed=0
 globalThis.createImageBitmap=async()=>({width:4000,height:3000,close(){closed++}})
 globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},drawImage(){}}),toBlob(cb){assert.equal(this.width,1920);assert.equal(this.height,1440);cb(new Blob(['sample']))}})}
 const img={type:'image/jpeg',size:6*1024*1024}
 for(const label of ['维修现场','点检现场']){
  const [file]=await prepareFieldPhotos([img],[],label)
  assert.equal(file.type,'image/jpeg')
  assert.equal(file.size,6)
 }
 await assert.rejects(prepareFieldPhotos([img],[{file:{size:12*1024*1024}}],'维修现场'),/12MB/)
 await assert.rejects(prepareFieldPhotos(Array(5).fill(img),[],'维修现场'),/4张/)
 assert.equal(closed,3)
})
