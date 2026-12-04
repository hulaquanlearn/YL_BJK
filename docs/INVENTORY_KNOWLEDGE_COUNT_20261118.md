# 库存默认车间、资料阅读与直接盘点（2026-11-18）

网页和 API 于 11:22 上线，11:33 补齐手机盘点标题间距。刷新网页或重新进入 App 即可使用。微信小程序已同步源码，线上版本尚未发布。

- 库存总览按账号默认显示所属车间，系统管理员默认原粮。去掉“全部车间”和清空选项。按权限选择具体车间后使用该车间的字段和位置样式。制曲 263 条、原粮 572 条有效库存均经现场核对。
- 手机点“开始盘点”即进入搜索和填写实盘数。可填 0，可点“与账面一致”，也可分批保存。每次只保存已填写的备件，底部显示本次填写数量。盘点范围按需调整。
- 网页与 App 去掉审批入口和库存冻结逻辑。保存时同步更新库存、盘点标记与差异流水，记录显示“已完成”。保存前账面库存已变化时提示冲突并保留填写内容。历史盘点记录继续可查。
- 资料详情恢复专用样式并收紧留白。附件名称与大小分行，长文件名可以换行。没有摘要时省略该区块。
- 修复旧 WebView 缺少 Promise.withResolvers 导致 PDF 打不开的问题。原 AGV PDF 的加载与翻页已在模拟兼容环境和桌面浏览器验证。

网页 823 项、API 563 项回归通过，生产构建通过。成品浏览器验收 32 项，覆盖手机、短视口、桌面、默认车间、实盘为零与分批保存，以及真实 25 页 PDF。真实 MySQL 验证 11 项，覆盖盘点事务、库存和流水、跨车间拒绝及过期快照冲突。测试写入均已回滚。服务器主部署核验 9298 项，现场复核 3459 项，标题补充核验 1086 项。浏览器使用合成账号和盘点数据，本次未进行用户手机真机验收。

[验收与部署记录](validation/20261118/inventory-knowledge-count/) · [手机盘点截图](validation/20261118/inventory-knowledge-count/mobile-count-entry.png) · [资料详情截图](validation/20261118/inventory-knowledge-count/mobile-knowledge-detail.png)

网页基于已核验的生产基线替换本次涉及的组件及引用。API 更新 8 个文件，仅重启 API。数据库增量只调整新盘点记录的默认状态。本次上线保持现有库存与历史盘点数据。详见[迁移脚本](../server/sql/migration_inventory_direct_save_20261118.sql)。

服务器回滚目录为 /opt/spare-parts/rollback/inventory-knowledge-count-20261118，内含完整的旧网页、API 原文件、数据库原默认值和 RESTORE.json。标题补充前的首页另存为 header-before.html。恢复前核对后续发布及是否已产生新盘点记录，仅恢复所需代码和配置。business-before.json 用于比对，不回灌业务数据。

小程序旧审批页 4 个文件和专用图标已移入 Windows 回收站。本地重复构建及临时上传包一并回收，保留最终成品、验证资料和生产基线。服务器暂存移入项目私有回收区。恢复路径及清单见[本地回收记录](validation/20261118/inventory-knowledge-count/local-cleanup.json)和[现场复核记录](validation/20261118/inventory-knowledge-count/final-verification.json)。
