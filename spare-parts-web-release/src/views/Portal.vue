<template>
  <main class="workbench tech-workbench">
    <header class="portal-header">
      <div class="portal-brand"><span aria-hidden="true"><el-icon><Grid /></el-icon></span><h1>数字工作台</h1></div>
      <div class="portal-account-actions"><ServiceStatus :status="health" /><el-dropdown trigger="click" @command="handleAccountCommand">
        <button class="portal-account" type="button" aria-label="账号菜单"><span class="portal-account-avatar" aria-hidden="true">{{ initial }}</span><span class="portal-account-name"><strong>{{ user?.displayName }}</strong><small>{{ roleLabel }}</small></span><el-icon aria-hidden="true"><ArrowDown /></el-icon></button>
        <template #dropdown><el-dropdown-menu><el-dropdown-item command="profile"><el-icon><User /></el-icon>个人中心</el-dropdown-item><el-dropdown-item command="logout" divided><el-icon><SwitchButton /></el-icon>退出登录</el-dropdown-item></el-dropdown-menu></template>
      </el-dropdown></div>
    </header>

    <div class="portal-content">
      <section class="module-grid" aria-label="业务中心">
        <article class="module-card spare-card">
          <span class="module-icon" aria-hidden="true"><el-icon><Box /></el-icon></span>
          <h2 id="portal-spare-title">备件管理中心</h2>
          <p>{{ showWarehouseLocation(user) ? '查库存、找备件，掌握现场库位与补货需求。' : '查询库存、存放位置和补货需求。' }}</p>
          <nav class="workspace-links" aria-labelledby="portal-spare-title">
            <router-link to="/inventory"><el-icon class="workspace-icon" aria-hidden="true"><Goods /></el-icon><span>库存总览</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="canReadFeature(user,'/replenishment')" to="/replenishment"><el-icon class="workspace-icon" aria-hidden="true"><ShoppingCart /></el-icon><span>补货清单</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="canReadFeature(user,'/movements')" to="/movements"><el-icon class="workspace-icon" aria-hidden="true"><Sort /></el-icon><span>库存流水</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="showWarehouseLocation(user)" to="/warehouse-3d"><el-icon class="workspace-icon" aria-hidden="true"><MapLocation /></el-icon><span>3D 库位</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="canReadFeature(user,'/check')" to="/check"><el-icon class="workspace-icon" aria-hidden="true"><List /></el-icon><span>盘点管理</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="canReadFeature(user,'/statistics')" to="/statistics"><el-icon class="workspace-icon" aria-hidden="true"><TrendCharts /></el-icon><span>备件统计</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="showWorkbenchFeature(user,'/model-library')" to="/model-library"><el-icon class="workspace-icon" aria-hidden="true"><TakeawayBox /></el-icon><span>备件模型</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="canReadFeature(user,'/data-quality')" to="/data-quality"><el-icon class="workspace-icon" aria-hidden="true"><Search /></el-icon><span>数据检查</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
          </nav>
        </article>

        <article v-if="showEngineeringCenter" class="module-card knowledge-card">
          <span class="module-icon" aria-hidden="true"><el-icon><Reading /></el-icon></span>
          <h2 id="portal-engineering-title">智能工作中心</h2>
          <p>{{ canReadFeature(user,'/knowledge') ? '查询库存，查阅工程资料与故障经验。' : '通过智能问询快速查询备件库存。' }}</p>
          <nav class="workspace-links" aria-labelledby="portal-engineering-title">
            <router-link v-if="showWorkbenchFeature(user,'/robot-program')" to="/robot-program"><el-icon class="workspace-icon" aria-hidden="true"><Cpu /></el-icon><span>ABB机器人程序智能分析</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="canReadFeature(user,'/knowledge')" to="/knowledge"><el-icon class="workspace-icon" aria-hidden="true"><Notebook /></el-icon><span>知识库</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link to="/intelligent-inquiry"><el-icon class="workspace-icon" aria-hidden="true"><ChatLineRound /></el-icon><span>智能问询</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
          </nav>
        </article>

        <article v-if="showWorkCenter" class="module-card work-card">
          <span class="module-icon" aria-hidden="true"><el-icon><DocumentChecked /></el-icon></span>
          <h2 id="portal-work-title">工作管理中心</h2>
          <p>{{ canReadFeature(user,'/fire-inspection') ? '消防点检、维修记录与设备模型展示。' : '维修记录、设备模型和中控密码。' }}</p>
          <nav class="workspace-links" aria-labelledby="portal-work-title">
            <router-link v-if="canReadFeature(user,'/fire-inspection')" to="/fire-inspection"><el-icon class="workspace-icon" aria-hidden="true"><Bell /></el-icon><span>消防点检</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="canReadFeature(user,'/professional-inspection')" to="/professional-inspection"><el-icon class="workspace-icon" aria-hidden="true"><DocumentChecked /></el-icon><span>专业点检</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link to="/maintenance-records"><el-icon class="workspace-icon" aria-hidden="true"><Tools /></el-icon><span>维修记录</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link to="/agv-vehicles"><el-icon class="workspace-icon" aria-hidden="true"><Monitor /></el-icon><span>设备模型展示</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <router-link v-if="canReadFeature(user,'/control-passwords')" to="/control-passwords"><el-icon class="workspace-icon" aria-hidden="true"><Key /></el-icon><span>中控密码管理</span><el-icon aria-hidden="true"><ArrowRight /></el-icon></router-link>
            <span v-else class="password-entry-locked" aria-disabled="true" title="仅系统管理员和制曲人员可以查看"><el-icon class="workspace-icon" aria-hidden="true"><Lock /></el-icon><span>中控密码管理</span></span>
          </nav>
        </article>
      </section>
    </div>
  </main>
</template>

<script setup>
import { computed, inject } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessageBox } from 'element-plus'
import { logout } from '../api'
import { clearSession, getUser } from '../auth'
import { preferredWorkPath, canReadFeature, showWorkbenchFeature, staffPositionLabel } from '../utils/feature-access.mjs'
import { showWarehouseLocation } from '../utils/inventory-presentation.mjs'
import ServiceStatus from '../components/ServiceStatus.vue'

const router = useRouter()
const user = getUser()
const health = inject('workbench-service-health', 'checking')
const showEngineeringCenter = computed(() => canReadFeature(user, '/intelligent-inquiry'))
const showWorkCenter = computed(() => canReadFeature(user, preferredWorkPath(user)))
const initial = computed(() => user?.displayName?.slice(0, 1) || '用')
const roleLabel = computed(() => ({
  admin: '总管理员',
  raw_grain: '原粮车间管理员',
  qu_making: '制曲车间管理员',
  brewing: '酿酒车间管理员',
  viewer: user?.staffWorkshopCode && user?.staffPosition
    ? `${({raw_grain:'原粮车间',qu_making:'制曲车间',brewing:'酿酒车间'})[user.staffWorkshopCode]||'车间'}${staffPositionLabel(user)}`
    : '车间人员（岗位待分配）'
}[user?.role] || '只读用户'))

async function handleAccountCommand(command) {
  if (command === 'profile') { router.push('/account'); return }
  if (command !== 'logout') return
  try {
    await ElMessageBox.confirm('确定退出当前账号吗？', '退出登录', { confirmButtonText: '退出', cancelButtonText: '取消', type: 'warning' })
  } catch {
    return
  }
  try { await logout() } catch {}
  clearSession()
  router.replace('/login')
}
</script>

<style src="../portal-tech.css"></style>
