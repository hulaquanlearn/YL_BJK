<template>
  <el-dialog :model-value="Boolean(target)" :title="isRole ? '角色默认权限' : '功能权限'"
    class="permissions-dialog" align-center append-to-body destroy-on-close
    width="min(920px, calc(100vw - 24px))" :close-on-click-modal="false" :show-close="!saving"
    :close-on-press-escape="!saving" @close="close">
    <div v-if="target" class="permission-panel" v-loading="loading">
      <div v-if="isRole" class="permission-role-select">
        <label for="permission-role">角色</label>
        <el-select id="permission-role" v-model="role" aria-label="角色" :disabled="loading || saving || dirty" @change="load">
          <el-option v-for="item in editableRoles" :key="item.value" :label="item.label" :value="item.value" />
        </el-select>
      </div>
      <div v-else class="permission-account">
        <strong>{{ target.displayName }}</strong><span>{{ target.username }}</span>
        <el-tag v-if="roleLabels[target.role]" type="info" effect="plain">{{ roleLabels[target.role] }}</el-tag>
        <span v-if="target.role === 'viewer' && target.staffPosition">{{ staffPositionLabel(target) }}</span>
      </div>
      <el-alert v-if="error" :title="error" type="error" :closable="false">
        <el-button size="small" :disabled="loading || saving" @click="load">重新读取</el-button>
      </el-alert>
      <div v-if="catalog.length" class="permission-table-wrap">
        <table class="permission-table">
          <thead><tr><th>业务功能</th><th>使用权限</th><th>工作台和菜单入口</th><th v-if="!isRole">网页访问预览</th></tr></thead>
          <tbody>
            <tr v-for="feature in catalog" :key="feature.key" :class="{ changed: changed(feature.key) }">
              <th scope="row">{{ feature.label }}</th>
              <td data-label="使用权限">
                <el-select :model-value="draft[feature.key] || 'inherit'" :aria-label="`${feature.label}${isRole ? '角色权限' : '账号权限'}`"
                  :disabled="saving || loading" @change="value => setLevel(feature.key, value)">
                  <template #label="{ value, label }">
                    <span v-if="!isRole && value === 'inherit'">{{ levelLabel(roleRules[feature.key]) }}</span>
                    <span v-else>{{ label }}<small v-if="!isRole">单独设置</small></span>
                  </template>
                  <el-option :label="isRole ? '按岗位' : '随角色（' + levelLabel(roleRules[feature.key]) + '）'" value="inherit" />
                  <el-option label="禁止访问" value="deny" />
                  <el-option label="仅查看" value="read" />
                  <el-option v-if="feature.editable" label="可编辑" value="edit" />
                </el-select>
              </td>
              <td data-label="工作台和菜单入口">
                <el-select :model-value="visibility[feature.key] || (isRole ? 'show' : 'inherit')" :aria-label="`${feature.label}入口显示`"
                  :disabled="saving || loading" @change="value => setVisibility(feature.key, value)">
                  <template #label="{ value, label }">
                    <span v-if="value === 'inherit'">{{ visibilityLabel(roleVisibility[feature.key]) }}</span>
                    <span v-else>{{ label }}<small v-if="!isRole">单独设置</small></span>
                  </template>
                  <el-option v-if="!isRole" :label="'随角色（' + visibilityLabel(roleVisibility[feature.key]) + '）'" value="inherit" />
                  <el-option label="显示" value="show" />
                  <el-option label="隐藏" value="hide" />
                </el-select>
              </td>
              <td v-if="!isRole" class="permission-preview">
                <span :class="{ allowed: preview[feature.key] === '可进入' }">{{ preview[feature.key] }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    <template #footer>
      <div class="permission-actions">
        <el-button text :disabled="loading || saving || !(Object.keys(draft).length || Object.keys(visibility).length)" @click="reset">{{ isRole ? '全部恢复默认' : '恢复角色默认' }}</el-button>
        <el-button :disabled="saving" @click="close">取消</el-button>
        <el-button type="primary" :loading="saving" :disabled="loading || Boolean(error) || !dirty" @click="save">保存权限{{ dirty ? '（' + changedCount + '）' : '' }}</el-button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { getFeaturePermissions, saveFeaturePermissions } from '../api'
import { getToken } from '../auth'
import { staffPositionLabel } from '../utils/feature-access.mjs'
import { webAccessPreview } from '../utils/permission-preview.mjs'

const props = defineProps({ target: Object, roleLabels: Object })
const emit = defineEmits(['close'])
const editableRoles = Object.entries(props.roleLabels).filter(([value]) => value !== 'admin').map(([value, label]) => ({ value, label }))
const role = ref(editableRoles[0].value)
const isRole = computed(() => props.target?.scope === 'role')
const catalog = ref([]), roleRules = ref({}), draft = ref({}), saved = ref({}), revision = ref(0)
const roleVisibility = ref({}), visibility = ref({}), savedVisibility = ref({})
const loading = ref(false), saving = ref(false), error = ref('')
function changed(key) {
  return draft.value[key] !== saved.value[key] || visibility.value[key] !== savedVisibility.value[key]
}
const changedCount = computed(() => catalog.value.filter(({ key }) => changed(key)).length)
const dirty = computed(() => changedCount.value > 0)
const preview = computed(() => {
  const account = { ...props.target, featurePermissions: { ...roleRules.value, ...draft.value } }
  return Object.fromEntries(catalog.value.map(({ key }) => [key, webAccessPreview(account, key)]))
})
let sequence = 0

function levelLabel(level) {
  return { deny: '禁止访问', read: '仅查看', edit: '可编辑' }[level] || '按岗位'
}
function visibilityLabel(value) {
  return value === 'hide' ? '隐藏' : '显示'
}
function setVisibility(key, value) {
  if (value === 'inherit' || isRole.value && value === 'show') delete visibility.value[key]
  else visibility.value[key] = value
}
function reset() {
  draft.value = {}
  visibility.value = {}
}
function setLevel(key, value) {
  if (value === 'inherit') delete draft.value[key]
  else draft.value[key] = value
}
function close() {
  if (!saving.value) emit('close')
}

async function load() {
  const request = ++sequence
  const token = getToken()
  catalog.value = []
  draft.value = {}
  saved.value = {}
  visibility.value = {}
  savedVisibility.value = {}
  error.value = ''
  if (!props.target) return
  loading.value = true
  try {
    const { data } = await getFeaturePermissions(props.target.scope, isRole.value ? role.value : props.target.id)
    if (request !== sequence || token !== getToken()) return
    catalog.value = data.catalog
    roleRules.value = data.roleRules
    roleVisibility.value = data.roleVisibility || {}
    savedVisibility.value = data.visibility || {}
    visibility.value = { ...savedVisibility.value }
    saved.value = data.rules
    draft.value = { ...data.rules }
    revision.value = data.revision
  } catch {
    if (request === sequence && token === getToken()) error.value = '读取权限失败'
  } finally {
    if (request === sequence) loading.value = false
  }
}

async function save() {
  if (!props.target || saving.value || loading.value || !dirty.value) return
  const token = getToken()
  saving.value = true
  try {
    await saveFeaturePermissions(props.target.scope, isRole.value ? role.value : props.target.id, {
      rules: { ...draft.value }, visibility: { ...visibility.value }, revision: revision.value
    })
    if (token !== getToken()) return
    ElMessage.success('权限已保存')
    emit('close')
  } catch (failure) {
    if (token === getToken() && failure.response?.status === 409) error.value = '权限已更新，请重新读取后修改'
  } finally {
    saving.value = false
  }
}

watch(() => props.target, load, { immediate: true })
</script>

<style scoped>
:global(.permissions-dialog > .el-dialog__body),.permission-panel{display:flex;flex-direction:column;min-height:0}
.permission-panel{color:#20384e}
.permission-panel > :not(.permission-table-wrap){flex:none}
.permission-account,.permission-role-select{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:14px}
.permission-account strong{font-size:17px;overflow-wrap:anywhere}
.permission-account span{overflow-wrap:anywhere;color:#526174}
.permission-role-select .el-select{width:min(80%,240px)}
.permission-table-wrap{min-height:145px;max-height:clamp(175px, calc(90dvh - 210px), 710px);overflow:auto;overscroll-behavior:contain}
.permission-table{width:100%;border-spacing:0;text-align:left;table-layout:fixed}
.permission-table th,.permission-table td{padding:8px 12px;border-bottom:1px solid #e8ecf0;font-size:14px}
.permission-table thead th{position:sticky;top:0;z-index:2;background:#f4f6f8;color:#465b6d;font-size:13px;font-weight:600;padding-block:11px}
.permission-table th:first-child,.permission-table .permission-preview{width:21%}
.permission-table th[scope=row]{font-weight:600}
.permission-table tr:hover{background:#f9fafb}
.permission-table tr.changed{background:#eff7ff}
.permission-table .el-select{width:100%}
.permission-table small{font-size:12px;color:#285e92;background:#edf5ff;padding:2px 5px;border-radius:4px;margin-left:10px}
.permission-preview span{display:inline-flex;align-items:center;gap:7px;color:#955024;font-size:13px}
.permission-preview span::before{content:"";width:7px;height:7px;border-radius:50%;background:currentColor;flex:none}
.permission-preview .allowed{color:#147456}
.permission-actions{display:flex;gap:8px;align-items:center;justify-content:flex-end;flex-wrap:wrap}
.permission-actions .el-button{margin-left:0}
.permission-actions .el-button:first-child{margin-right:auto;padding-inline:0}
@media(max-width:800px){
  .permission-table th,.permission-table td{padding-inline:6px}
}
@media(max-width:700px){
  .permission-table,.permission-table tbody{display:block}
  .permission-table thead{display:none}
  .permission-table tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;padding:12px 4px;border-bottom:1px solid #e5ebf1}
  .permission-table th:first-child,.permission-table .permission-preview{width:auto}
  .permission-table td,.permission-table th{padding:0;border:0}
  .permission-preview{grid-area:1/2;text-align:right}
  .permission-table td[data-label]::before{content:attr(data-label);display:block;font-size:12px;color:#526174;margin-bottom:5px}
  .permission-table small{margin-left:4px;padding-inline:2px}
  .permission-table :deep(.el-select__wrapper){padding-inline:7px;font-size:13px;gap:2px}
  .permission-actions{gap:5px}
  .permission-actions .el-button{padding-inline:9px;font-size:13px}
  .permission-table-wrap{max-height:max(200px,calc(100dvh - 240px))}
}
@media(max-width:385px){
  .permission-table tr{grid-template-columns:1fr}
  .permission-preview{grid-area:auto;text-align:left}
  .permission-actions .el-button{padding-inline:6px;font-size:12px}
}
@media(max-height:530px){
  .permission-table-wrap{max-height:none;overflow:visible}
}
</style>
