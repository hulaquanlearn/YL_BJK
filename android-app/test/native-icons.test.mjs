import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const java=path.join(process.env.JAVA_HOME||path.join(root,'.local/jdk21/jdk-21.0.12.1+1'),'bin')
const source=fs.readFileSync(path.join(root,'app/src/main/java/cn/digitalworkbench/mobile/NativeIcons.java'),'utf8')
const expected={'/inventory':'inventory','/movements':'movement','/replenishment':'cart','/tool-ledger':'toolbox','/warehouse-3d':'layers','/inventory-count':'camera','/check':'check','/robot-program':'robot','/knowledge':'book','/intelligent-inquiry':'inquiry','/fire-inspection':'fire','/repair-orders':'repair','/maintenance-records':'maintenance','/professional-inspection':'inspection','/agv-vehicles':'agv','/control-passwords':'password','/account':'person'}
const hiddenRoutes=['/statistics','/model-library','/data-quality']
test('actual Java route mappings are semantic, unique, query-safe and have distinct vector assets',()=>{
 const scratch=fs.mkdtempSync(path.join(os.tmpdir(),'native-icons-'))
 const resources=[...new Set([...source.matchAll(/R\.drawable\.(\w+)/g)].map(m=>m[1]))]
 const files={
  'android/content/Context.java':'package android.content; public class Context {}',
  'android/widget/ImageView.java':'package android.widget; public class ImageView { public static final int IMPORTANT_FOR_ACCESSIBILITY_NO=2; public enum ScaleType {FIT_CENTER} public ImageView(android.content.Context c){} public void setImageResource(int n){} public void setColorFilter(int n){} public void setScaleType(ScaleType s){} public void setImportantForAccessibility(int n){} }',
  'cn/digitalworkbench/mobile/NativeIcons.java':source,
  'cn/digitalworkbench/mobile/R.java':`package cn.digitalworkbench.mobile; final class R {static final class drawable {${resources.map((r,i)=>`static final int ${r}=${i+1};`).join('')}}}`,
  'cn/digitalworkbench/mobile/JointReviewChecks.java':`package cn.digitalworkbench.mobile; public class JointReviewChecks {public static void main(String[] args){java.util.Set<Integer> seen=new java.util.HashSet<>();${Object.entries(expected).map(([route,type])=>`for(String suffix:new String[]{"","?search=check&next=/knowledge","#account"})if(!"${type}".equals(NativeIcons.forPath("${route}"+suffix)))throw new AssertionError("${route}"+suffix);if(!seen.add(NativeIcons.resource(NativeIcons.forPath("${route}"))))throw new AssertionError("Duplicate resource: ${route}");`).join('')}for(String unknown:new String[]{${hiddenRoutes.map(route=>JSON.stringify(route)).join(',')},"/unknown","/inventory-other","/checks","",null})if(!"grid".equals(NativeIcons.forPath(unknown)))throw new AssertionError("Unexpected custom icon: "+unknown);System.out.println("Native routes, query handling and default icon passed");}}`
 }
 const paths=Object.entries(files).map(([name,value])=>{const p=path.join(scratch,name);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,value);return p})
 // Reuse the existing read-only in-memory compiler: no JVM class-file writes.
 const result=spawnSync(path.join(java,'java'+(process.platform==='win32'?'.exe':'')),[path.join(root,'test/joint-review-jvm-probe.java'),scratch,...paths],{stdio:'inherit'})
 assert.equal(result.status,0,'actual Java icon behavior check')
 const shapes=resources.map(name=>{
  const xml=fs.readFileSync(path.join(root,'app/src/main/res/drawable',name+'.xml'),'utf8')
  assert.match(xml,/<vector /);assert.match(xml,/android:pathData="[^"]+"/)
  assert.match(xml,/android:strokeWidth="1.8"/)
  return [...xml.matchAll(/android:pathData="([^"]+)"/g)].map(m=>m[1]).join('|')
 })
 assert.equal(new Set(shapes).size,resources.length,'resource names must not conceal duplicated paths')
})
test('explicit route icons match the native catalog and all entry surfaces use them',()=>{
 const catalog=fs.readFileSync(path.join(root,'../spare-parts-web-release/src/utils/mobile-workspace.mjs'),'utf8')
 const paths=[...catalog.match(/nativeFieldPaths=new Set\(\[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1])
 const mapped=[...source.matchAll(/case "(\/[^"]+)":return/g)].map(m=>m[1])
 assert.deepEqual(mapped.toSorted(),[...paths,'/account'].toSorted())
 const home=fs.readFileSync(path.join(root,'app/src/main/java/cn/digitalworkbench/mobile/NativeHome.java'),'utf8')
 assert.match(home,/NativeIcons\.forPath\(p\)/)
 assert.match(home,/NativeIcons\.forPath\(path\)/)
 const appInfo=fs.readFileSync(path.join(root,'app/src/main/java/cn/digitalworkbench/mobile/AppInfo.java'),'utf8')
 const updater=fs.readFileSync(path.join(root,'app/src/main/java/cn/digitalworkbench/mobile/AppUpdater.java'),'utf8')
 assert.match(appInfo,/UPDATE_ENTRY\s*=\s*"检查更新与下载"/)
 assert.match(home,/option\(group\(body,"应用"\),"refresh",AppInfo\.UPDATE_ENTRY,[^;]*actions::updates\)/)
 assert.doesNotMatch(home,/(?:setting|option)\([^;]*?"(?:下载 App|检查更新)",/)
 assert.match(updater,/AppDownload\.show\(activity\)/)
})
test('native visual-review fixture covers the current catalog once without retired or web-only entries',()=>{
 const catalog=fs.readFileSync(path.join(root,'../spare-parts-web-release/src/utils/mobile-workspace.mjs'),'utf8')
 const current=[...catalog.match(/nativeFieldPaths=new Set\(\[([^\]]+)\]/)[1].matchAll(/'([^']+)'/g)].map(m=>m[1])
 const review=fs.readFileSync(path.join(root,'app/src/androidTest/java/cn/digitalworkbench/mobile/UxReviewSurface.java'),'utf8')
 const literal=review.match(/JSONObject data=new JSONObject\(("(?:\\.|[^"\\])*")\);/)
 assert.ok(literal,'synthetic review fixture must be present')
 const fixture=JSON.parse(JSON.parse(literal[1]))
 const routes=fixture.modules.flatMap(m=>m.links.map(l=>l.path))
 assert.equal(new Set(routes).size,routes.length,'no repeated review tiles')
 assert.deepEqual(routes.toSorted(),current.toSorted(),'review the actual native catalog, not web-only functions')
 for(const module of fixture.modules)assert.ok(module.links.some(l=>l.path===module.path),'group entry must not add another review tile')
})
