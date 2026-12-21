// Share equivalent source materials inside one selectable part. A different
// part gets its own pool so highlighting it never recolours its neighbours.
export function createPartMaterialPool(){
 const copies=new Map()
 return original=>{
  if(Array.isArray(original))return original.map(material=>copy(material))
  return copy(original)
 }
 function copy(material){if(!copies.has(material))copies.set(material,material.clone());return copies.get(material)}
}

export function createSelectedMeshTint(tint){
 const originals=new Map(),copies=new Map()
 function copy(original){
  if(!copies.has(original)){
   const material=original.clone()
   material.color?.lerp(tint,.58)
   material.emissive?.lerp(tint,.18)
   copies.set(original,material)
  }
  return copies.get(original)
 }
 function select(meshes){
  for(const [mesh,material] of originals)mesh.material=material
  originals.clear()
  for(const mesh of new Set(meshes)){
   const material=mesh.material
   originals.set(mesh,material)
   mesh.material=Array.isArray(material)?material.map(copy):copy(material)
  }
 }
 return {select,dispose(){select([]);for(const material of copies.values())material.dispose();copies.clear()}}
}
