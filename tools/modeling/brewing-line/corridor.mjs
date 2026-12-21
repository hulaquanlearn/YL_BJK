import {parkBuildings,parkCorridors} from '../../../spare-parts-web-release/src/utils/brewing-park-layout.mjs'

// Plan from the pit side looking at the equipment. Rotate the park axes together.
export function corridorMap(){
 const selected=['two-one','three-two','breaking-three'].map(id=>parkCorridors.find(c=>c.id===id))
 const pt=([x,z])=>[10*(121-x),10*(44-z)]
 const rect=([x,z,w,d])=>[...pt([x+w,z+d]),w*10,d*10]
 const paths=parkCorridors.filter(c=>c.from[1]<42&&c.to[1]<42).map(c=>
   '<line x1="'+pt(c.from)[0]+'" y1="'+pt(c.from)[1]+'" x2="'+pt(c.to)[0]+'" y2="'+pt(c.to)[1]+'" stroke="#acc2cb" stroke-width="32"/>').join('')
 const blocks=parkBuildings.filter(b=>['one','two','three','breaking','qu'].includes(b.id)).map(b=>{
  const [x,y,w,h]=rect(b.boxes[0])
  return b.boxes.map(rect).map(([a,b,c,d])=>'<rect x="'+a+'" y="'+b+'" width="'+c+'" height="'+d+'" rx="6" fill="#e3edf0" stroke="#adc4cc" stroke-width="2"/>').join('')+
   '<text x="'+(x+w/2)+'" y="'+(y+h*.72)+'" font-size="26">'+b.name+'</text>'
 }).join('')
 const points=selected.flatMap(c=>[pt(c.to),pt(c.from)])
 const y=points[0][1]
 return `<div><h2>一车间 · 丢糟外送</h2><p>设备区三层刮板机 → 酿酒辅房落料口 → 辅房二层原粮丢糟皮带机 → 连廊外送</p></div>
 <svg viewBox="0 0 1360 475" role="img" aria-label="一车间经过二、三车间到原粮侧的连廊示意">
 <g text-anchor="middle" fill="#244359">${paths}${blocks}
 <rect x="60" y="117" width="236" height="85" rx="4" fill="#c3dfdc"/>
 <text x="178" y="146" font-size="21" fill="#006d65">酿酒辅房</text>
 <path d="M 178 294 V ${y}" fill="none" stroke="#e38721" stroke-width="16"/>
 <path d="M 155 219 L178 187 L201 219Z" fill="#e38721"/>
 <path d="M178 ${y} H${points.at(-1)[0]}" fill="none" stroke="#00796f" stroke-width="13"/>
 ${points.filter((p,i)=>i%2===0).map(([x])=>'<path fill="#00796f" d="M'+x+' '+(y-22)+'l32 22 -32 22Z"/>').join('')}
 <text x="178" y="270" font-size="21" stroke="#e3edf0" stroke-width="9" paint-order="stroke">三层刮板机</text>
 <text x="477" y="135" font-size="24" fill="#00796f">二层丢糟皮带机</text>
 <text x="1065" y="70" font-size="24">原粮侧</text>
 </g></svg>
 <small>视角从窖池朝设备区。灰色为园区已有通道，绿色为推定输送方向。皮带编号、转接位置和后续去向待核。</small>`
}
