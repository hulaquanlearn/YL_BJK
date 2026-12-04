# 盘点管理手机端下拉刷新（2026-11-20）

## 范围

- 手机 App 的盘点管理移除顶部“刷新”按钮和“1 条 / N 条”汇总，删除对应模板及废弃样式，不保留空工具栏。
- 在页面顶部向下拖动，显示“下拉刷新 / 松开刷新”；达到阈值松手后读取当前筛选、当前页，刷新中显示进度并阻止重复触发。空列表也可下拉。
- 短距离拖动、横向滑动、多指、取消手势、离开页顶时不触发刷新；日期、下拉选择和分页操作不被手势接管。
- 日期/状态/车间筛选、重置、分页、明细与失败重试保留。仅移除条数汇总，不移除业务卡片中的盘点项目数。
- 桌面网页原有刷新按钮、条数显示和表格不变。本轮不修改小程序或原生 APK。

## 实现与验证

- 页面：[Check.vue](../spare-parts-web-release/src/views/Check.vue)；手机组件：[AppInventoryOrders.vue](../spare-parts-web-release/src/app/AppInventoryOrders.vue)。
- 手势状态机：[pull-refresh.mjs](../spare-parts-web-release/src/utils/pull-refresh.mjs)；专项测试：[pull-refresh.test.mjs](../spare-parts-web-release/test/pull-refresh.test.mjs)。
- 手势、账实结果与列表状态相关单元测试 13/13 通过。生产构建通过；有既有大块文件与 PURE 注解警告，无构建错误。
- 构建以本次新读取的生产基线隔离组装：只替换盘点管理模块和专属样式，递归更新依赖哈希；共享核心/库实现、其他页面逻辑和其他样式保持。
- 首次隔离检查发现新增图标会改变公共库导出，已改为复用现有图标。共享状态模块使用生产实际哈希文件进行语义/导出一致性校验后映射，未直接覆盖共享库。
- 本地 320/390 像素 App 界面通过 CDP 真实触摸输入验证阈值、横滑、连续下拉、滚动、失败重试、空结果后恢复与明细；1440 像素桌面刷新和条数保留，均无横向溢出和页面异常。[浏览器结果](validation/20261120/inventory-orders/browser-result.json)、[单元测试](validation/20261120/inventory-orders/regression.txt)。
- 触摸测试发现 Element Plus 加载遮罩淡出期间可能成为随后被移除的触摸目标，现仅对该组件淡出遮罩禁用指针接管，并扩大空列表可下拉区域，已通过不额外等待遮罩结束的手势回归。
- 09:49（北京时间）已备份并上线；1070 份网页文件中更新 33 份、32 份旧哈希文件退出有效目录。11903 项文件哈希、进程、健康及未登录鉴权检查通过，API/数据库/Android 均不变，未重启。[部署结果](validation/20261120/inventory-orders/deployment-result.json)。
- 公网真实静态资源已在 320/390/1440 像素完成相同触摸及桌面交互核验：[公网结果](validation/20261120/inventory-orders/live-browser-result.json)、[初始界面](validation/20261120/inventory-orders/live-initial-390.png)、[达到刷新阈值](validation/20261120/inventory-orders/live-pull-390.png)。本机代理最初连接超时，仅对测试浏览器启用直连后完成，未修改系统代理配置。
- 验收边界：浏览器使用明确的合成测试数据并拦截业务 API，未操作真实业务记录，不等于生产账号全业务流程或手机真机验收；服务器公开静态资源哈希、真实健康及未登录 API 权限另行核验通过。

## 恢复

服务器保留本轮上线前完整网页目录与恢复清单：

```text
/opt/spare-parts/rollback/check-pull-20261120/web-dist-before
/opt/spare-parts/rollback/check-pull-20261120/RESTORE.json
/opt/spare-parts/recycle-bin/check-pull-20261120-staging-1795139394888
```

仅当本轮仍为当前版本时，才能先把有效网页目录移至新的项目私有回收位置，再恢复上述旧目录；随后重新验证公网哈希、健康与进程。若有更新版本，先基于最新基线撤销本轮变动，不能覆盖后续交付。部署暂存已可恢复回收；业务数据、配置、上传及既有回滚资料未清理。

## 发布边界

本轮仅网页，不更新 API、数据库、业务数据、上传、私有配置或 Android，不重启服务，不生成新整站交付包，不执行 Git 提交/推送。线上更新前保留单独回滚副本，部署暂存使用项目私有回收目录可恢复回收。
