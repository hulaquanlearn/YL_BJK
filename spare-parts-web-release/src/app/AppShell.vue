<template>
  <div ref="shell" :class="{ 'mobile-workspace': enabled, 'mobile-home-page': enabled && home, 'app-task-page': enabled && !home && route.path!=='/account' }"
    @touchstart.passive="startPull" @touchmove="movePull" @touchend="endPull" @touchcancel="cancelPull">
    <header v-if="enabled && !nativeAndroid && route.path!=='/maintenance-records' && route.path!=='/professional-inspection'" class="mobile-app-header">
      <button v-if="knowledgeAssistantPage" type="button" class="mobile-icon-button" aria-label="返回知识库" @click="returnFromKnowledgeAssistant(router)"><el-icon><ArrowLeft /></el-icon></button>
      <button v-else-if="canReturnToPart" type="button" class="mobile-icon-button" aria-label="返回备件详情" @click="router.back()"><el-icon><ArrowLeft /></el-icon></button>
      <router-link v-else-if="!home" class="mobile-icon-button" :to="accountTabTitle?'/account':'/portal'" :aria-label="accountTabTitle?'返回我的':'返回工作台'"><el-icon><ArrowLeft /></el-icon></router-link>
      <span v-else class="mobile-app-mark"><el-icon><Grid /></el-icon></span>
      <div class="mobile-app-title"><h1>{{ home ? '数字工作台' : knowledgeAssistantPage ? '知识问答' : accountTabTitle || route.meta.title }}</h1></div>
      <div class="mobile-header-actions"><MessageBell v-if="route.path!=='/messages'" /><button v-if="route.path==='/account'" class="mobile-icon-button" type="button" aria-label="退出登录" @click="$emit('logout')"><el-icon><SwitchButton /></el-icon></button><button v-if="!knowledgeAssistantPage" class="mobile-icon-button" type="button" aria-label="打开功能目录" @click="catalogVisible = true"><el-icon><Menu /></el-icon></button><ServiceStatus v-if="home" :status="health" /><router-link v-if="home" to="/account" class="mobile-account-avatar" aria-label="个人中心"><ProfileAvatar :user="user" /></router-link></div>
    </header>
    <div v-if="enabled && activeRefresh" class="app-pull-status" :class="{'is-refreshing':pull.refreshing}" :style="{height:pull.distance+'px'}" role="status" aria-live="polite">
      <span v-if="pull.distance"><el-icon v-if="pull.refreshing" class="is-loading"><Refresh /></el-icon><span v-else aria-hidden="true">↓</span>{{pull.refreshing?'正在刷新…':pull.ready?'松开刷新':'下拉刷新'}}</span>
    </div>

    <main v-if="enabled && home" class="mobile-home-content">
      <el-input v-model="search" class="mobile-feature-search" placeholder="查找功能，例如库存、消防" clearable aria-label="查找业务功能"><template #prefix><el-icon><Search /></el-icon></template></el-input>
      <section v-for="group in filteredModules" :key="group.id" class="mobile-feature-group" :class="group.id">
        <div class="mobile-group-heading"><span class="mobile-group-icon"><el-icon><component :is="group.icon" /></el-icon></span><div><h2>{{ group.title }}</h2></div></div>
        <div class="mobile-feature-grid">
          <template v-for="link in group.links" :key="link.path">
            <button v-if="link.disabled" type="button" class="is-locked" :aria-label="link.label+'，查看权限'" @click="showAccessHint(link)"><el-icon><component :is="link.icon" /></el-icon><span>{{ link.label }}</span><el-icon><Lock /></el-icon></button>
            <router-link v-else :to="link.path"><el-icon><component :is="link.icon" /></el-icon><span>{{ link.label }}</span><el-icon><ArrowRight /></el-icon></router-link>
          </template>
        </div>
      </section>
      <el-empty v-if="search && !filteredModules.length" description="没有匹配的功能，换个关键词试试" />
      <section class="mobile-account-links"><h2>我的工作台</h2><router-link v-for="link in accountLinks" :key="link.path" :to="link.path"><el-icon><component :is="link.icon" /></el-icon><span>{{ link.label }}</span><el-icon><ArrowRight /></el-icon></router-link></section>
      <!-- Compatibility contract for installed android.1–5 clients; never shown as phone UI. -->
      <div v-if="legacyNative" class="workbench mobile-legacy-portal" hidden aria-hidden="true"><div class="portal-account"><small>{{ role }}</small></div><article v-for="group in catalogGroups" :key="group.id" class="module-card"><h2>{{ group.title }}</h2><p>{{ group.description }}</p><a class="module-enter" :href="group.path">{{ group.enter }}</a><nav class="workspace-links"><a v-for="link in group.links" :key="link.path" :href="link.path">{{ link.label }}</a></nav></article></div>
    </main>
    <slot v-else />

    <nav v-if="enabled && !nativeAndroid && (home || route.path==='/account')" class="mobile-bottom-nav" aria-label="App 主导航">
      <router-link to="/portal" :class="{ 'is-active': home }"><el-icon><Grid /></el-icon><span>首页</span></router-link>
      <template v-for="group in catalogGroups" :key="group.id">
        <router-link v-if="group.path!=='/portal'" :to="group.path" :class="{ 'is-active': currentGroup?.id === group.id }"><el-icon><component :is="group.icon" /></el-icon><span>{{ groupLabels[group.id] }}</span></router-link>
      </template>
      <router-link to="/account" :class="{ 'is-active': route.path === '/account' }"><el-icon><User /></el-icon><span>我的</span></router-link>
    </nav>

    <el-drawer v-model="catalogVisible" title="功能目录" direction="btt" size="min(78dvh,640px)" class="mobile-catalog-drawer" :before-close="closeCatalog">
      <div v-for="group in catalogGroups" :key="group.id" class="mobile-catalog-group">
        <h3>{{ group.title }}</h3>
        <div class="mobile-feature-grid">
          <template v-for="link in group.links" :key="link.path">
            <button v-if="link.disabled" type="button" class="is-locked" :aria-label="link.label+'，查看权限'" @click="showAccessHint(link)"><el-icon><component :is="link.icon" /></el-icon><span>{{ link.label }}</span><el-icon><Lock /></el-icon></button>
            <router-link v-else :to="link.path" @click="catalogVisible=false"><el-icon><component :is="link.icon" /></el-icon><span>{{ link.label }}</span><el-icon><ArrowRight /></el-icon></router-link>
          </template>
        </div>
      </div>
      <div class="mobile-catalog-group"><h3>我的</h3><div class="mobile-feature-grid"><router-link v-for="link in accountLinks" :key="link.path" :to="link.path" @click="catalogVisible=false"><el-icon><component :is="link.icon" /></el-icon><span>{{link.label}}</span><el-icon><ArrowRight /></el-icon></router-link></div></div>
    </el-drawer>
  </div>
</template>

<script setup>
import ProfileAvatar from '../components/ProfileAvatar.vue'
import MessageBell from '../components/MessageBell.vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { inventoryDetailBack, mobileAccountLinks, isKnowledgeAssistantPage, returnFromKnowledgeAssistant } from '../utils/mobile-workspace.mjs'
import ServiceStatus from '../components/ServiceStatus.vue'
import { provideAppPullRefresh, useAppPullGesture } from './pull-refresh.mjs'
const props=defineProps({enabled:Boolean,user:Object,modules:{type:Array,default:()=>[]},role:String,health:{type:String,default:'checking'}})
defineEmits(['logout'])
const route=useRoute(),router=useRouter(),search=ref(''),catalogVisible=ref(false)
const canReturnToPart=computed(()=>inventoryDetailBack(route,router.options.history.state))
const knowledgeAssistantPage=computed(()=>isKnowledgeAssistantPage(route))
const home=computed(()=>Boolean(route.meta.portal))
const catalogGroups=computed(()=>props.modules)
const accountLinks=computed(()=>mobileAccountLinks(props.user))
const groupLabels={spare:'备件',engineering:'智能',work:'工作'}
const repairPages = ['/repair-orders','/maintenance-records']
const currentGroup = computed(() => props.modules.find(group => group.links.some(link =>
  link.path === route.path || repairPages.includes(link.path) && repairPages.includes(route.path)
)))
const filteredModules=computed(()=>{
  const query=search.value.trim()
  return catalogGroups.value.map(group=>({...group,links:group.links.filter(link=>
    !query || `${group.title} ${link.label}`.includes(query)
  )})).filter(group=>group.links.length)
})
const nativeBuild=Number(navigator.userAgent.match(/DigitalWorkbenchAndroid\/[^\s]*android\.(\d+)/)?.[1])
const nativeAndroid=/DigitalWorkbenchAndroid\//.test(navigator.userAgent)
const legacyNative=Boolean(nativeBuild&&nativeBuild<6)
const accountTabTitles=new Map([['profile','个人资料与账号安全'],['usage','平台用量与模型'],['users','账号管理']])
const accountTabTitle=computed(()=>route.path==='/account' ? accountTabTitles.get(route.query.tab) : undefined)
const shell=ref(null)
const activeRefresh=provideAppPullRefresh()
const pullEnabled=computed(()=>props.enabled && !catalogVisible.value)
const {pull,startPull,movePull,endPull,cancelPull}=useAppPullGesture({
  root:shell,activeRefresh,enabled:pullEnabled,resetKey:()=>route.fullPath,
  onError:error=>ElMessage.error(error?.message || '刷新失败，请重试')
})
watch([()=>props.enabled,activeRefresh],([enabled,refresh])=>{
  document.documentElement.classList.toggle('workbench-app-pull',Boolean(enabled&&refresh))
},{flush:'sync'})
onBeforeUnmount(()=>document.documentElement.classList.remove('workbench-app-pull'))
function showAccessHint(link){
  void ElMessageBox.alert((link.accessHint || '按车间和岗位授权。')+'请联系管理员。',link.label,{confirmButtonText:'知道了'}).catch(()=>{})
}
function closeCatalog(done){catalogVisible.value=false;done()}
watch(()=>route.fullPath,()=>{catalogVisible.value=false})
watch(()=>props.enabled,enabled=>{if(!enabled)catalogVisible.value=false})
</script>

<style src="../mobile-app.css"></style>
<style src="../mobile-business.css"></style>
<style src="../mobile-spare.css"></style>
<style src="../app-polish.css"></style>
<style src="./app-layout.css"></style>
<style src="./overlays.css"></style>
