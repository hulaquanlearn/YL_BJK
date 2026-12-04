# 维修上报、选人和导出 · 2026-11-18

网页与安卓在线更新已上线。安卓用户在「我的 → 检查更新」安装 1.9.10-android.26，再进入「工作 → 维修记录」。

- 页面顶部直接切换「维修上报」和「我的记录」，左侧可返回工作台。切换时保留已填内容。
- 共同维修人仅从名单点选，支持多选，点开时不会启动文字输入。网页填写弹窗同步调整。
- 用户反馈 App 导出失败。生产 MySQL 中的现有记录能生成 Excel。用站点相同的安全策略复现 App 再次读取临时文件地址失败后，改用原始文件内容交给 App 保存。导出日期、筛选和文件名继续由维修页面提供。

维修与导航回归 12 项、安卓导出脚本回归 4 项、网页生产构建及签名安卓 Release 和 Lint 通过。浏览器对照验证了临时地址读取失败、修复后的文件名称和字节、顶部切换、只读选人和多选保留。模拟器未能完成启动，真机文件保存流程尚未实测。

生产验证共 11937 项，覆盖网页入口、资源哈希、API 健康与登录限制、安装包及更新清单。Android 26 与 Android 25 使用同一签名。部署备份位于 `/opt/spare-parts/rollback/maintenance-header-export-20261118`，恢复步骤见其中的 `RESTORE.json`。已移除的旧网页资源随原目录保留，可恢复。服务器暂存已移入项目私有回收目录。

[安卓安装包](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.26.apk) · [部署核验](validation/20261118/maintenance-header/deployment-result.json) · [记录页截图](validation/20261118/maintenance-header/app-records.png)
