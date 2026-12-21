export const fileCleanupKinds = new Set(['ai_logs', 'robot_archives'])
export const workCleanupKinds = new Set(['professional_inspection', 'maintenance_records'])
export const monthCleanupKinds = new Set(['fire_records'])

export const actions = {
  images: { label:'删除图片', effect:'移除所选备件的实物图片。备件和库存保留，已绑定的类别参考图可继续显示。' },
  models: { label:'删除模型', effect:'停用所选模型并解除备件绑定，上传的模型和参考图会删除。备件和库存保留。' },
  knowledge: { label:'删除条目', effect:'所选条目、历史版本及附件将删除，知识问答将无法检索这些条目。' },
  robot: { label:'删除备份', effect:'所选备份从机器人资料库移除，原 ZIP 文件和分析进入删除归档。' },
  analysis: { label:'清除分析', effect:'所选备份的中文注释、总览、分批结果和对话将清除，原 ZIP 文件保留。分析中的备份暂不能清除。' },
  robot_archives: { label:'回收归档', effect:'原 ZIP 文件和分析移入私有回收目录。删除标记保留，旧浏览器里的备份不会自动导回。' },
  ai_logs: { label:'回收记录', effect:'仅回收所选日期中早于保留范围且已完成的调用。对应日期的用量汇总会减少，每日配额继续正常计算。' },
  professional_inspection: { label:'删除点检', effect:'所选问题和照片退出日常列表、统计和导出，原记录及删除痕迹保留。已关联的维修记录仍可单独查看。' },
  maintenance_records: { label:'删除维修', effect:'所选维修和照片退出日常列表、统计和导出，原记录及删除痕迹保留。由点检发起的维修删除后，可以从原点检重新发起。' },
  fire_records: { label:'删除该月' },
  fire_equipment: { label:'退役器材', effect:'所选器材退出在用台账及当月点检范围，已有点检记录、异常和原始照片按月保留，次月 8 日起永久清除。' }
}

const protections = {
  fire_areas:'区域关联器材点位、点检范围及人员授权。',
  fire_points:'点位关联器材、二维码和历月点检凭证。',
  fire_cycle_points:'月份器材快照是历史点检范围的一部分，随相应月份一并回收。',
  fire_admin_events:'管理记录用于追溯台账变更、导入及月度回收操作。',
  fire_imports:'导入原件和核对结果用于追溯器材来源。待核对的预览也可能已有部分行导入。',
  app_users:'账号关联授权、业务记录和审计。离岗账号可在「账号管理」停用。',
  app_sessions:'有效会话用于维持登录。退出、停用或改密会撤销相应会话，系统会清理过期会话。'
}

export function protectionReason(kind, item) {
  if (item.reason) return item.reason
  if (kind === 'models' && Number(item.builtIn)) return '内置模型随系统版本维护，可能与内置备件及参考资料配套使用。'
  if (kind === 'images' && item.active!=null && !Number(item.active)) return '备件已停用，图片随其历史台账保留。'
  return protections[item.id] || (item.protected ? '此项目保存关联业务或审计数据，需按原业务规则处理。' : '')
}
