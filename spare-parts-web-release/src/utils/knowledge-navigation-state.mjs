// One page-owned source for the sidebar and editors, including pages without a sidebar.
export const maintenanceCategoryValues = ['AGV', '工作站']
export const equipmentCategoryFallback = ['设备资料', '工艺资料', 'PLC程序', '机器人程序', '安全规范', '操作规程', '其他']

export function navigationCategoryOptions({items, source, activeId = '', legacy = ''}) {
  if (source === 'parts') return [{label:'备件资料', value:'备件资料'}]
  const allowed = value => source === 'maintenance' ? maintenanceCategoryValues.includes(value) : value !== '备件资料'
  const options = new Map()
  if (Array.isArray(items)) {
    const entries = items.filter(item => item.source === source)
    const preferred = entries.find(item => item.id === activeId)
    for (const item of preferred ? [preferred, ...entries.filter(item => item !== preferred)] : entries) {
      for (const child of item.children || []) {
        if (typeof child.value === 'string' && child.value && allowed(child.value) && !options.has(child.value)) {
          options.set(child.value, {label:child.label || child.value, value:child.value})
        }
      }
    }
  } else {
    for (const value of source === 'maintenance' ? maintenanceCategoryValues : equipmentCategoryFallback) options.set(value, {label:value, value})
  }
  // Fault creation/update APIs still require AGV or 工作站. Aliases never relax that contract.
  if (source === 'maintenance') for (const value of maintenanceCategoryValues) if (!options.has(value)) options.set(value, {label:value, value})
  if (legacy && source !== 'maintenance' && allowed(legacy) && !options.has(legacy)) options.set(legacy, {label:legacy, value:legacy})
  return [...options.values()]
}

export function navigationCurrentEntry({items, source, activeId = ''}) {
  return Array.isArray(items) ? items.find(item => item.id === activeId && item.source === source) || items.find(item => item.source === source) : undefined
}

export function navigationEntryOptions({items, libraries, ownFaultOnly = false}) {
  const entries = Array.isArray(items) ? items : Object.entries(libraries).map(([source,label]) => ({id:source,source,label}))
  return ownFaultOnly ? entries.filter(item => item.source === 'maintenance') : entries
}

export function navigationFilterOptions({items, source, activeId = '', categories = [], families = [], legacy = ''}) {
  const entry = navigationCurrentEntry({items, source, activeId})
  const children = Array.isArray(items) ? entry?.children || [] : (source === 'maintenance' ? maintenanceCategoryValues : source === 'parts' ? families : [...categories.map(item => item.category), legacy].filter(Boolean)).map(value => ({label:value,value}))
  return [...new Map(children.map(child => [child.value,{label:child.label || child.value,value:child.value}])).values()]
}

export function navigationDisplayLabel({items, source, activeId = '', value = ''}) {
  if (!Array.isArray(items)) return value
  const preferred = navigationCurrentEntry({items,source,activeId})
  const entries = [preferred,...items.filter(item => item.source === source && item !== preferred)].filter(Boolean)
  return entries.flatMap(item => item.children || []).find(child => child.value === value)?.label || value
}

// Manager rows never publish into editor suggestions. Each channel is owned by its workshop/session.
export function createKnowledgeOptionState({getSession,isDisposed,editorWorkshop,managerWorkshop,fetchStages,fetchTags,publishStages,publishTags}) {
  const sequence = {editorStages:0,editorTags:0,managerStages:0,managerTags:0}
  const keyFor = (kind,manage) => (manage ? 'manager' : 'editor') + kind
  function clear(manage) { for (const kind of ['Stages','Tags']) { sequence[keyFor(kind,manage)]++; (kind === 'Stages' ? publishStages : publishTags)([],manage) } }
  async function load(kind,manage,workshopCode) {
    const key = keyFor(kind,manage), id = ++sequence[key], session = getSession()
    const publish = kind === 'Stages' ? publishStages : publishTags
    publish([],manage)
    if (!workshopCode || isDisposed()) return
    const current = () => !isDisposed() && id === sequence[key] && session === getSession() && workshopCode === (manage ? managerWorkshop() : editorWorkshop())
    try {
      const result = await (kind === 'Stages' ? fetchStages : fetchTags)(manage,workshopCode)
      if (current()) publish(result.data || [],manage)
    } catch (error) { if (current()) throw error }
  }
  return {load,clearEditor:()=>clear(false),clearAll:()=>{clear(false);clear(true)}}
}

export function editorCategorySource(library, entryType, originalCategory = '') {
  if (entryType === 'fault') return 'maintenance'
  return (originalCategory ? originalCategory === '备件资料' : library === 'parts') ? 'parts' : 'equipment'
}

export function createKnowledgeNavigationState({ref, ownFaultOnly = false, getToken, getUser = () => null, clearSession, clientPlatform, requestFetch = (...args) => globalThis.fetch(...args), location = globalThis.location}) {
  const items = ref(null), revision = ref(1), activeId = ref(''), error = ref('')
  let sequence = 0, pending, disposed = false
  const session = () => JSON.stringify([getToken(), getUser()])
  let owner = session()
  function reset() { sequence++; pending = undefined; items.value = null; revision.value = 1; activeId.value = ''; error.value = ''; owner = session() }
  function current(id, key) { return !disposed && id === sequence && key === owner && key === session() }
  async function request(method, data, id, key) {
    const response = await requestFetch('/api/knowledge/navigation', {method, headers:{Authorization:'Bearer ' + getToken(), 'Content-Type':'application/json', 'X-Client-Platform':clientPlatform()}, ...(data ? {body:JSON.stringify(data)} : {})})
    if (!current(id,key)) throw new Error('登录或导航已变化，请重试')
    if (response.status === 401) {
      reset(); clearSession(); location?.assign('/login?redirect=' + encodeURIComponent(location.pathname + location.search))
      throw new Error('登录已失效')
    }
    const body = await response.json()
    if (!current(id,key)) throw new Error('登录或导航已变化，请重试')
    if (!response.ok || !body.success) throw new Error(body.msg || '入口配置加载失败')
    const result = body.data
    if (!result || !Array.isArray(result.items) || !Number.isSafeInteger(result.revision) || result.revision < 1 || result.items.some(item => !item || !['equipment','maintenance','parts'].includes(item.source) || !Array.isArray(item.children) || item.children.some(child => !child || typeof child.value !== 'string' || typeof child.label !== 'string'))) throw new Error('入口配置格式无效')
    items.value = result.items; revision.value = result.revision; error.value = ''
    return result
  }
  function load() {
    if (disposed) return Promise.resolve()
    if (owner !== session()) reset()
    // 原粮维修岗只读本车间故障，不能加载全局资料库配置。
    if (ownFaultOnly) {
      items.value ??= [{id:'maintenance', source:'maintenance', label:'维保知识',
        children:maintenanceCategoryValues.map(value => ({id:value, label:value, value}))}]
      return Promise.resolve()
    }
    if (pending) return pending
    const id = ++sequence, key = owner
    const operation = request('GET', undefined, id, key).catch(e => { if (current(id,key)) error.value = e.message }).finally(() => { if (pending === operation) pending = undefined })
    pending = operation
    return operation
  }
  async function save(data) {
    if (disposed) throw new Error('页面已关闭')
    if (owner !== session()) { reset(); throw new Error('登录已变化，请重新加载入口') }
    const id = ++sequence, key = owner
    pending = undefined
    return request('PUT', data, id, key)
  }
  function authChanged() { reset(); if (getToken()) void load() }
  function dispose() { disposed = true; reset() }
  return {items, revision, activeId, error, load, save, authChanged, dispose}
}
