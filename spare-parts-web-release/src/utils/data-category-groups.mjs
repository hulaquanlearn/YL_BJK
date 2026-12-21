const definitions=[
 {id:'spare',title:'备件管理',categories:['inventory_records','inventory_orders','tool_ledger','images','models','model_reviews']},
 {id:'fire',title:'消防点检',categories:['fire_records','fire_photos','fire_equipment','fire_imports']},
 {id:'work',title:'工作管理',categories:['professional_inspection','repair_orders','maintenance_records','maintenance_standards']},
 {id:'knowledge',title:'工程知识',categories:['knowledge']},
 {id:'robot',title:'机器人助手',categories:['robot','robot_archives']},
 {id:'system',title:'系统管理',categories:['accounts','ai_logs','database']}
]
export function groupDataCategories(categories){
 const byId=new Map(categories.map(item=>[item.id,item])),known=new Set(definitions.flatMap(group=>group.categories))
 return definitions.map(group=>({...group,items:[...group.categories.map(id=>byId.get(id)).filter(Boolean),...(group.id==='system'?categories.filter(item=>!known.has(item.id)):[])]})).filter(group=>group.items.length)
}
