import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'
import * as Vue from 'vue'
import { compile } from '@vue/compiler-dom'
import { renderToString } from '@vue/server-renderer'
import { inventoryDetailBack, isKnowledgeAssistantPage, returnFromKnowledgeAssistant, mobileAccountLinks, mobileModules, mobileWorkspaceEnabled } from '../src/utils/mobile-workspace.mjs'
import { provideAppPullRefresh, useAppPullGesture } from '../src/app/pull-refresh.mjs'

const read = file => fs.readFileSync(new URL('../src/' + file, import.meta.url), 'utf8')
const mobileSource = read('app/AppShell.vue'), statusSource = read('components/ServiceStatus.vue')
const render = source => new Function('Vue', compile(source.match(/<template>([\s\S]*?)<\/template>\s*<script/)[1], { mode: 'function' }).code)(Vue)
const script = source => source.match(/<script setup>([\s\S]*?)<\/script>/)[1].replace(/^import .+$/gm, '')
const ServiceStatus = { props: { status: { type: String, default: 'checking' } }, render: render(statusSource), setup(props) { const context = { defineProps: () => props, computed: Vue.computed }; vm.runInNewContext(script(statusSource) + '\nglobalThis.state = {state,label}', context); return context.state } }
async function renderPhone({ health = 'online', search = '', home = true, tab = '', assistant = false, user = { id: 1, role: 'admin', username: 'admin', displayName: '测试员' } } = {}) {
  const props = { enabled: true, user, modules: mobileModules(user,{fullCatalog:true}), role: '系统管理员', health }
  const path = tab ? '/account' : assistant ? '/knowledge' : home ? '/portal' : '/inventory'
  const query = tab ? {tab} : assistant ? {assistant:'1'} : {}
  const route = { path, fullPath: Object.keys(query).length ? path+'?'+new URLSearchParams(query) : path, query, meta: { portal: home && !tab && !assistant, title: assistant?'知识库':'库存总览' } }
  const component = { render: render(mobileSource), setup() {
    const context = {
      defineProps: () => props, defineEmits:()=>()=>{}, useRoute: () => route,
      inventoryDetailBack, isKnowledgeAssistantPage, returnFromKnowledgeAssistant, mobileAccountLinks, provideAppPullRefresh, useAppPullGesture,
      useRouter:()=>({options:{history:{state:{}}},back(){},push(){}}),
      computed: Vue.computed, ref: Vue.ref, watch: Vue.watch, onBeforeUnmount: Vue.onBeforeUnmount,
      navigator: { userAgent: 'Mozilla/5.0 iPhone Mobile' }
    }
    vm.runInNewContext(script(mobileSource) + '\nglobalThis.state = {enabled:props.enabled,user:props.user,modules:props.modules,role:props.role,health:props.health,route,router,canReturnToPart,knowledgeAssistantPage,returnFromKnowledgeAssistant,search,catalogVisible,home,initial,accountLinks,currentGroup,catalogGroups,filteredModules,groupLabels,showAccessHint,legacyNative,nativeAndroid,closeCatalog,accountTabTitle,activeRefresh,pull,startPull,movePull,endPull,cancelPull}',context)
    context.state.search.value = search
    return context.state
  } }
  const app = Vue.createSSRApp(component)
  app.config.warnHandler = () => {}
  app.component('ServiceStatus', ServiceStatus)
  app.component('RouterLink', { props: ['to'], setup: (props, { slots }) => () => Vue.h('a', { href: props.to }, slots.default?.()) })
  app.component('ElInput', { setup: () => () => Vue.h('input') })
  app.component('ElEmpty', { props: ['description'], setup: props => () => Vue.h('p', props.description) })
  app.component('ElDrawer', { props: ['modelValue'], setup: (props, { slots }) => () => props.modelValue ? Vue.h('aside', slots.default?.()) : null })
  app.component('ElIcon', { setup: (_props, { slots }) => () => Vue.h('i', slots.default?.()) })
  return renderToString(app)
}

test('App account subpages show their title and return to My', async () => {
  const html = await renderPhone({ tab: 'users' })
  assert.match(html, /<h1>账号管理<\/h1>/)
  assert.match(html, /<a href="\/account"[^>]*aria-label="返回我的"/)
})

test('the phone knowledge assistant has one page title and one back control', async () => {
  const html = await renderPhone({ assistant: true })
  assert.equal((html.match(/<h1>知识问答<\/h1>/g) || []).length, 1)
  assert.equal((html.match(/aria-label="返回知识库"/g) || []).length, 1)
  assert.doesNotMatch(html, /aria-label="返回工作台"|aria-label="打开功能目录"/)
})

test('desktop narrow windows remain the website while real narrow phones keep the mobile workspace', () => {
  const desktop = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/141.0.0.0 Safari/537.36'
  for (const width of [944, 760, 640, 390]) assert.equal(mobileWorkspaceEnabled({ userAgent: desktop, narrow: width <= 760, coarse: false }), false, String(width))
  assert.equal(mobileWorkspaceEnabled({ userAgent: 'Mozilla/5.0 iPhone Mobile', narrow: true }), true)
  assert.equal(mobileWorkspaceEnabled({ userAgent: 'Mozilla/5.0 Android Mobile', narrow: true }), true)
  assert.equal(mobileWorkspaceEnabled({ userAgent: desktop, narrow: true, coarse: true }), true)
  assert.equal(mobileWorkspaceEnabled({ userAgent: desktop, narrow: false, coarse: true }), false)
  assert.equal(mobileWorkspaceEnabled({ userAgent: 'DigitalWorkbenchAndroid/1.9.10-android.5', narrow: false }), true)
  assert.equal(mobileWorkspaceEnabled({ userAgent: 'DigitalWorkbenchAndroid/1.9.10-android.5', narrow: true, embedded: true }), false)
})
test('mobile home has one service status beside the avatar, with greeting and duplicate quick cards removed', async () => {
  const html = await renderPhone()
  assert.equal((html.match(/class="service-status /g) || []).length, 1)
  const header = html.match(/<header[\s\S]*?<\/header>/)[0]
  assert.match(header, /mobile-header-actions[\s\S]*服务正常[\s\S]*mobile-account-avatar/)
  assert.doesNotMatch(html, /你好|mobile-direct-actions|现场常用/)
  assert.match(html, /aria-label="查找业务功能"/)
  for (const label of ['备件管理', '智能工作中心', '工作管理', '库存总览', '3D 库位', '维修记录']) assert.ok(html.includes(label), label)
  const homeContent = html.match(/<main[\s\S]*?<\/main>/)[0]
  assert.match(homeContent, /智能工作中心[\s\S]*?href="\/knowledge"[\s\S]*?href="\/intelligent-inquiry"[\s\S]*?智能问询/)
  assert.equal((homeContent.match(/href="\/inventory"/g) || []).length, 1)
  assert.equal((homeContent.match(/href="\/warehouse-3d"/g) || []).length, 1)
})
test('feature search still filters business entries after removing shortcut cards', async () => {
  const html = await renderPhone({ search: '消防' })
  assert.match(html, /消防点检/); assert.doesNotMatch(html, /href="\/inventory"[^>]*>[\s\S]*?库存总览/)
  const noMatch = await renderPhone({ search: '不存在的功能' })
  assert.match(noMatch, /没有匹配的功能/)
})
test('phone shows locked feature controls without granting a link or showing admin panels', async () => {
  const user = {id:2,role:'viewer',staffWorkshopCode:'raw_grain',staffPosition:'employee'}
  const html = await renderPhone({user})
  assert.match(html, /<button[^>]+class="is-locked"[^>]+aria-disabled="true"[^>]*>.*?<span>维修记录<\/span>/)
  assert.doesNotMatch(html, /href="\/maintenance-records"|href="\/account\?tab=/)
  assert.match(html, /href="\/intelligent-inquiry"/)
  assert.doesNotMatch(html, /href="\/knowledge"/)
  assert.match(html, /href="\/fire-inspection"/)
  const admin = await renderPhone()
  assert.match(admin, /href="\/maintenance-records"/)
  assert.match(admin, /href="\/account\?tab=usage"/)
  assert.match(admin, /href="\/account\?tab=users"/)
})
test('service status preserves online, failure and preview states without an independent network request', async () => {
  for (const [status, label] of [['online', '服务正常'], ['offline', '服务异常'], ['preview', '本地预览'], ['unknown', '正在连接']]) {
    const app = Vue.createSSRApp({ render: () => Vue.h(ServiceStatus, { status }) })
    app.config.warnHandler = () => {}
    const html = await renderToString(app)
    assert.match(html, /role="status"/); assert.ok(html.includes(label), label)
  }
  assert.doesNotMatch(statusSource, /getHealth|fetch\(|setInterval/)
  const app = read('App.vue'), portal = read('views/Portal.vue')
  assert.equal((app.match(/await getHealth\(\)/g) || []).length, 1)
  assert.match(app, /topbar-actions">\s*<ServiceStatus[\s\S]*?class="workspace-switch"[\s\S]*?class="account-chip"/)
  assert.match(portal, /portal-account-actions"><ServiceStatus[\s\S]*?class="portal-account"/)
})
test('removed shortcut data and styles do not remain in the active mobile shell', () => {
  assert.doesNotMatch(mobileSource, /quickLinks|mobile-direct-actions|你好|toLocaleDateString/)
  assert.doesNotMatch(read('mobile-app.css'), /mobile-direct-actions/)
})
