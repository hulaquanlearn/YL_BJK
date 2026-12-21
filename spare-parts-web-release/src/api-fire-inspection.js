import axios from 'axios'
import { clearSession, getToken } from './auth'
import { clientPlatform } from './utils/client-platform.mjs'

const recordSheetType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const workbookExportIdleLimit = 120000
const progressExportUrls = new Set(['/records/export', '/issues/export'])
const client = axios.create({ baseURL: '/api/fire-inspection', timeout: 60000 })
client.interceptors.request.use(config => {
  const token = getToken()
  if (token) config.headers.Authorization = `Bearer ${token}`
  config.headers['X-Client-Platform'] = clientPlatform()
  if(config.url==='/photo-recognitions')config.headers['X-AI-Channel']='deepseek'
  return config
})
client.interceptors.response.use(response => {
  if (response.config.responseType === 'blob') return response.data
  if (response.data?.success !== true) throw new Error(response.data?.msg || '消防服务返回异常，请重试')
  return response.data.data
}, async error => {
  if (axios.isCancel(error)) throw error
  let data = error.response?.data
  if (data instanceof Blob) { try { data = JSON.parse(await data.text()) } catch { /* Keep the original error. */ } }
  const isProgressExport = progressExportUrls.has(error.config?.url)
  if (isProgressExport) {
    const token = getToken()
    if (error.config.signal?.aborted || error.config.headers?.Authorization !== (token ? `Bearer ${token}` : undefined)) throw error
  }
  if (error.response?.status === 401) {
    clearSession()
    if (window.location.pathname !== '/login') window.location.assign('/login')
  }
  const timedOut = isProgressExport && ['ECONNABORTED', 'ETIMEDOUT'].includes(error.code)
  const result = new Error(data?.msg || (timedOut ? '导出超时，请缩小导出范围后重试' : error.message) || '请求失败，请重试')
  result.status = error.response?.status
  throw result
})

async function exportWorkbook(url, params, { signal, onDownloadProgress } = {}) {
    const request = new AbortController()
    const cancel = () => request.abort()
    let idleTimer, idle = false, settled = false, received = 0
    function armIdleTimer() {
      clearTimeout(idleTimer)
      idleTimer = setTimeout(() => {
        idle = true
        cancel()
      }, workbookExportIdleLimit)
    }
    function reportProgress(event) {
      if (settled || request.signal.aborted) return
      if (event.loaded > received) {
        received = event.loaded
        armIdleTimer()
      }
      onDownloadProgress?.(event)
    }
    if (signal?.aborted) cancel()
    else signal?.addEventListener('abort', cancel, { once: true })
    armIdleTimer()
    try {
      const blob = await client.get(url, {
        params, responseType: 'blob', signal: request.signal, onDownloadProgress: reportProgress, timeout: 0
      })
      if (!blob?.size || blob.type !== recordSheetType) throw new Error('未收到有效的 Excel 文件，请重试')
      return blob
    } catch (error) {
      if (idle && !signal?.aborted) throw new Error('导出已两分钟没有进展，请重试')
      throw error
    } finally {
      settled = true
      clearTimeout(idleTimer)
      signal?.removeEventListener('abort', cancel)
    }
}

export const fireApi = {
  bootstrap: () => client.get('/bootstrap'),
  dashboard: params => client.get('/dashboard', {params}),
  records: params => client.get('/records', {params}),
  issues: params => client.get('/issues', {params}),
  points: params => client.get('/points', { params }),
  exportLedger: async (params, { signal } = {}) => {
    const blob = await client.get('/ledger/export', { params, responseType: 'blob', signal, timeout: 90000 })
    if (!blob?.size || blob.type !== recordSheetType) throw new Error('未收到有效的 Excel 文件，请重试')
    return blob
  },
  deleteLedgerAssets: assetIds => client.post('/ledger/batch-delete', { assetIds }),
  point: (id, cycleId, assetId, options = {}) => client.get(`/points/${encodeURIComponent(id)}`, { params: { cycleId, assetId:assetId||undefined }, signal: options.signal }),
  recognize: (photo, data, options = {}) => { const body=new FormData(); for(const view of Array.isArray(photo)?photo:[photo])body.append('photo',view); for(const [key,value] of Object.entries(data||{}))if(value!==undefined&&value!==null&&value!=='')body.append(key,String(value)); return client.post('/photo-recognitions',body,{timeout:180000,signal:options.signal}) },
  area: data => client.post('/areas', data),
  savePoint: (id, data) => id ? client.put(`/points/${encodeURIComponent(id)}`, data) : client.post('/points', data),
  export: (params, options) => exportWorkbook('/records/export', params, options),
  exportIssues: (params, options) => exportWorkbook('/issues/export', params, options),
  preview: file => { const body = new FormData(); body.append('file', file); return client.post('/import/preview', body, { timeout: 180000 }) },
  corrections: async id => {
    const file = await client.get('/import/'+encodeURIComponent(id)+'/corrections',{responseType:'blob',timeout:90000})
    if (!file?.size || file.type !== recordSheetType) throw new Error('未收到有效的修正表，请重试')
    return file
  },
  importPreview: id => client.get(`/import/${encodeURIComponent(id)}`),
  commit: data => client.post('/import/commit', data, { timeout: 180000 }),
  photo: (pointId, file, assetId) => { const body = new FormData(); body.append('pointId', pointId); if(assetId)body.append('assetId',assetId); body.append('file', file); return client.post('/photos', body, { timeout: 120000 }) },
  discardPhoto: id => client.post(`/photos/${encodeURIComponent(id)}/discard`),
  photoBlob: (url, options = {}) => {
    const target = new URL(url, window.location.origin)
    if (target.origin !== window.location.origin || !target.pathname.startsWith('/api/fire-inspection/photos/')) return Promise.reject(new Error('照片地址无效'))
    return client.get(target.pathname.replace('/api/fire-inspection', '') + target.search, { responseType: 'blob', signal: options.signal })
  }
}
