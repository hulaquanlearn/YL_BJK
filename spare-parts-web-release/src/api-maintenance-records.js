import axios from 'axios'
import {getToken,clearSession} from './auth'
import {clientPlatform} from './utils/client-platform.mjs'
const client=axios.create({baseURL:'/api/maintenance-records',timeout:30000})
const current=c=>c?._sessionToken===getToken()
client.interceptors.request.use(c=>{c._sessionToken=getToken();c.headers.Authorization='Bearer '+c._sessionToken;c.headers['X-Client-Platform']=clientPlatform();return c})
client.interceptors.response.use(r=>{if(!current(r.config))throw new axios.CanceledError('请求所属登录已结束');if(r.config.responseType==='blob')return r.data;if(r.data?.success!==true)throw Error(r.data?.msg||'维修服务返回异常');return r.data.data},async e=>{if(axios.isCancel(e))throw e;if(!current(e.config))throw new axios.CanceledError('请求所属登录已结束');let data=e.response?.data;if(data instanceof Blob){try{data=JSON.parse(await data.text())}catch{}}if(!current(e.config))throw new axios.CanceledError('请求所属登录已结束');if(e.response?.status===401){clearSession();location.assign('/login')}throw Object.assign(new Error(data?.msg||(/timeout/i.test(e.message)?'请求超时，填写内容已保留，请重试核对':e.message||'请求失败')),{status:e.response?.status})})
export const maintenanceApi={
 context:()=>client.get('/context'),list:(params,signal)=>client.get('/',{params,signal}),detail:(id,signal)=>client.get('/'+encodeURIComponent(id),{signal}),
 remove:id=>client.delete('/'+encodeURIComponent(id)),
 save:(body,photos)=>{const data=new FormData();data.append('payload',JSON.stringify({...body,photoCount:photos.length}));photos.forEach(p=>data.append('photos',p.file));return client.post('/',data,{timeout:90000})},
 photo:(url,signal)=>{const u=new URL(url,location.origin);if(u.origin!==location.origin||!/^\/api\/maintenance-records\/photos\/[1-9]\d*$/.test(u.pathname))return Promise.reject(Error('照片地址无效'));return client.get(u.pathname.replace('/api/maintenance-records',''),{responseType:'blob',signal})},
 references:(params,signal)=>client.get('/references',{params,signal}),
 assess:(maintenance,signal,history=[])=>client.post('/ai/chat',{maintenance,aiProvider:'deepseek',...(history.length?{messages:history}:{})},{baseURL:'/api',timeout:180000,signal}),
 correct:(id,body)=>client.patch('/'+encodeURIComponent(id)+'/correction',body),
 complete:(id,note)=>client.patch('/'+encodeURIComponent(id)+'/complete',{note}),
 standards:params=>client.get('/standards',{params}),
 standard:id=>client.get('/standards/'+id),
 saveStandard:doc=>{
   const data=new FormData()
   data.append('payload',JSON.stringify(doc))
   return client.post('/standards'+(doc.id?'/'+doc.id:''),data,{timeout:90000})
 },
 exportStandard:({id,revision})=>client.get('/standards/'+id+'/export',{params:{revision},responseType:'blob',timeout:90000}),
 export:params=>client.get('/export',{params,responseType:'blob',timeout:90000})
}
