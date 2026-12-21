import {getToken} from './auth'
import {clientPlatform} from './utils/client-platform.mjs'

export async function messages(query={},read){
  const session=getToken()
  const resp=await fetch('/api/messages'+(read?'/read':'?'+new URLSearchParams(query)),{
    method:read?'POST':'GET',cache:'no-store',
    headers:{Authorization:'Bearer '+session,'X-Client-Platform':clientPlatform(),'Content-Type':'application/json'},
    body:read?JSON.stringify(read):undefined
  })
  const body=await resp.json()
  if(getToken()!==session)throw Error('登录已变更')
  if(!resp.ok||!body.success)throw Error(body.msg||'消息加载失败')
  if(read)window.dispatchEvent(new Event('workbench-message-read'))
  return body.data
}
