import axios from 'axios'
import { clearSession, getToken } from './auth'
import { clientPlatform } from './utils/client-platform.mjs'

async function getWorkbook(path, params, signal) {
  const token = getToken()
  function assertSession() {
    if (token !== getToken() || signal?.aborted) throw new axios.CanceledError('请求所属登录会话已结束')
  }
  try {
    const response = await axios.get('/api/inventory-orders' + path, {
      params, signal, timeout: 60000, responseType: 'blob',
      headers: { Authorization: 'Bearer ' + token, 'X-Client-Platform': clientPlatform() }
    })
    assertSession()
    return response.data
  } catch (error) {
    assertSession()
    let data = error.response?.data
    if (data instanceof Blob) {
      try { data = JSON.parse(await data.text()) } catch { data = null }
    }
    assertSession()
    if (error.response?.status === 401) {
      clearSession()
      window.location.assign('/login?redirect=' + encodeURIComponent('/check'))
    }
    throw new Error(data?.msg || '盘点清单导出失败，请重试。')
  }
}

export const exportInventoryOrder = (id, signal) => getWorkbook('/' + encodeURIComponent(id) + '/export', undefined, signal)
export const exportInventoryOrderMonth = (month, signal) => getWorkbook('/export', { month }, signal)
