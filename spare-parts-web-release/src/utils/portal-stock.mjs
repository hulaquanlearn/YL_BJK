import { ref, onMounted, onBeforeUnmount } from 'vue'
import { canReadFeature, isFeatureEntryVisible } from './feature-access.mjs'
import { defaultInventoryWorkshop } from './inventory-scope.mjs'
import { getParts, getReplenishment } from '../api/index.js'

export function portalStock(user) {
  const workshopCode=defaultInventoryWorkshop(user)
  const workshop={raw_grain:'原粮',qu_making:'制曲',brewing:'酿酒'}[workshopCode]
  const scope={workshopCode,scope:'1',fromPortal:'1'}
  const access=path=>!!(user && workshop && isFeatureEntryVisible(user,path) && canReadFeature(user,path))
  const low=access('/inventory'), refill=access('/replenishment')
  const counts=ref({low:'…',refill:'…'})
  const abort=new AbortController()
  async function read(key,api,extra={}){
    try{
      const response=await api({workshopCode,page:1,pageSize:1,...extra},{silentError:true,signal:abort.signal})
      if(abort.signal.aborted)return
      counts.value[key]=portalCount(response)
    }catch{
      if(!abort.signal.aborted)counts.value[key]='—'
    }
  }
  onMounted(()=>{
    if(low)read('low',getParts,{lowStock:'1'})
    if(refill)read('refill',getReplenishment)
  })
  onBeforeUnmount(()=>abort.abort())
  return {
    workshop,counts,low,refill,
    lowRoute:{path:'/inventory',query:{...scope,lowStock:'1'}},
    refillRoute:refill?{path:'/replenishment',query:scope}:'/replenishment'
  }
}

export function portalCount(response){
  const total=response?.total
  if(response?.success===false || !Array.isArray(response?.data) ||
     !['number','string'].includes(typeof total) || !/^\d+$/.test(String(total)) ||
     !Number.isSafeInteger(Number(total)) || (Number(total)>0)!==!!response.data.length)return '—'
  return String(Number(total))
}
