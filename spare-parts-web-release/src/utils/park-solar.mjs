// NOAA fractional-year approximation, using a representative point near Gujing.
// https://gml.noaa.gov/grad/solcalc/solareqns.PDF
const rad=Math.PI/180, lat=34.0*rad, lon=115.65
const {sin,cos}=Math
function smooth(lo,hi,x){
 const k=Math.max(0,Math.min(1,(x-lo)/(hi-lo)))
 return k*k*(3-2*k)
}
export function parkLight(now=Date.now()){
 const local=new Date(now+8*3600000), year=local.getUTCFullYear()
 const start=Date.UTC(year,0,1), end=Date.UTC(year+1,0,1)
 const g=2*Math.PI*(local.getTime()-start-43200000)/(end-start)
 const eq=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g))
 const decl=.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g)
 const minutes=local.getUTCHours()*60+local.getUTCMinutes()+local.getUTCSeconds()/60
 const ha=((minutes+eq)/4+lon-120-180)*rad
 const east=-cos(decl)*sin(ha),south=sin(lat)*cos(decl)*cos(ha)-cos(lat)*sin(decl)
 const up=sin(lat)*sin(decl)+cos(lat)*cos(decl)*cos(ha)
 const elevation=Math.asin(up)/rad, daylight=smooth(-7,8,elevation)
 const warm=smooth(-8,1,elevation)*(1-smooth(1,17,elevation))
 const tint=ha<0?[255,210,160]:[255,157,101]
 const horizon='rgb('+[22,48,71].map((a,i)=>Math.round((a+(255-a)*daylight)*(1-warm)+tint[i]*warm)).join(',')+')'
 return {east,south,up,elevation,daylight,warm,horizon,day:elevation>=-.833,
  lamps:1-smooth(-5,4,elevation),direct:smooth(-1,12,elevation)}
}
