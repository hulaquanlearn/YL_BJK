# 手机备件详情排版修正（2026-11-17）

2026-11-17 13:19（北京时间）已同步网页和 App 共用页面，版本保持 V1.9.10。重新进入 App 库存页或刷新手机网页生效，无新 APK、正式部署包或小程序发布。

## 修正范围

- 根因：`mobile-spare.css` 强制详情保持双列，叠加字段内部固定标签列与重复内边距，导致货区、易损件及金额被挤成多行。
- 手机详情统一为单列、左标签右内容；取消标签灰底和表格外框，使用浅分隔线。保持全部原字段、原值及 0 值，不格式化或改写价格数据。
- 收紧弹窗标题、内容边距和分组间距；关闭按钮仍保留 44px 点击高度。较长规格、用途及编号完整换行，保留用途中的显式换行。
- 仅修改 `spare-parts-web-release/src/mobile-spare.css`。选择器限定 `body.workbench-mobile .inventory-detail-dialog`；桌面表格、模型/照片、资料入口、物料折叠状态及业务操作沿用现有实现。

## 验证与边界

1. 手机详情及展开物料信息：正常。使用本地合成记录，检查 320×740、390×844、430×932；“原粮车间备件库”“易损件”“469.03 元”均完整单行显示，内容无横向溢出。标题栏约 61px，关闭按钮 44px。
2. 长文本详情：正常。超长规格和用途自然换行，原用途换行保留，没有截断或隐藏；单价为空时沿用原字段显示规则。
3. 关闭及重新打开：正常。等待弹窗过渡完成后验证关闭、列表重新打开均成功。
4. 桌面详情：正常。1440×1000 保留原双列详情，无横向溢出，控制台无错误。

以上检查使用与线上候选相同的成品 HTML 和线上原 JavaScript，在 8534 隔离入口使用合成业务记录；Android 身份由浏览器模拟。未进行生产账号 UI、原生模拟器、真机或无障碍读屏验收，不能据此宣称完整无障碍合规。

- 网页全量 **809/809** 通过，无失败、跳过或取消；生产构建通过。构建既有大体积模块提示不影响成功。
- 候选取成功构建中的指定手机样式片段，替换线上 HTML 内唯一旧样式片段；反向替换后与原 HTML 逐字一致。其余全部 HTML、JavaScript 及公共资源哈希保持。
- 服务器 **14882** 项部署核验及 **3449** 项回收前最终核验通过。完整活动网页 1066 份，仅 `index.html` 内嵌样式变化，无废弃资源。119 份 API/依赖描述文件、2264 份私有配置/上传文件、网页运行器、Android 更新清单及全部本项目 PM2 PID 保持，无服务重启。
- 公网 `/portal`、`/inventory` 返回的 HTML 哈希与候选一致；备件、仪表盘、模型和盘点四类匿名接口继续返回 401，API 健康为 `database=connected`。
- 没有 SQL、生产业务数据写入、付费模型调用、Git 提交或推送。

截图：[390 手机](validation/20261117/inventory-detail/app-390.jpg)、[320 窄屏](validation/20261117/inventory-detail/app-320.jpg)、[长文本](validation/20261117/inventory-detail/long-text.jpg)、[桌面](validation/20261117/inventory-detail/desktop.jpg)。测量与交互记录：[measurements.json](validation/20261117/inventory-detail/measurements.json)。

## 回滚与回收

完整上一版网页保留在 `/opt/spare-parts/rollback/inventory-detail-mobile-20261117/web-dist-before`，同级 `manifest.json`、`RESTORE.json` 和 `deployment-result.json` 记录前后哈希与恢复方法。恢复前核对当前部署和项目路径，先将当前 `web/dist` 移至新的项目私有回收目录，再还原完整上一版，验证公网、健康和鉴权；不要覆盖后续发布。不需要 SQL 或服务重启。

部署暂存已移入 `/opt/spare-parts/recycle-bin/inventory-detail-mobile-20261117-staging-final`，内有 `RECYCLE.json`，可恢复原暂存路径。Windows 7 项本任务重复构建/传输/临时资料共 240315225 字节已移入系统回收站，未永久删除或清空回收站；保留源码快照、脚本、测试日志、清单和截图。8534 检查服务已关闭且端口释放。[回收记录](../output/CLEANUP_INVENTORY_DETAIL_20261117.json)。
