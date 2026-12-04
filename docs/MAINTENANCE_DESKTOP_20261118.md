# 网页维修页精简 · 2026-11-18

已上线，刷新 <https://czsdsg.cn/maintenance-records> 生效。版本保持 V1.9.10，无新 APK、小程序或正式部署包，无 Git 提交推送。

## 最终界面

按用户最新截图反馈去掉内容区“维修记录”标题及其整行。第一行为周切换、全部/AGV/电气、条数、导出和新增，第二行为范围、楼层、结果及搜索；沿用工作台紫色，不增加说明段或统计卡。表头精简，保留故障、设备、位置、人员和结果数据。范围保留“我参与的/全部记录”及默认值。

## 协作与文件边界

DSH 通过 maintenance-desktop-20261118 实际读取并回执，完成原截图与源码只读审查；它最初建议保留短标题，用户随后明确取消标题，最终按用户最新指示实现。DSH未验收最终成品，追加指示及交付已投递通道，不将投递当作收到。Codex完成源码、成品浏览器核验及部署。

新增 MaintenanceDesktopToolbar.vue，样式全部 scoped；MaintenanceRecords.vue 只定向接入桌面分支、包住旧工具区的移动分支并缩短桌面表格标签。不写另一个 App 聊天负责的共享 CSS、表单和导航。合并前核对共享 Vue 与所存接手文件完全一致，保留其所有移动模板与脚本更改。

**当前 App 联合任务交接提醒**：共享源码已经含本桌面组件与接入。maintenance-visual-20261118 后续构建应带上它，并以本次或更晚生产基线重组，保留 scoped 桌面样式；旧 manifest 的 source/live drift 校验必须保留，不可忽略后直接覆盖。该任务尚未交付的 App 改动不包含在本次服务器更新中。

## 验证

- 最终维修与 App surface 回归 9/9、隔离生产构建通过。较早扩展检查16项中15通过，1项共享库存入口预期未包含另一个聊天新增的 /inventory-count；未修改此无关测试。早期16项全部通过属于库存入口变化前的结果。
- 浏览器使用固定8534既有隔离API的合成记录，只对本聊天标签页临时替换维修模块及其新增样式，结束后清除拦截、关闭标签页并复位视口。未新增端口、未停用另一个聊天仍使用的验证服务。
- 最终1440/1280/760宽度无页面横向溢出，内容h2为0，工具栏86px；已检查类别、跨周/空记录、范围切换、回车搜索、新增弹窗及Excel导出。下载文件5个工作表正确。未向生产新增/修改业务记录；未实测用户真机。
- 为避免夹入 App 半成品，隔离发布保留已部署 App 维修源码与原样线上 CSS；已核验发布前线上维修模块与所用 App 基线在模块文件名归一后完全一致。仅加入桌面模块/样式及必要缓存引用更新。
- 部署前检测到并保留同期工段长履职移除的最新线上版本，重新采集基线并组装。9378项部署核验通过；32个网页文件更新、31个旧引用文件移出有效部署，其他模块实现与原CSS保持。API、数据库、上传、私有配置、Android更新描述和服务进程均保持本次现场基线，不重启。

证据：[最终界面](validation/20261118/maintenance-desktop/final-toolbar.png)、[布局检查](validation/20261118/maintenance-desktop/browser-layout.json)、[专项回归](validation/20261118/maintenance-desktop/maintenance-tests.txt)、[扩展检查](validation/20261118/maintenance-desktop/tests.txt)、[导出检查](validation/20261118/maintenance-desktop/export-check.json)、[部署结果](validation/20261118/maintenance-desktop/deployment-result.json)。

## 恢复

服务器备份 /opt/spare-parts/rollback/maintenance-desktop-20261118，包含原完整网页目录、manifest与RESTORE.json。仅在核对没有更新部署后，将当前网页移入本项目私有回收区，再恢复 web-dist-before；如有后续更新则定向撤回本次桌面改动以保留后续版本。不恢复更早的整包，不覆盖API、业务数据、配置、上传或安装包。部署暂存已可恢复回收到 /opt/spare-parts/recycle-bin/maintenance-desktop-20261118-staging-1794980261152。

交付复核：后续并发上线更新了整页 index 缓存引用；再次核验本次维修模块文件SHA256与交付manifest完全一致，内容标题仍已移除、scoped桌面样式仍存在，没有回退。见[最终线上复核](validation/20261118/maintenance-desktop/final-online-check.json)。9个本聊天早期构建/重复组装目录已移入Windows回收站，最终构建、最新基线及服务器回滚保留，见[回收清单](validation/20261118/maintenance-desktop/cleanup.json)。

## 自定义日期导出

网页点「导出」选择开始和结束日期。默认填入列表所选的一周，导出含首尾日期，沿用现有最长一年限制及页面筛选。导出的文件名和统计口径使用实际日期，列表继续显示原周。

网页及接口共23项专项回归通过。隔离浏览器完成跨周导出、超限阻止、列表日期保持验证。已核对下载文件日期、本人参与范围、结束日明细和五张工作表。生产同步只更新网页，9378项核验通过。恢复前先核对是否已有后续部署。网页备份位于 /opt/spare-parts/rollback/maintenance-date-export-20261118，暂存位于 /opt/spare-parts/recycle-bin/maintenance-date-export-20261118-staging-1794980599327。见[浏览器核验](validation/20261118/maintenance-date-export/browser-result.json)和[上线结果](validation/20261118/maintenance-date-export/deployment-result.json)。

日期校验提示在编辑日期时清除。复测超限后改回有效范围并下载成功，最终版本线上核验 9378 项通过。备份位于 /opt/spare-parts/rollback/maintenance-date-export-20261118-r2。见[最终浏览器核验](validation/20261118/maintenance-date-export-r2/browser-result.json)和[上线结果](validation/20261118/maintenance-date-export-r2/deployment-result.json)。
