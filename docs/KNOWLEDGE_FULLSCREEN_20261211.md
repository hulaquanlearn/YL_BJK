# 知识库 PDF 全屏与手势修正（2026-12-11，历史记录）

> 本文记录较早一轮行为；当前已改为**左滑下一页、右滑上一页**，横屏全屏默认适宽，PDF 按需分段读取，见[最新修正](KNOWLEDGE_PROGRESSIVE_READER_20261211.md)。下列旧方向与整页默认行为不再适用。

## 本轮行为

- 全屏跟随手机真实横竖方向，不再对竖屏视口做 CSS 90° 旋转；全屏隐藏文档标题、下载/关闭底栏，仅保留页码及退出全屏。
- 按用户指定：**左滑上一页、右滑下一页**，横竖屏一致。普通方向键仍为左上一页、右下一页。
- 整页状态横滑翻页，双指放大后横滑只拖动内容，不误翻页；双击恢复整页。双指、取消和非横向/短距离滑动不触发翻页；第一页和末页不越界。
- 进入/退出全屏恢复整页，页码保持；旋转设备不重开文件。手机需开启自动旋转。
- 本轮只发布网页内容，不产生新 APK。Android 原生返回栏和系统栏仍保留，iOS 安全区仍保留；这不是原生系统沉浸模式。

## 验证

- PDF 生命周期、加载和知识问答专项 22/22 通过，生产构建成功。系统临时目录曾触发 esbuild 临时文件清理拒绝访问，改用项目独立临时目录后构建通过；未修改 Windows 文件权限。
- Edge + Playwright：App 390×780 → 780×390 → 390×780、网页 1280×800 → 800×1280 → 1280×800。验证无 CSS 旋转、标题隐藏、视口全覆盖、画布整页不越界、两方向翻页、放大后拖动和双击恢复，切换方向保留第 3 页。
- 发布前使用候选静态成品，发布后使用公网真实静态资源复核；两轮业务数据均为合成 25 页 PDF 和模拟身份，无生产账号写操作。没有连接真机/Android 模拟器，未进行 iOS 原生编译与真机验证。
- 扩大知识库回归有一条旧导航 AST 断言失败（75/76），与同期工作区导航组件改造不匹配。本轮没有更改该分类测试，也没有把该导航改造发布到线上。

## 影响范围与交付

- 源码：[PDF 阅读器](../spare-parts-web-release/src/components/PdfReader.vue)、[知识库全屏样式](../spare-parts-web-release/src/views/Knowledge.vue)、[阅读器回归](../spare-parts-web-release/test/pdf-reader-lifecycle.test.mjs)。这些文件有本轮之前的未提交工作，本轮保留它们、不还原或夹带部署。
- 以实时现网静态资源为基线，替换阅读器编译模块和全屏 CSS，重命名受影响的依赖引用；非本轮业务模块保持原有内容（仅必要的资源文件名引用更新）。没有发布本地其他功能修改。
- 发布标识：`knowledge-orientation-20261211-cf606f6d91eb`。
- 入口 SHA256：`a06b3fd9710b9e1f98fe6abf25247e0ea003d138ab2af3ab5035da353b9bd7e7`。
- 49 项更新文件；发布前 81 项现网基线哈希检查，发布后验证完整活动依赖清单、公网页面与阅读器资源、API 数据库连接健康、匿名预览和下载 401，Web/API 进程保持不变。
- 回滚目录：`/opt/spare-parts/rollback/knowledge-orientation-20261211-cf606f6d91eb`。依目录内恢复说明先核对当前发布，再原子恢复旧入口，核对旧基线；保留版本化静态资源兼容已打开会话。部署暂存已移入项目私有回收目录。
- 不改 API、数据库、上传或私有配置，无 Git 提交/推送、应用商店和小程序发布。

## 本地证据

[浏览器结果](../.local/knowledge-orientation-20261211/browser-results.json) · [公网复核日志](../.local/knowledge-orientation-20261211/browser-online.log) · [发布日志](../.local/knowledge-orientation-20261211/deploy.log) · [专项测试](../.local/knowledge-orientation-20261211/pdf-tests.log)

[App 竖屏截图](../.local/knowledge-orientation-20261211/App-portrait.png) · [App 横屏截图](../.local/knowledge-orientation-20261211/App-landscape.png)
