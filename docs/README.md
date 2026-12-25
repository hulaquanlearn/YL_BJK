# 项目文档

当前版本与线上状态以 [项目入口](../README.md)、根目录 `VERSION` 及当前部署和验收说明为准。日常查阅先看 [项目决定](PROJECT_DECISIONS.md) 和 [当前操作与权限](OPERATIONS_CURRENT.md)。

`agv-site-*` 存放建模用的现场原图。`references/` 存放车间参考图、现场照片和厂家资料。`validation/` 存放历次上线核验、恢复清单和关键截图。根目录里的日期文档多为分批交付记录，其中部分也是现有模型的维护依据。文档回收情况见 [清理与回收历史](CLEANUP_HISTORY.md)。

| 内容 | 说明 |
|---|---|
| [guodu/guodu_SAFE 还原依据](ABB_GUODU_SAFE_RESTORE_20261106.md) | 2025 可读源码、2026 BaseMod 门槛、离线执行轨迹、哈希与未确认项 |
| [11月3日追加问题交付](FOLLOWUP_DELIVERY_20261103.md) | 两张近照、PDF/网页报障/三项AI与个人中心；模型上游503及真机边界 |
| [11月3日下午联合接续](JOINT_CONTINUATION_20261103.md) | 老车照片细化、画布与平台页、渐进加载、16模型纠正；584/425回归及生产核验 |
| [AGV车模精修](AGV_MODEL_20261102.md) | 外观首轮及15:29内部第二轮：剪叉/驱动/电控与电源分区、内部近看、395项回归、截图及回滚；不是制造CAD |
| [手机界面与android.18](MOBILE_CLARITY_20261029.md) | 当前手机整改、账号筛选、功能分组、发布核验边界和回收恢复 |
| [项目决定](PROJECT_DECISIONS.md) | 用户要求和变更历史；同一事项以后续明确决定为准 |
| [当前操作与权限](OPERATIONS_CURRENT.md) | 管理入口、知识问答、资料清理及核验边界 |
| [消防点检与一物一码](FIRE_INSPECTION_20261026.md) | 网页/App点检、逐件二维码、原始台账确认、人员区域授权、照片历史和恢复 |
| [App重做与验收](APP_REBUILD_20261024.md) | android.6混合架构、手机业务界面、保留功能与权限、升级和本轮核验边界 |
| [备件模型修正与上线](MODEL_REPAIR_20261023.md) | 当前模型展示、绑定、资源、测试及回滚 |
| [外形待核对模型](MODEL_PENDING_20261023.md) | 101项待核对清单 |
| [模型维护流程](MODEL_WORKFLOW.md) | 资料核对、模型与备件绑定边界 |
| [数据管理交付](DATA_MANAGEMENT_20261020.md) | 数据管理与机器人逻辑的已上线记录 |
| [机器人备份助手](ROBOT_PROGRAM_AGENT.md) | 备份、注释、问答与权限 |
| [AI调用记录与用量](AI_CALL_RECORDS_20261018.md) | 供应商查询和调用记录；历史阶段状态不代表当前部署 |
| [附件预览与检索](DOCUMENT_PREVIEW_V1.4.0.md) | 文件转换、OCR及检索依赖 |
| [废弃功能边界](RETIRED_FEATURES_20261018.md) | 防止恢复旧PLC、制曲履职和旧分析实现 |
| [清理与回收历史](CLEANUP_HISTORY.md) | 区分此前删除、后续回收及恢复证据 |
| [平台标识来源](branding/PROVIDER_MARKS.md) | 当前实际使用标识的来源与用途 |
| [西门子 PLC 电气实训样板](../output/electrical-lab/README.md) | 独立离线教学单页（源码位于 `spare-parts-web-release/src/components/electrical/`，不挂入工作台生产路由） |

当前部署、验收和使用说明在 `output/DEPLOY_V1.9.10.md`、`QA_V1.9.10.md`、`USER_GUIDE_V1.9.10.md`。这些最新源码文档不代表2026-10-19归档包已经重打。
