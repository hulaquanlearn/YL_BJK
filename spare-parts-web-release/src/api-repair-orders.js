import axios from 'axios'
import {getToken} from './auth'
import {clientPlatform} from './utils/client-platform.mjs'

export async function request(path='',data,blob=false) {
  const session=getToken()
  const result=await axios({baseURL:'/api/repair-orders',url:path||'/',method:data?'post':'get',data,
    headers:{Authorization:'Bearer '+session,'X-Client-Platform':clientPlatform()},
    timeout:60000,responseType:blob?'blob':'json',validateStatus:()=>true})
  if(session!==getToken())throw Error('登录已变更，请刷新')
  if(result.status>=400||!blob&&!result.data?.success)throw Error(result.data?.msg||'请求失败，请检查登录和网络')
  return blob?result.data:result.data.data
}
