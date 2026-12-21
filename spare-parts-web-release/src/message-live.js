// A held request only signals invalidation. Refresh with a fresh bearer check before displaying anything.
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  let session='', request, retry, banner, cursor='', lastOwner='', newest='', systemNewest='', nativeUntil=0, dismissTimer
  const android=/DigitalWorkbenchAndroid\//.test(navigator.userAgent)
  function eligibleToken(){
    try{
      const user=JSON.parse(localStorage.getItem('spare_parts_auth_user'))
      return user?localStorage.getItem('spare_parts_auth_token')||'':''
    }catch{return ''}
  }
  function hide(){
    clearTimeout(dismissTimer)
    banner?.remove()
    banner=undefined
  }
  function reset(){
    hide()
    cursor=''
    window.__workbenchInbox=null
    window.dispatchEvent(new Event('workbench-message-summary'))
  }
  function showCenter(){
    if(!session||session!==eligibleToken())return
    hide()
    if(window.__WORKBENCH_NAVIGATE__)window.__WORKBENCH_NAVIGATE__('/messages')
    else location.assign('/messages')
  }
  function notify(data){
    const item=data.notice, unread=Number(data.unread)||0
    const next=item?String(item.id):''
    const prev=window.__workbenchInbox
    const systemId=data.systemId||''
    window.__workbenchInbox={unread,id:next,systemId,canReadRepair:data.canReadRepair}
    const changed=cursor!==data.cursor||prev?.id!==next||prev?.systemId!==systemId||prev?.unread!==unread||prev?.canReadRepair!==data.canReadRepair
    if(changed)window.dispatchEvent(new Event('workbench-message-summary'))
    if(cursor&&changed)window.dispatchEvent(new Event('workbench-repair-refresh'))
    cursor=data.cursor
    const orderNew=Number(next)>Number(newest),systemNew=Number(systemId)>Number(systemNewest)
    if(!orderNew&&!systemNew){if(changed)hide();return}
    if(orderNew)newest=next
    if(systemNew)systemNewest=systemId
    hide()
    if(location.pathname==='/messages'||[...document.querySelectorAll('.el-overlay')].some(el=>el.getClientRects().length))return
    const label=orderNew?({assigned:'新维修工单',accepted:'工单已接单',finished:'工单已完成'}[item.event_kind]+' #'+item.order_id):'权限设置已更新'
    banner=document.createElement('aside')
    banner.className='message-live'
    banner.setAttribute('role','status')
    banner.style.cssText='position:fixed;z-index:3800;bottom:calc(env(safe-area-inset-bottom,0px) + 84px);right:12px;max-width:calc(100vw - 24px);background:#872135;color:white;box-shadow:0 4px 16px #31071633;border-radius:14px;display:flex;align-items:center'
    function button(text,action){
      const b=document.createElement('button')
      b.type='button'
      b.textContent=text
      b.style.cssText='color:inherit;font:600 15px/1.5 system-ui;border:0;background:none;padding:13px 15px;cursor:pointer'
      b.addEventListener('click',action)
      banner.appendChild(b)
      return b
    }
    button(label+' ›',showCenter)
    button('×',hide).setAttribute('aria-label','关闭提醒')
    document.body.appendChild(banner)
    dismissTimer=setTimeout(hide,5000)
  }
  function stop(){
    clearTimeout(retry)
    request?.abort()
    request=undefined
    session=''
    reset()
  }
  async function poll(wait){
    if(!session||session!==eligibleToken()||document.hidden&&nativeUntil<Date.now()){stop();return}
    const controller=request=new AbortController()
    const timeout=setTimeout(()=>controller.abort(),27000)
    let delay=0,next=false
    try{
      const response=await fetch('/api/messages/events'+(wait?'?cursor='+encodeURIComponent(cursor):''),{
        headers:{Authorization:'Bearer '+session},cache:'no-store',signal:controller.signal
      })
      if(request!==controller)return
      if([401,403].includes(response.status)){reset();delay=60000}
      else{
        if(!response.ok)throw Error()
        const {data}=await response.json()
        if(request!==controller||session!==eligibleToken())return
        if(!data.refresh){notify(data);next=true}
        delay=150
      }
    }catch{delay=6000}
    finally{
      clearTimeout(timeout)
      if(request===controller)retry=setTimeout(()=>poll(next),delay)
    }
  }
  function sync(){
    const token=eligibleToken()
    if(lastOwner!==token){newest=systemNewest='';lastOwner=token}
    if(document.hidden&&nativeUntil<Date.now()){stop();return}
    if(token===session)return
    stop()
    if(token){session=token;poll(false)}
  }
  if(android)window.__messageForeground=()=>{nativeUntil=Date.now()+4000;if(!session)sync();return window.__workbenchInbox?.unread||0}
  function reconnect(){
    if(!session||session!==eligibleToken()){sync();return}
    clearTimeout(retry)
    request?.abort()
    poll(false)
  }
  for(const name of ['auth-changed','storage','pageshow'])window.addEventListener(name,sync)
  for(const name of ['online','workbench-message-read'])window.addEventListener(name,reconnect)
  window.addEventListener('workbench-message-opened',hide)
  window.addEventListener('pagehide',stop)
  document.addEventListener('visibilitychange',sync)
  sync()
}
