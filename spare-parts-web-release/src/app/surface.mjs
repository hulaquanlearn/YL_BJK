// Shared business data, independent App presentation. A narrow desktop window
// stays a desktop website; embedded mini-program pages retain their own surface.
export function isAppSurface({userAgent=globalThis.navigator?.userAgent||'',windowObject=globalThis.window}={}) {
 if (/DigitalWorkbench(?:Android|IOS|Harmony)\//.test(userAgent)) return true
 if (windowObject?.__wxjs_environment==='miniprogram') return false
 const narrow=windowObject?.matchMedia?.('(max-width: 760px)')?.matches
 const coarse=windowObject?.matchMedia?.('(pointer: coarse)')?.matches
 const standalone=windowObject?.navigator?.standalone===true||windowObject?.matchMedia?.('(display-mode: standalone)')?.matches
 return Boolean((narrow||standalone)&&(coarse||/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent)))
}

const appPaths=new Set(['/portal','/messages','/account','/inventory','/tool-ledger','/movements','/replenishment','/warehouse-3d','/check','/inventory-count','/robot-program','/knowledge','/intelligent-inquiry','/fire-inspection','/maintenance-records','/professional-inspection','/repair-orders','/agv-vehicles','/control-passwords'])
export function appPathAllowed(path,user){
 const [pathname,query='',extra]=String(path).split('?')
 if(extra!==undefined)return false
 if(!appPaths.has(pathname))return false
 if(pathname!=='/account')return true
 const params=new URLSearchParams(query)
 if([...params.keys()].some(key=>key!=='tab')||params.getAll('tab').length>1)return false
 const tab=params.get('tab')
 return tab===null||tab==='profile'||user?.role==='admin'&&['usage','users'].includes(tab)
}
