# 园区模型独立导航 — 2026-12-11

## 功能与权限边界

园区模型从消防点检页面移至智能工作中心主导航，紧接“设备模型展示”右侧；业务板块页同步新增同级入口，独立地址为 `/park-model`。原消防点检页的园区 tab、异步组件及刷新排除特例从有效代码中移除。保留原有园区模型布局、渲染及交互，不新增消防请求。

**权限没有扩大，也没有新增独立授权项。** 园区模型继续使用消防点检的 `fire-inspection` 功能权限与入口隐藏设置，并沿用 `canReadFire` 角色判定。消防 deny 时园区直达被引导到功能受限页；hide 时业务板块和主导航均不显示园区入口。hide 与 deny 沿用项目现有含义：hide 只控制入口，不额外剥夺原本具备的直达阅读权限。管理员沿用原有豁免。

## 发布方法和隔离

没有使用工作区全量 dist 发布。先只读核对 `/opt/spare-parts/web/dist` 真实路径、网页/API 进程及其 cwd，抓取最新线上 4645 份完整文件清单，对全部文件 SHA256 核验。线上当时入口为知识导航已发布版，保留同期知识导航、PDF 阅读、问询与 App 导出更新。

定向发布仅精确改变现网入口模块、Portal、FireInspection 三个业务模块：

- 基于 Babel AST 定位导航节点、消防异步园区组件声明；其他变换均要求唯一精确锚点匹配。
- 每项业务变换保存逆补丁，逆变换必须与现网原模块逐字节一致。
- 园区渲染块复用现网已有实现；其自身业务代码没有重编译或修改。
- 46 份其他模块仅传播版本化资源引用，逆替换逐字节一致。
- 49 份新增版本化 JS 与 1 份入口 HTML，共 50 份发布文件。保留全部旧资源；首次基线为 4645 份，首次候选回退后完整基线为 4694 份；保留并行样式更新后的最终基线为 4695 份，最终发布后为 4744 份。
- 全部改后 JS 经 Babel/esbuild 语法校验，73 模块、644 导入边校验依赖存在及导入/导出对应。

现网发布使用已有共享锁 `/opt/spare-parts/staging/.inquiry-robot-release.lock`，锁内校验入口及全体 before SHA；拒绝旧基线，不覆盖并行已发布修改。新增资源安装完成后再次比对入口 SHA，在同一 dist 目录写临时入口再 `mv -T` 原子切换。失败处理仅当入口仍等于本次 after SHA 时恢复旧入口，避免回滚覆盖后续发布。

最终已发布：`park-model-20261211-7d7a925980eb`（首次候选已回退；中途旧基线候选被安全拒绝，见下文）

入口 SHA256：

```text
before 5774221672ceb85da4f74186377eb4d43c9a57d66cf3f9b6c325bc4ba9a7aac3
after  8a02980d79fdeea8d7e87d1d35166ebf87d74d99c601487e721f9f85fb078245
```

本次不改 API、数据库、账号权限、上传、私有配置，不运行 SQL，不重启网页/API 进程，不打正式全量交付包，不提交或推送 Git。

## 验收证据

主 agent 报告本次 111 项消防/布局/导航专项回归、最终全量前端 1032/1032 测试及隔离临时目录后的最终 Vite 生产构建通过。生产构建仅作验证，不作为部署源。

独立发布验收使用实际 Edge 浏览器和 WebGL，Playwright `route.fulfill` 读取“本次发布物优先、精确现网基线兜底”的资源；未启动本机服务器、未占用 8534。5 组模拟身份分别为管理员、原粮 viewer 员工可读、消防 deny、消防 hide、酿酒无消防权限角色。全部通过：

1. 主导航设备模型→园区模型顺序、同一行、园区在右边；Portal 同步入口紧邻。
2. 独立 `/park-model` 渲染 canvas、厂房标签；切换俯视/立体、复位可用。
3. 园区加载没有任何 `/api/fire-inspection` 请求。
4. 原消防页面不再渲染园区组件或园区按钮。
5. deny 与原无消防角色直达受限；hide 从两处入口消失；可读原粮员工仍能访问。
6. 浏览器无页面异常、无缺失静态文件。

证据（均为独立发布验收生成）：

- [业务板块截图](<../.local/park-model-20261211/local-portal.png>)
- [主导航与园区模型截图](<../.local/park-model-20261211/local-admin-park.png>)
- [消防入口移除截图](<../.local/park-model-20261211/local-fire-without-park.png>)
- [本机浏览器结果](<../.local/park-model-20261211/local-browser-results.json>)
- [模块依赖核验](<../.local/park-model-20261211/artifact-verification.json>)
- [定向发布清单](<../.local/park-model-20261211/release-manifest.json>)

## 备份与恢复

最终现场回滚目录：`/opt/spare-parts/rollback/park-model-20261211-7d7a925980eb`。包含旧入口、完整 before/after SHA、发布清单、精确补丁证据及 `RESTORE.txt`。旧版本化资源全部保留，已打开页面可继续使用原版本。

恢复时先获取同一共享发布锁，要求现网入口等于本次 after SHA，并在 dist 中校验回滚目录的 after 清单；若已存在后续发布，停止并重新对齐基线，不能直接覆盖。将备份入口复制到 dist 内临时文件，保持当前属主/权限，再原子替换入口；校验 before 清单、公网页面及健康。无需恢复或重启 API，不删除任何业务数据、上传、配置或新旧资源。

最终暂存和上传归档以可恢复方式移动到 `/opt/spare-parts/recycle-bin/park-model-20261211-7d7a925980eb`，保留 `RECYCLE.txt` 原路径与状态，不永久删除。

## 首次候选的复核与恢复

首次候选 `park-model-20261211-e5ecb04bec3a` 曾完成部署校验，随后主 agent 独立复核发现定向脚本额外给移动端目录插入园区元数据（源代码没有做相应移动端授权链扩展），且新导航分支 key 需要唯一性核对。立即停止交付认定，获取共享锁并要求入口仍等于该候选 after SHA，校验完整 after 清单后原子恢复原入口 `314e064a…`，再校验 before 清单通过；没有删除任何资源。首次备份目录另有 `REVIEW_ROLLBACK.txt` 说明原因。

修正方案：去除移动端目录额外 patch，将两处新增导航的 VNode key 设为唯一 60；Portal 验收改用实际 `.knowledge-card .workspace-links a` 并强制非空，禁止空选择器跳过顺序断言。重新抓取包含保留资源的最新现网基线，重新生成、浏览器验收，主 agent 复核通过候选 `park-model-20261211-67feb69e84ce` 后才尝试发布。

该候选部署前线上又有并行智能问询样式更新，入口已从 `314e064a…` 变为 `57742216…`，共享锁内基线预检拒绝，尚未建立本次 stage/backup，没有覆盖任何线上文件。再抓取完整 4695 份最新基线，差异仅入口及一份新增问询样式，全部保留。重基线后的最终业务变换证据与 67 候选逐字节一致，见[重基线证明](<../.local/park-model-20261211/rebase-proof.json>)。再次经过全部依赖及 5 角色浏览器校验，在主 agent 已授权的“相同已复核变换可直接发布”范围内部署最终 `7d7a925980eb`。

## 尚未覆盖的验收

- 模拟用户验证的是实际生产前端的角色/权限判定，不等同真实生产账号登录或权限管理数据端到端验收；不签发数据库临时 token，不修改账号。
- API、数据库写入、消防现场拍照及台账业务本次没有修改或执行；仅检查健康和匿名访问保护。
- 未发布或实测 APK、小程序、真机及所有移动端/浏览器组合；园区模型工程真实性沿用原模型，不代表现场测绘。

## 最终线上结果

- 最终发布成功，完整 dist 4744 份 SHA256 全量校验通过；公网 `/park-model`、`/portal`、`/fire-inspection` 入口 SHA 均与最终 after 一致，49 份新增 JS 经公网逐一下载校验通过。见[发布结果](<../.local/park-model-20261211/published.log>)。
- 现场 PM2 名称和真实目录再次确认：`spare-parts-web` 位于 `/opt/spare-parts/web`，`spare-parts-api` 位于 `/opt/spare-parts/server`，均 online；本次发布前后网页/API PID 集合一致，无服务重启。
- 实际 Edge 从 `https://czsdsg.cn` 加载真实公网 HTML/JS/CSS，5 组同样的角色矩阵再次全部通过：导航邻接、Portal 顺序、独立模型、消防入口移除、隐藏/拒绝语义、零园区消防请求及零页面异常。
- 上述角色矩阵只拦截 API 以提供合成身份和隔离数据，不替换公网静态资源，没有真实生产账号登录或业务读写。截图顶部“服务异常”来自隔离 API mock 不含实际健康响应，并非生产健康结论。
- 另开全新无身份浏览器上下文，不使用任何 API mock，直达园区跳转至 `/login?redirect=/park-model`；真实 `/api/health` 返回 200 且 database connected，真实匿名消防权限接口返回 401。见[无模拟公网冒烟结果](<../.local/park-model-20261211/public-smoke.json>)。

最终公网证据已逐张人工读图核对：

- [公网 5 角色浏览器结果](<../.local/park-model-20261211/online-browser-results.json>)
- [公网导航与立体模型](<../.local/park-model-20261211/online-admin-3d.png>)
- [公网俯视模型](<../.local/park-model-20261211/online-admin-park.png>)
- [公网业务板块](<../.local/park-model-20261211/online-portal.png>)
- [公网消防页已无园区入口](<../.local/park-model-20261211/online-fire-without-park.png>)
