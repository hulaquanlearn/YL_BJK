import axios from 'axios'
import { clearSession, getToken } from '../auth'
import { clientPlatform } from '../utils/client-platform.mjs'

const client = axios.create({baseURL:'/api/knowledge', timeout:30000})

async function request(config) {
 const token = getToken()
 try {
  const {data} = await client.request({...config, headers:{
   Authorization:'Bearer '+token,
   'X-Client-Platform':clientPlatform()
  }})
  if (token!==getToken()) throw new Error('登录已变化，请重新打开')
  if (data?.success!==true) throw new Error(data?.msg || '知识服务返回异常')
  return data.data
 } catch (error) {
  if (token!==getToken()) throw new Error('登录已变化，请重新打开')
  if (error.response?.status===401) {
   clearSession()
   location.assign('/login?redirect='+encodeURIComponent(location.pathname+location.search))
  }
  throw new Error(error.response?.data?.msg || error.message)
 }
}

export const knowledgeFaultApi = {
 askCause:({entryId,revisionNo,cause},question,history=[])=>request({
  method:'post',baseURL:'/api',url:'/ai/chat',timeout:180000,
  data:{aiProvider:'deepseek',context:{entryId,revisionNo,cause},
   messages:[...history,{role:'user',content:question?'核对所选故障原因：'+question:'请核对所选故障原因和对应维修措施。'}]}
 }),
 update:(id,data)=>request({method:'patch',url:'/'+encodeURIComponent(id)+'/fault-content',data}),
 queue:(params)=>request({method:'get',url:'/maintenance-review',params}),
 decide:(id,data)=>request({method:'post',url:'/maintenance-review/'+encodeURIComponent(id),data})
}
