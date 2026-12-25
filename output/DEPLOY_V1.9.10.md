## 2026-12-23 Android .45 发布

19:07 +08:00 在项目更新渠道发布 Android .45（APK `1392dc875604`），沿用正式签名与 .44 相同。核对线上清单仍为 .44 后备份 `before/latest.json`，`check/` 保留 APK、清单与 SHA256SUMS 副本；先传新 APK（无覆盖），再用临时文件原子替换 `latest.json` 并更新 `SHA256SUMS.txt`。仅操作 `/opt/spare-parts/app-updates/android/`，保留全部历史安装包，未改网页 dist、API、私有配置、数据库或重启服务。回滚资料 `/opt/spare-parts/rollback/android-20261223-45-1392dc875604/`（android45.tgz、before、check、RESTORE.txt、time.txt）；回滚前先核对后续版本与 `.web-deploy.lock`，按 RESTORE.txt 恢复 .44 清单，已装 .45 的客户端不降级。公网清单与本地一致、APK 下载哈希一致、.44 仍可下载。本地发布副本与校验在 `android-app/releases/1.9.10-android.45/`。

## 2026-12-23 维修管理后续修复增量同步

18:37 +08:00 从 repair-ui-20261223-df1d074b 更新至 repair-ui-20261223-66c5e82c。仅同步 `/opt/spare-parts/web/dist/index.html` 与 `assets/`：覆盖入口与同名资源、新增资源，无删除；线上原有 5379 个 assets 全部保留。旧入口备份在 `/opt/spare-parts/rollback/repair-ui-20261223-66c5e82c/`（含 RESTORE.txt 与 SHA256SUMS），回滚只需恢复 index.html。API、私有配置、业务数据库和其他项目未动，未重启服务。公网入口哈希与本地一致、97 项 SHA256SUMS 全部 OK、健康接口 200、4 项匿名 401、96 个资源逐一比对无差异。交付说明与校验文件见 `.local/repair-preview/delivery3/DELIVERY.md` 与 `SHA256SUMS`。

## 2026-12-23 维修管理界面增量同步

16:12 +08:00 从 notify-20261223-6a06a707b7ee 更新至 repair-ui-20261223-df1d074b。仅同步 `/opt/spare-parts/web/dist/index.html` 与 `assets/`：覆盖入口与 23 个同名资源、新增 73 个资源，无删除；线上原有 5306 个 assets 全部保留。旧入口备份在 `/opt/spare-parts/rollback/repair-ui-20261223-df1d074b/`（含 RESTORE.txt 与 SHA256SUMS），回滚只需恢复 index.html。API、私有配置、业务数据库和其他项目未动，未重启服务。公网入口哈希与本地一致、97 项 SHA256SUMS 全部 OK、健康接口 200、4 项匿名 401。交付说明与校验文件见 `.local/repair-preview/delivery/DELIVERY.md` 与 `SHA256SUMS`。

## 2026-12-23 Android .44 工单通知和车间选择

11:17:53 +08:00 从 repairui-20261223-69de894e42a8 更新至 notify-20261223-6a06a707b7ee。核对进程、端口、104 个原网页文件和 API 包配置。保留现场其他差异，备份入口，新增 56 个脚本并原子切换网页入口。11:18:24 +08:00 在项目更新渠道发布 Android .44，保留 .43 安装包，备份并更新清单与校验文件。未更改 API、数据库或重启服务。回滚前核对后续版本，分别按 /opt/spare-parts/rollback/notify-20261223-6a06a707b7ee/RESTORE.txt 和 /opt/spare-parts/rollback/android-20261223-44-077eb8ecc083/RESTORE.txt 执行。

## 2026-12-23 App 维修管理三页统一布局

11:05:57 +08:00 从 records-20261223-77c5ddbdf909 更新至 repairui-20261223-69de894e42a8。核对网页、API 进程及端口、104 个原文件和 API 包配置。保留现场其他差异，备份原入口，保留旧脚本，新增 56 个脚本并原子替换入口。未更改 API、数据库或 Android 安装包。回滚前核对后续版本，按 /opt/spare-parts/rollback/repairui-20261223-69de894e42a8/RESTORE.txt 执行。

## 2026-12-23 App 维修记录与导出入口

10:49:59 +08:00 从 nav-20261223-3d46fd6bf0f0 更新至 records-20261223-77c5ddbdf909。核对 API、网页进程及端口、104 个线上文件和 API 包配置。以现场脚本为基础合入已验证的界面改动，保留其他差异。备份入口，保留原脚本，新增 56 个脚本并原子切换入口。未重启服务，未改 API、数据库或 Android 安装包。回滚前核对后续变更，按 /opt/spare-parts/rollback/records-20261223-77c5ddbdf909/RESTORE.txt 执行。

## 2026-12-23 Android .43 消息入口与常用页

09:17:54 +08:00 从 singleheader-20261223-d303512fa858 更新至 nav-20261223-3d46fd6bf0f0。核对 104 个原文件，备份网页入口并保留旧脚本，安装 55 个脚本并原子切换入口。09:18:30 +08:00 在项目更新渠道发布同签名 Android .43。核验 .42，备份清单和校验文件，先核验 .43 公网下载，再切换 SHA256SUMS.txt 和 latest.json。未重启服务，未改 API 或业务数据。回滚前核对后续版本，分别按 /opt/spare-parts/rollback/nav-20261223-3d46fd6bf0f0/RESTORE.txt 和 /opt/spare-parts/rollback/android-20261223-43-ad1b9603d855/RESTORE.txt 执行，保留新旧 APK。

## 2026-12-23 安卓维修管理和消息中心标题栏

09:07:46 +08:00 基于 inboxnav-20261221-071260133f8c 发布 singleheader-20261223-d303512fa858。核对 104 个原文件并备份入口，保留全部旧资源。安装 55 个新脚本后原子切换入口。只更新网页，不重启服务，未改 API、数据库或 APK。回滚前核对后续变更，按 /opt/spare-parts/rollback/singleheader-20261223-d303512fa858/RESTORE.txt 加锁恢复和复验。

## 2026-12-21 App 维修管理与消息中心

14:00:32 +08:00 在 workbar-20261221-e9a820b724b7 上发布 inboxnav-20261221-071260133f8c。核对 104 个原文件，保留原脚本及入口备份，安装 56 个新脚本后原子切换入口。含维修管理、消息中心、共享工单模块和依赖引用。未修改 API、业务数据或安装包，未重启服务。回滚前核对后续版本并按 /opt/spare-parts/rollback/inboxnav-20261221-071260133f8c/RESTORE.txt 加锁恢复和复验。

## 2026-12-21 App 维修中操作栏

13:48:26 +08:00 基于 working-20261221-204f5c9a18f7 发布 workbar-20261221-e9a820b724b7。核验 104 个原文件，备份后切换操作栏、样式和关联脚本引用，共 56 个网页文件。仅 App 维修中去掉两项新建操作。无服务重启、接口或数据库变动。回滚前核对后续版本并按 /opt/spare-parts/rollback/workbar-20261221-e9a820b724b7/RESTORE.txt 恢复入口。

## 2026-12-21 App 维修中

13:43:32 +08:00 在 report-20261221-cd2efb11c78a 上同步 working-20261221-204f5c9a18f7。核对原入口及 103 份脚本，备份入口后安装新工单模块及关联脚本，核验后原子切换入口，共 56 个文件。保留原静态资源与故障报修样式。未改线上接口、数据或安装包，服务未重启。回滚前核对后续版本，按 /opt/spare-parts/rollback/working-20261221-204f5c9a18f7/RESTORE.txt 加锁恢复原入口并复验。

## 2026-12-21 App 故障报修

13:35:45 +08:00 在 login-20261220-78bd459e9611 上同步 report-20261221-cd2efb11c78a。已比对入口和 103 份脚本，核实原工单模块与本地修改前的构建一致。沿用线上模块依赖，仅替换工单模块、内联表单样式并更新关联资源引用，共 56 个文件。先校验新增静态资源再原子切换入口，旧资源保留。无 API、数据库和安装包变更，未重启服务。

回滚前检查后续版本。按 /opt/spare-parts/rollback/report-20261221-cd2efb11c78a/RESTORE.txt 锁内核对现版和旧资源摘要，原子恢复 before.html，并复核本机、公网入口与权限。

## 2026-12-20 首次登录与 Android .42

23:05:09 +08:00 在 review-20261220-2af653d04e5e 基础上应用 login-20261220-78bd459e9611。先验服务路径、入口、权限依赖及登录文件摘要，备份后仅替换 server/src/routes/auth.js 并重启 spare-parts-api。网页文件未变，未做表结构或业务数据迁移。API 健康检查、数据库连接、匿名拦截、管理员原会话和权限面板均正常。回滚前核对后续变更和 /opt/spare-parts/rollback/login-20261220-78bd459e9611/RESTORE.txt，恢复该文件后只重启 API。

23:10:11 +08:00 将同签名 Android .42 发布至项目自有更新目录。先核对 .41 和线上清单，保留 .41 安装包，备份更新说明与校验文件，先上传并校验 APK，再切换 SHA256SUMS.txt 和 latest.json。旧校验清单仍指向 .34，现已与 .42 同步。公网安装包和 latest.json 摘要一致，下载页复验通过。未提交应用商店或微信平台。

回滚目录 /opt/spare-parts/rollback/android-20261220-42-31ed72a91f78。按 RESTORE.txt 核对后续版本及 .41 包后恢复原 latest.json，并重新生成匹配 .41 的校验文件。保留已下载清单所引用的安装包。已安装 .42 的客户端不会自动降级。

## 2026-12-20 登录后权限与跨端联动

22:36:26 +08:00 已发布 review-20261220-2af653d04e5e。基线 audit-20261220-cf496034732b。核对 103 个脚本、4 份样式、原入口和服务端 5 份文件后，先备份再替换。网页沿用现网依赖，新增 55 个带版本的脚本，切换入口。API 同步 4 个源码文件和 package.json 的说明，仅重启 spare-parts-api。未同步并行开发的机器人模拟功能，未改数据库、上传、私有配置和客户端安装包。

回滚目录 /opt/spare-parts/rollback/review-20261220-2af653d04e5e。先核对后续发布、RESTORE.txt、check/after.txt 和 before/ 对应 check/old.txt 的哈希。按原路径恢复本次覆盖的文件，重启 API，复查健康、身份校验及网页入口。为已缓存页面保留版本化资源。此版本不需要恢复数据库。

## 2026-12-20 消防权限与数据管理联动

21:56:49 +08:00 部署 audit-20261220-cf496034732b。以 ledger-20261220-ad3736292871 为基线，核对线上入口、103 项 JS 依赖和 7 份服务端文件，先备份再切换。保留线上其他增量，只替换入口并新增 57 个版本化资源，同步 5 份 API 源码和 2 份初始化 SQL，仅重启 spare-parts-api。未执行历史整套 SQL。线上 migration_existing.sql 保留原有账号字段差异，只移除旧会话列定义。

回滚目录 /opt/spare-parts/rollback/audit-20261220-cf496034732b。先核对后续发布、check/after.txt、db.sha256、steps.log 和当前库结构。若仍为本次清理后结构，按 RESTORE.txt 先用 restore-db.sql 恢复空表、时间列和注释，再从 before/ 按 check/old.txt 恢复原服务端文件和网页入口并重启 API。旧版按月回收依赖原时间列。schema-before.sql 只供核对，不向在用库批量导入。保留新资源供缓存页面使用。

## 2026-12-20 备件与消防台账分行导入

21:27:03 +08:00 发布 ledger-20261220-ad3736292871，以 mobile-dialogs-20261220-c41a84d204e4 为基线，核对入口、56 个被引用资源及四个接口文件，备份后同步。只重启 spare-parts-api。复用消防导入预览和既有库存事务，不迁移数据库，不改 APK。回滚目录 /opt/spare-parts/rollback/ledger-20261220-ad3736292871，按 RESTORE.txt 核对 check/after.sha256 及后续发布，恢复原接口文件和网页入口，保留新资源与业务数据。

## 2026-12-20 App 弹窗与文字

21:25:56 +08:00 增量同步 mobile-dialogs-20261220-c41a84d204e4。在 qqmail-20261220-4ff194e8fadf 基线上核对 104 个文件，新增 55 个带版本的资源并切换网页入口。21:26:30 +08:00 发布 android41-dialogs-20261220，核对原 .40 清单与安装包、.41 签名及公网字节后切换 latest.json。未改 API 和数据库，未重启服务，未发布应用商店或 IPA。

回滚先核对后续改动及 /opt/spare-parts/rollback/ 下对应发布目录的校验清单，按各目录 RESTORE.txt 分别恢复网页入口或安卓更新清单。保留历史资源和安装包，已安装的 .41 不自动降级。

## 2026-12-20 消防器材台账简化

21:16 +08:00 同步消防页面及 server/src/fire-equipment-ledger.js，网页入口 SHA256 为 335665b53c204a69e59dab129b634f2519b93f5fecba3cb23a4b6ad210240b8c。回滚文件与校验清单位于 /opt/spare-parts/rollback/fire-ledger-20261220-2116，恢复前请核对后续差异。未修改业务数据或 APK。

## 2026-12-20 网页弹窗与文案

21:14:22 +08:00 增量同步 desktop-dialogs-20261220-08f117bce36e，基线 qqmail-20261220-3cd23ae1e311。核对网页入口与 56 个原资源，保留原文件，新增 56 个带版本资源并原子切换入口。回滚前按 /opt/spare-parts/rollback/desktop-dialogs-20261220-08f117bce36e/RESTORE.txt 检查后续变更。没有重启服务。

## 2026-12-20 消防与 Android .40

网页、API 和安卓更新源已同步。消防模块 FireInspection-90d90be2371a.js 基于线上网页增量上线。服务启动完成数据库检查后后台执行到期清理，每小时重查。首次清理历史照片导致服务短暂不可用，已取消启动等待并验证服务。只备份代码和发布入口，不备份已到期的消防数据。

回滚资料位于 /opt/spare-parts/rollback/fire-avatar-20261220-40。恢复前比对当前文件和发布后清单，已有后续更新时仅合并本次差异。API 对应 src 下备份文件，按运行中的 PM2 路径单独重启 spare-parts-api。网页恢复入口时保留哈希资源，Android 更新入口恢复 latest.json 不会自动降级已安装设备。程序回滚不能恢复已清除数据。

Android 发布目录 android-app/releases/1.9.10-android.40，APK SHA256 为 bf8cf27dd89a9155bc844bba04b113bee24314227d829337368516ea42766bc4。未发布应用商店或小程序。

## 2026-12-20 QQ 邮箱输入

21:13:12 +08:00 同步 qqmail-20261220-3cd23ae1e311。基于公网入口 e90b238fa899 校验 105 个文件，增量替换邮箱组件和对应样式，上传 55 个版本化资源后原子切换网页入口。未重启服务，未改接口、权限或数据库。恢复前核对 /opt/spare-parts/rollback/qqmail-20261220-3cd23ae1e311/RESTORE.txt 和 check/after.sha256。

## 2026-12-20 网页账号权限

21:12:17 +08:00 精简权限弹窗说明，基于 fire-avatar-20261220-40 核对 105 个文件，增量同步 56 个带版本的资源和网页入口。未改接口。回滚前核对 /opt/spare-parts/rollback/permissions-20261220-ef65ca3adb8d/after.sha256 和后续变更，按同目录 RESTORE.txt 恢复入口。

21:07:19 +08:00 同步 permissions-20261220-23efdf82a6b9。以 profile-20261220-02253f9caa06 为基线核对入口和依赖共 105 个文件，新增 57 个带版本的资源后原子切换 index.html。仅更新网页，不重启服务。回滚前按 /opt/spare-parts/rollback/permissions-20261220-23efdf82a6b9/RESTORE.txt 核对 after.sha256 和后续变更，仅恢复入口，保留带版本资源。

## 2026-12-20 个人资料

21:05:29 +08:00 同步 profile-20261220-02253f9caa06。网页沿用线上 stock-map 基线，在核对 105 个入口和依赖文件后增量替换入口，新增 57 个带版本的资源。API 增量同步 src/app.js、src/avatar.js，仅重启 spare-parts-api。启动时幂等创建 app_user_avatars，按当前登录账号存一张头像。未变更权限、账号字段及历史数据。本次未发布 APK 或小程序。

恢复目录为 /opt/spare-parts/rollback/profile-20261220-02253f9caa06。按 RESTORE.txt 和 check/after.sha256 复核后恢复目录内原入口及对应的 server/src/app.js，若有后续发布先合并差异。保留头像表和图片。增量组装与验证在 .local/profile-review。

## 2026-12-20 维修作业标准与 App 弹窗

2026-12-20T20:48:24+08:00 发布 maintenance-word-20261220-word779aac88dbf0。从 repair-dual-20261220-android38 的网页及接口基线上增量同步入口和 57 个带版本的资源、7 个接口文件。仅重启 spare-parts-api。增量建表 maintenance_standards，原记录和附件不变。本次未更改安卓安装包与更新清单，复核独立发布的 .39 仍有效。

回滚前核对 /opt/spare-parts/rollback/maintenance-word-20261220-word779aac88dbf0/after.sha256 和最新变更。按同目录 RESTORE.txt 及 before.sha256 只恢复原 5 个文件，保留新表和数据、新模块及版本资源，重启接口并复核。暂存已移入 /opt/spare-parts/recycle-bin/maintenance-word-20261220-word779aac88dbf0，以解压目录和 after.sha256 为准，初始压缩文件未包含最后的样式修正。

## 2026-12-20 Android .39「我的」

2026-12-20T20:43:11+08:00 发布 android39-profile-20261220。现场核对 PM2 归属、接口监听与 .38 清单后，在 /opt/spare-parts/app-updates/android 增加 digital-workbench-1.9.10-android.39.apk，并原子替换 latest.json。包 SHA-256 为 51b7bd1fe1dc1d6cd9000c150946f283ce885ae3d95e8bcfa71f0b8945c36880。网页、接口和数据库无改动，无重启。未提交应用商店。

回退前核对 /opt/spare-parts/rollback/android39-profile-20261220/after.sha256 与现行文件。根据同目录 RESTORE.txt 和 before.sha256 校验后恢复备份的 latest.json。保留历史安装包，已安装设备不会自动降级。发布暂存已归入 /opt/spare-parts/recycle-bin/android39-profile-20261220。

## 2026-12-20 工单通知与 Android .38

2026-12-20T20:14:06+08:00 发布 repair-dual-20261220-android38。从维修管理按车间适配版本及 .37 升级，替换 4 个服务端文件，新增 repair-alerts.js，发布 .38 APK 和 latest.json。只重启 spare-parts-api，网页、数据库结构及业务数据不变。安装包 SHA256 为 1c737d9ec9d70697f7f3ac7ddaf8dbd5b48bee577258ca46346720795b90715a。

恢复前按 /opt/spare-parts/rollback/repair-dual-20261220-android38/RESTORE.txt 核对现场与历史清单，只还原 before.sha256 对应文件并重启接口。保留新增资源和旧安装包，恢复更新清单不会给已安装的手机自动降级。暂存位于 /opt/spare-parts/recycle-bin/repair-dual-20261220-android38。

## 2026-12-20 维修管理按车间适配

北京时间 19:50:09 发布 repair-fields-20261220-sitede5d9b7985d5，基线 repair-management-20261220-hub6f3bd698c167。比对并备份 7 个 API 文件、网页入口并核对 57 个静态资源。幂等增加 repair_orders.site_json JSON NULL，不回填旧单。仅重启 spare-parts-api，保留旧资源与安卓更新清单。

回滚前核对 /opt/spare-parts/rollback/repair-fields-20261220-sitede5d9b7985d5/RESTORE.txt、before.sha256 和 after.sha256，确认无后续修改，再恢复原代码和入口、重启 API，保留新增列及全部业务数据。暂存已移至 /opt/spare-parts/recycle-bin/repair-fields-20261220-sitede5d9b7985d5。

## 2026-12-20 维修管理

北京时间 19:32:42 发布 repair-management-20261220-hub6f3bd698c167。基线 repair-history-20261217-rr80fb36688b74。按现场网页保留其他并行改动，替换 3 个 API 文件、网页入口并增加 57 个带版本脚本，仅重启 spare-parts-api。无数据库迁移，原路由继续支持消息和点检。保留旧静态资源供已打开页面使用。

发布校验和恢复说明见 /opt/spare-parts/rollback/repair-management-20261220-hub6f3bd698c167/RESTORE.txt，核对后按 before.sha256 恢复被替换的文件，重启 API 并复核服务。暂存已回收至 /opt/spare-parts/recycle-bin/repair-management-20261220-hub6f3bd698c167。旧包和安卓更新清单不变。

## 2026-12-17 工单完工自动生成维修记录

北京时间 14:29:34 发布 repair-records-20261217-rr80fb36688b74，以 repair-scope-20261217-wsb3831d68e866 为基线，核对并保留原站其他模块，更新网页入口、56 个关联脚本及 10 个 API 文件。14:31:45 通过 repair-history-20261217-rr80fb36688b74 调整其中 3 个 API 文件，兼容原粮和酿酒旧表单。仅重启 spare-parts-api。安卓安装包和清单未变。

qu_maintenance_records 幂等增加 source_order_id、唯一索引 uk_maintenance_source_order 和 location_text，不改写原记录。自由位置没有结构化楼层时库内 floor 为 0，接口返回 null。两个批次的上线清单和恢复说明在 /opt/spare-parts/rollback/ 对应发布编号目录，暂存已移至 /opt/spare-parts/recycle-bin/ 同编号目录。恢复时先检查是否已有新工单、新分类或关联记录，保留字段、索引和业务数据。核对后按发布逆序参考 RESTORE.txt 操作，有新数据时须保持读取兼容。

## 2026-12-17 安卓消息入口和分车间维修

北京时间 14:14:35 发布 repair-scope-20261217-wsb3831d68e866。基于 messages-20261216-a0efb40abd70 核对线上差异，保留未涉及的网页逻辑。更新 API 15 个文件、网页入口及 56 个关联脚本、安卓 .37 和更新清单，共 74 个文件。仅重启 spare-parts-api，两个网页进程保持在线。

repair_orders、qu_maintenance_records 各幂等新增 workshop_code，原有记录默认 qu_making。现场副本及校验见 /opt/spare-parts/rollback/repair-scope-20261217-wsb3831d68e866/RESTORE.txt。暂存已回收至 /opt/spare-parts/recycle-bin/repair-scope-20261217-wsb3831d68e866。回滚前必须核查新增的其他车间数据，有跨车间数据时须保留隔离逻辑，禁止让旧版无车间条件的接口读取。保留业务数据、旧包和静态资源。

## 2026-12-16 消息中心和维修工单

北京时间 14:04:25 验证发布 messages-20261216-a0efb40abd70。以 robotux-20261215-796be1e16fb1 的线上入口和 100 个引用脚本为基准，只合入公共入口、工单和消息相关改动，保留既有线上模型、目录及其他功能。入口 SHA256 为 34fc951e1438a9239435736b11278045cee702c37ea8b9d648696c06a43410f2。已核对上线清单 67 个文件，包含 API 6 个、网页入口及脚本 59 个、Android .36 项目更新清单及安装包 2 个。

API 仍由 spare-parts-api 监听 127.0.0.1:3000，仅重启该实例。spare-parts-web 两个实例保持原进程，端口 8503。新增 platform_messages 表用于本人账号或角色的权限更新，既有 repair_messages 保持独立，未回填历史。保留旧更新包和私有配置。未上传小程序或应用商店。

备份与恢复说明位于 /opt/spare-parts/rollback/messages-20261216-a0efb40abd70/RESTORE.txt。核对 before.sha256、after.sha256、live.sha256 和后续差异再按说明恢复。暂存目录已转入 /opt/spare-parts/recycle-bin/messages-20261216-a0efb40abd70，含原路径、时间和清单。回滚保留业务表、历史与旧静态文件。旧整站包未重做。

## 2026-12-15 ABB 模型观察与程序运行

发布 robotux-20261215-796be1e16fb1，基于 repair-inbox-20261215-01 校验并保留并行改动。更新 ABB 模型与程序面板、样式及静态引用。入口 SHA256 为 2723a75ff5bdc01d08e42848fdbb989facd4f70760fb0925071f9045388f0034。未重启服务，未变更模拟执行引擎、API、数据库及模型资产。回滚见 /opt/spare-parts/rollback/robotux-20261215-796be1e16fb1/RESTORE.txt。

## 2026-12-15 IRC5 控制柜加载提示

发布 cabload-20261215-e79ec71299da，前版 cabmenu-20261215-2c0c41c0bb19。仅更新模型页的加载状态及其引用，网页入口 SHA256 为 d128619f744624da49638359f9b1792f1e1caa92593f0a284f0d274d82d4d8e2。未重启服务，未改 API、业务数据或模型文件。回滚见 /opt/spare-parts/rollback/cabload-20261215-e79ec71299da/RESTORE.txt。

## 2026-12-15 IRC5 控制柜部件标签

发布 cabmenu-20261215-2c0c41c0bb19，前版 step-20261215-9fb34dbdfcea。仅更新网页，移除场景设置中重复的柜内入口，新增柜体点击后的部件标注。网页入口 SHA256 为 31477f5d2a284942ce1faf8e5db5ac603051619ea9e5ccda96f2cdff4363eaf2。未重启服务，未修改 API、数据库或模型文件。恢复见 /opt/spare-parts/rollback/cabmenu-20261215-2c0c41c0bb19/RESTORE.txt。

## 2026-12-15 上甑程序单步定位、阻塞提示与运行结果

发布 step-20261215-9fb34dbdfcea，前版 repair-mail-20261215-3。网页入口 SHA256 为 17366f88c82dcd6540c9c0002d2eee7610a39e77993435b2720b6daa31f7112b。更新程序运行面板、仿真工作线程和 server/src/robot-sim.js，仅重启 spare-parts-api。保留业务数据、备份库和现场配置。恢复见 /opt/spare-parts/rollback/step-20261215-9fb34dbdfcea/RESTORE.txt。

## 2026-12-15 信号排查手动输入与独立接料开关

发布 inputs-20261215-29ee2235c2d5，前版 irc5-interior-1215-c456ac5602c2。更新网页信号排查面板、I/O 表、仿真工作线程及服务端 robot-sim.js、routes/robot-program.js。网页入口 SHA256 为 79e8223e10a6a38a8dcd59016f2d903736ade7d33b346c1dfa0eb392591492ec。仅重启 spare-parts-api，未改数据库或备份库。恢复见 /opt/spare-parts/rollback/inputs-20261215-29ee2235c2d5/RESTORE.txt。

## 2026-12-15 上甑机器人三种运行模式

发布 run-20261215-c3b973c57f91，前版 workorders-20261215-1。网页入口 SHA256 为 85d71b6168c3597571fd22a610002499a5200a9bdc88777040c80f51410322f8。基于维修工单发布后的网页合并机器人组件，更新机器人仿真和路由六份服务端文件，仅重启 spare-parts-api。未更改业务数据库或备份库。恢复说明见 /opt/spare-parts/rollback/run-20261215-c3b973c57f91/RESTORE.txt。未发布 APK 或小程序。

## 2026-12-15 智能问询多轮对话

发布 dialog-20261215-62df1f31df64，前版 brief-20261215-fa969229c899。网页入口 SHA256 为 0f563f3dde94a64d71c8ee667b67a6be82410aaaccc9462467a9626db4e215e8。更新两个网页入口及问询路由、知识检索和调用审计，新增 server/src/inquiry-dialogue.js，仅重启 spare-parts-api。无数据库变更。恢复步骤见 /opt/spare-parts/rollback/dialog-20261215-62df1f31df64/RESTORE.txt。未发布 APK 或小程序。

## 2026-12-15 智能问询简答与追问

发布 brief-20261215-fa969229c899，前版 pair-20261215-420e73104836。网页入口 SHA256 为 cf5f9ac588eafef0a5609588b3ea77c1357078f861576f4cfe98c01efdf7d403。同步网页和 server/src/routes/inquiry.js，仅重启 spare-parts-api。恢复步骤见 /opt/spare-parts/rollback/brief-20261215-fa969229c899/RESTORE.txt。未发布 APK 或小程序。

## 2026-12-15 破曲与五粮双连廊

仅更新网页，发布 pair-20261215-420e73104836。前版 restore-20261215-7e5d9ae8e35d，入口 SHA256 为 773426c5b5e75f2523a830420288c883bba239d150845a91d025ba9ab4d90ee3。恢复步骤见 /opt/spare-parts/rollback/pair-20261215-420e73104836/RESTORE.txt。

## 2026-12-15 上甑机器人助手恢复旧版

发布 restore-20261215-7e5d9ae8e35d。在 apporder-20261214-b88b0ba6857a 上撤回 trace 和 height 两次上甑助手更新，保留园区、原粮及移动端更新。入口 SHA256 为 234d60a10bb767507ca7a26988a183ac349c73aaeb9b5e5e4214a3d0806ece18。仅重启 spare-parts-api，未操作数据库和机器人备份库。恢复本次发布前的状态见 /opt/spare-parts/rollback/restore-20261215-7e5d9ae8e35d/RESTORE.txt。

## 2026-12-14 App 备件工作台顺序

仅更新 App 加载的网页资源。发布 apporder-20261214-b88b0ba6857a，切换前核对线上资源清单，原入口与恢复步骤在 /opt/spare-parts/rollback/apporder-20261214-b88b0ba6857a/。新入口 SHA256 为 2b4b7e0a1d02a1d121d80828be2b7ebeee9c8c98e05ccdab3292bea0337573bf。未更新 API 或 APK。

## 2026-12-14 接曲站 ABB 模型与双带承托

网页 qusix-20261214-602906f38fb0 保留部署前的移动端样式调整，仅同步相关网页资源。复用服务器原有 ABB GLB，模型与本地文件校验一致。入口 SHA256 为 62af29ac5faeb0883a4b54eb48e3f2d6952e22ab71622bb82756aaf30086040f。恢复说明见 /opt/spare-parts/rollback/qusix-20261214-602906f38fb0/RESTORE.txt。

## 2026-12-14 接曲站三维演示与五层连廊

网页 qusix-20261214-669aea9a7312 基于 qusix-20261214-93a1cc597662，仅更新园区和工作台相关网页资源。入口 SHA256 为 1bd53e6e9c0636feea0a1486e7460cd9092c6f6e1a0337dc1b53c75140ff3ad8。恢复说明见 /opt/spare-parts/rollback/qusix-20261214-669aea9a7312/RESTORE.txt。

## 2026-12-14 制曲楼西端外墙

网页 qusix-20261214-93a1cc597662 基于 qusix-20261214-09cb94d13add，仅更改园区模型。入口 SHA256 为 05d7e506b7e1f770b5ebb01d7047418b8f4827a617af7ca42e0a66ef19e0342c。回滚说明见 /opt/spare-parts/rollback/qusix-20261214-93a1cc597662/RESTORE.txt。

## 2026-12-14 制曲房号与接曲、码垛演示

网页 qusix-20261214-09cb94d13add 基于 qusix-20261214-ea60c3f780ec。入口 SHA256 为 f212a432a9f3d9518ff846e81565b3fcd2e250bbd5acda0304a5f74749ba2d97。仅更新园区和门户相关脚本及入口，保留旧静态资源。回滚说明见 /opt/spare-parts/rollback/qusix-20261214-09cb94d13add/RESTORE.txt。

## 2026-12-14 制曲楼、工作站与园区道路及小拱桥

网页 qusix-20261214-ea60c3f780ec 基于 qusix-20261214-33177212236b，入口 SHA256 为 70c54308d7f09ec435f6bf1e8f3b70728f70c196a266a3d4b4718375f991c0c1。上线前已核对服务和线上文件，保留旧资源，回滚说明见 /opt/spare-parts/rollback/qusix-20261214-ea60c3f780ec/RESTORE.txt。新增九张中控静态设备图及网页脚本，未修改后端或连接中控。

## 2026-12-14 制曲五层连廊与东西曲房

网页 qusix-20261214-33177212236b 基于 qusix-20261214-29887fe99d7e，入口 SHA256 为 4865366616684d18cb7cbe1eef67603f6deb5bb9fc290f6a2859634a39fb383b。同步前已核对线上文件与服务归属，保留旧资源及回滚说明 /opt/spare-parts/rollback/qusix-20261214-33177212236b/RESTORE.txt。仅更新网页。

## 2026-12-14 制曲楼栋方位修正

网页 qusix-20261214-29887fe99d7e 基于 qusix-20261214-b87aeaf7c8da，入口 SHA256 为 da523fe31c09ecadbb574120aba5ebb5f4f225438083e529c04d02f5c8bcb9c6。回滚见 /opt/spare-parts/rollback/qusix-20261214-29887fe99d7e/RESTORE.txt。仅切换网页入口和依赖资源，旧资源保留，暂存资料已移入同名私有回收目录。

## 2026-12-14 制曲六栋楼与一楼运曲路线

网页 qusix-20261214-b87aeaf7c8da 基于 height-20261214-97a71001d8fa，入口 SHA256 为 034ec1d52cdb0b9557850b3cc02f9f982c2d7a40e716f1e9f232d63c30d8bc3b。按 /opt/spare-parts/rollback/qusix-20261214-b87aeaf7c8da/RESTORE.txt 加锁、核验清单后恢复原入口。保留旧资源，暂存资料在同名私有回收目录。API、数据库和现场中控未改。

## 2026-12-14 糟面测高按作者源码执行

发布 height-20261214-97a71001d8fa，前版 trace-20261214-96e56c66d6c6，入口 SHA256 为 1ac1d67512ff55412906ceee9e3a7ba9f18797a2f89ca090a5feb8b254df9e18。更新网页预演面板、浏览器解释器与 API 的 6 份相关代码，仅重启 spare-parts-api。原始备份、台账和数据库不变。按 /opt/spare-parts/rollback/height-20261214-97a71001d8fa/RESTORE.txt 加锁核验并回滚。原脚本保留，暂存资料在同名私有回收目录。

## 2026-12-14 ABB 机器人按程序预演

网页和 API 已发布 trace-20261214-96e56c66d6c6。前版为 rawpark-20261214-5faa9b920677，保留园区和原粮层号更新。入口 SHA256 为 3c6899d3160cd43d92da77660ad0ac5a8845d070cfabcf47230f9cd31e24b377。仅重启 spare-parts-api，未操作数据库、备份库或现场设备。回滚按 /opt/spare-parts/rollback/trace-20261214-96e56c66d6c6/RESTORE.txt 加锁核对网页和 API 清单，恢复原入口与 server/src 下 robot-sim.js、robot-cell-sim.js。旧网页脚本保留，暂存资料在同名私有回收目录。

## 2026-12-14 原粮车间货架层号

网页 layers-20261214-c6837dde0618 已发布，入口 SHA256 为 2c249904995a897d0a6fb93b10a102c8510f92d36ee0ac899a363b6e9d476ded。以线上 line-20261213-6e57e1f08278 为基准，仅更新层号展示、定位和相关脚本引用。回滚按 /opt/spare-parts/rollback/layers-20261214-c6837dde0618/RESTORE.txt 加锁核对并恢复入口。

## 2026-12-13 酿造车间入口

发布 line-20261213-6e57e1f08278，前版 park-road-20261213-b1950b7b73bd。入口 SHA256 为 aab3f566bbb39f43b0b9901a6bb8f8eeb78a24411eb6d44a71d6c055d0be5c8e。网页更新 Portal、园区场景、相关引用链和已登录访问的 models/brewing-line/line.html 与 line.js。未更改 API、数据库及客户端，服务未重启。

服务器 /opt/spare-parts/rollback/line-20261213-6e57e1f08278 留有原入口、前后清单和 RESTORE.txt。原脚本保留。回滚时获取 staging/.inquiry-robot-release.lock 并确认 after.sha256 仍匹配，按说明原子还原原入口并校验 before.sha256。发布暂存件移至 recycle-bin/line-20261213-6e57e1f08278。

## 2026-12-13 工作台园区主路与连廊

网页发布 `park-road-20261213-b1950b7b73bd`，基线 `fix-home-20261212-9430be3ef94b`。新入口 SHA256 为 `15d41fed1ac0688a85c45816f70ef5c201600cfb554f7ab9df52608776863ad1`。只更新园区布局、场景和静态引用链。原有脚本保留，未重启服务或变更 API、数据库及客户端。

在 /opt/spare-parts 下，回滚资料位于 `rollback/park-road-20261213-b1950b7b73bd/`，暂存文件已移至同名 recycle-bin 子目录。回滚时持有 staging/.inquiry-robot-release.lock，核对 web/dist 的 after.sha256 和备份的 before.sha256，若有后续变更先核查。按 RESTORE.txt 原子还原入口，验证旧清单和公网访问。

## 2026-12-12 工作台和问询修复

当前发布 `fix-home-20261212-9430be3ef94b`，基线 `home-20261212-15b27ad2cd02`。网页入口 SHA256 为 `df952a750d3ceb6465c72b6caaf027be1b649cbf7e07d1c461b60841006e1e82`。保留现场资源，只更新入口、工作台和引用链。API 更新 server/src 下的 inquiry-intent.js、inquiry-quantity.js、routes/inquiry.js，仅重启 spare-parts-api。无 SQL、配置、APK 变更。

在 /opt/spare-parts 下，采用 staging/.inquiry-robot-release.lock 互斥。回滚目录 `rollback/fix-home-20261212-9430be3ef94b/` 含旧入口、88 个依赖脚本、三个 API 文件和校验清单。先在 web/dist 与 server/src 分别验证 after.sha256、api.sha256，在备份目录验证 before.sha256、old-api.sha256。发现后续版本时停止覆盖。按 RESTORE.txt 同目录原子恢复原文件、保留属主和权限，仅重启 API，复核旧清单、健康、入口和匿名权限。现场使用 Node v22.23.1 和项目 .deploy-tools/pm2-7.0.3/node_modules/pm2/bin/pm2。暂存物已移至对应 recycle-bin 子目录。

此前 15:52 被回收的当日 9 组回滚资料已校验并复制回原路径，原回收记录保留。历史清单中已退出部署的 2204 个资源放在 `rollback/recovered-20261212-home/`，恢复早期版本前按对应清单核实并补回所需文件。不得将整个历史目录覆盖到线上。下方为此前发布记录。

## 2026-12-12 五阶段网页更新与 Android .34

本次沿用 V1.9.10。网页已在服务器原有资源上更新对应模块和引用，保留阶段三之后的独立 AGV 机械结构更新。生产构建仅用于核验源码，整目录覆盖会丢失现场差异。未更换 API、运行器、业务数据、上传或配置，无数据库迁移。部署前核对进程、目录和文件哈希，入口原子切换，旧资源保留供在途会话及回退使用。

服务器项目目录为 `/opt/spare-parts`。各步备份在 `rollback/<发布标识>/`。从新到旧核对当前入口和该步清单，按同目录 `RESTORE.txt` 恢复该步前的入口。存在后续发布时先比对差异，避免覆盖独立改动。回退第四阶段只回到 AGV 更新完成后的基线。网页发布暂存物移至对应 `recycle-bin` 子目录。

| 顺序 | 发布标识 |
| --- | --- |
| 1 | ux-20261212-s1-6f8250d2b7af |
| 2 | ux-20261212-s2-cb91cdfd7174 |
| 3 | ux-20261212-s3-d088c5474611 |
| 独立发布 | agv-mechanical-20261212-8cce56f8a94c |
| 4 | ux-20261212-s4-989e812337d1 |
| 5 | ux-20261212-s5-b6cee819b079 |

第五阶段发布时网页入口 SHA256 为 `843db797e5c9bdf4a8e5eb413d1e27ef9170d7b748e4eae62094166abffc354c`。安卓升级清单单独备份在 `rollback/android-workbench-20261212-34/`。恢复清单只影响后续检查更新，不会降级已安装手机。未发布到应用商店。

## 2026-12-11 智能问询语义兜底与资料分析引用（已上线）

发布 `inquiry-semantic-20261211`。仅定向更新API的[意图模块](<../server/src/inquiry-intent.js>)、[授权资料检索](<../server/src/inquiry-knowledge.js>)、[问询路由](<../server/src/routes/inquiry.js>)。从现网取逐文件基线，持共享锁验证before/after SHA，备份后原子替换，仅重载 `spare-parts-api`。本地198/198、独立新增suite53/53、真实DB/模型候选七问与上线HTTP七问及权限通过；两条截图原句均返回站内AI资料分析与原文引用。健康connected、匿名401、最终源码SHA、网页入口哈希及网页PID不变通过。API重载后首次健康连接短暂拒绝，自动重试恢复，无回滚。

备份 `/opt/spare-parts/rollback/inquiry-semantic-20261211` 保存原三模块、before/after清单及恢复说明；暂存已可恢复移至 `/opt/spare-parts/recycle-bin/inquiry-semantic-20261211`，有原路径和published状态，不永久删除。恢复前持 `/opt/spare-parts/staging/.inquiry-robot-release.lock` 并确认现网匹配本次after；有后续发布则停止并重合并。只恢复这三模块并重载API，不恢复数据库/配置/上传/网页。临时QA认证哈希finally清理，审计保留。没有迁移、业务数据/私有配置改动、前端重建、正式打包、APK/小程序发布或Git提交/推送。[详细验收、边界及最终SHA256](<../docs/INQUIRY_SEMANTIC_20261211.md>)

## 2026-12-11 园区立面与连廊穿插修复（已上线）

发布 `park-geometry-20261211-8c5120af75e5`。仅重编译园区组件及内联共享几何/原布局，使用现网 Vue/Three 运行时，新增版本化 JS/CSS 并传播父引用。51份变动（组件、CSS、48个仅引用传播JS、入口HTML），完整4794份前置/4844份最终SHA通过；旧资源不覆盖，父模块逐字节逆变换、入口去新CSS/逆引用证明及11建筑/12连廊/7河点/1房间/说明与现网字面量等值门禁通过。未把含无关修改的本地全量dist上传。

入口由 `ddfb8c8b66aa50c3201aa14aaea16203da0af70e3364b32142d80326c5fc745a` 原子切换至 `92dc72904db37b6f1ae10f1fb3b54565172f315ca26f35eebd427a5d19435600`。网页/API PID均保持不变；不更新API、不执行SQL、不改数据库、业务数据、上传、私有配置或权限。

回滚目录 `/opt/spare-parts/rollback/park-geometry-20261211-8c5120af75e5` 含原入口、前后全清单和RESTORE；恢复前持共享发布锁并验证现网仍匹配本次after，存在后续发布则停止重合并。暂存已可恢复移至 `/opt/spare-parts/recycle-bin/park-geometry-20261211-8c5120af75e5`。不批量删除旧版本化资源，不打正式包、不发布APK/小程序、不提交或推送Git。公网4入口与全部51份变动文件逐SHA、健康connected、匿名消防权限401/跳登录、线上真实静态Edge29视角/9检查均通过；模型交互用隔离API/身份，未做真实生产账号登录授权验收。详细证据见[几何修复记录](<../docs/PARK_GEOMETRY_REPAIR_20261211.md>)。

## 2026-12-11 智能问询完整链路修复（已上线）

发布 `inquiry-functional-20261211`。仅更新 API 的 `src/inquiry-intent.js`、`src/inquiry-knowledge.js`、`src/routes/inquiry.js`，使用从现网下载的逐文件基线，持共享问询发布锁校验 before/after SHA256，备份后原子替换并仅重载 `spare-parts-api`。本地 145/145、真实 DB/DeepSeek 候选、上线 HTTP 问答/权限、公网健康/401、最终三文件 SHA256 及网页入口/PID 保持不变核验通过。API 重载后首次健康探测 connection refused，自动重试恢复且后续验收通过；未触发回滚。

回滚目录 `/opt/spare-parts/rollback/inquiry-functional-20261211` 含三文件原件、before/after 清单和 RESTORE。恢复前持 `/opt/spare-parts/staging/.inquiry-robot-release.lock` 并确认现网匹配本次 after，存在后续变更则停止重合并；仅恢复三个模块并重载 API。暂存已可恢复移至 `/opt/spare-parts/recycle-bin/inquiry-functional-20261211`，有原路径和发布状态，不永久批量删除。未修改网页、库存/知识正文/业务数据、上传或私有配置；无迁移、正式打包、APK/小程序发布、Git 提交/推送。[详细验收与最终 SHA256](<../docs/INQUIRY_FUNCTIONAL_20261211.md>)

## 2026-12-11 知识分类编辑紧凑化（已上线）

发布 `knowledge-navigation-compact-20261211-6575c34c93d0`，基线 `8a02980d79fdeea8d7e87d1d35166ebf87d74d99c601487e721f9f85fb078245` → `ddfb8c8b66aa50c3201aa14aaea16203da0af70e3364b32142d80326c5fc745a`。仅重新编译知识导航组件与样式，依赖模块仅传播版本化引用并逐字节逆变换证明；保留现网其他代码、旧资源和必要回滚。此前候选预检发现同期发布造成基线变化，写入前已拒绝，重新按最新完整现场合入；被拒候选的两份上传已可恢复回收。完整 4744 份前置与 4794 份最终文件哈希、公网 knowledge/portal 和所有更新静态资源核验通过；API 健康正常，匿名导航请求 401。网页/API 进程均未重启，API 路由与配置模块哈希前后一致；不执行 SQL，不改数据库、知识正文、附件、上传或私有配置。

回滚入口与哈希清单位于 `/opt/spare-parts/rollback/knowledge-navigation-compact-20261211-6575c34c93d0`，恢复旧入口即可，旧版本化资源保留；本次暂存进入 `/opt/spare-parts/recycle-bin/knowledge-navigation-compact-20261211-6575c34c93d0`，记录原路径和时间，可恢复。不打正式包、不发布 APK、不提交或推送 Git。[验收](QA_V1.9.10.md)

## 2026-12-11 园区模型移至设备模型右侧（已上线）

发布 `park-model-20261211-7d7a925980eb`。园区模型改为智能工作中心独立 `/park-model` 入口，主导航紧邻“设备模型展示”右侧，业务板块同步；移除消防页面旧园区 tab 与相关加载/刷新特例。沿用原消防功能权限与入口隐藏设置，没有新增移动端目录或扩大授权。

以最新现网 4695 份完整基线定向更新 3 个业务模块、46 个仅引用传播模块，共 49 份新增 JS 加入口 HTML；最终 4744 份 SHA256 校验通过。入口由 `5774221672ceb85da4f74186377eb4d43c9a57d66cf3f9b6c325bc4ba9a7aac3` 原子切换为 `8a02980d79fdeea8d7e87d1d35166ebf87d74d99c601487e721f9f85fb078245`，保留同期问询样式更新。未使用含并行改动的本地全量构建部署，未改 API、数据库、上传、私有配置，网页/API 进程不重启。

回滚目录 `/opt/spare-parts/rollback/park-model-20261211-7d7a925980eb` 含旧入口、前后 SHA 清单、精确补丁证明与恢复说明；回滚须持同一发布锁并核对现网仍匹配本次 after，存在后续发布则停止重合并。新旧版本化资源保留供已打开会话使用，暂存已可恢复移入同标识项目私有回收目录。首次候选因复核发现多余移动端配置而锁内恢复，修正候选因并行入口变化被预检拒绝，均有完整记录；最终重新对齐基线并复验成功。未打正式包、发布 APK/小程序或提交/推送 Git。[详细发布与证据](<../docs/PARK_MODEL_NAVIGATION_20261211.md>) · [验收](<QA_V1.9.10.md>)

## 2026-12-11 智能问询卡片对齐（已上线）

发布 `inquiry-alignment-20261211-b57109a6d2a6`。仅新增问询 scoped 样式并原子切换网页入口，共 2 份文件；保留线上 JS 和其他页面，91 项入口及引用资源后置 SHA256 校验通过。卡片统一顶对齐，图标/标题/箭头固定三列，取消悬停上移；手机间距与减少动态效果设置保留。入口由 `314e064ad6d57e20118c5ccc76e0600831aaf99d72122b2facb5491f87887ac1` 变为 `5774221672ceb85da4f74186377eb4d43c9a57d66cf3f9b6c325bc4ba9a7aac3`。发布准备期间并行入口变化触发基线保护，未写线上；核对现场恢复至已验证基线后成功发布。

回滚目录 `/opt/spare-parts/rollback/inquiry-alignment-20261211-b57109a6d2a6` 保存旧入口、前后 SHA 清单及恢复说明。恢复前核对 after 清单，再用同目录临时文件原子恢复旧入口并校验 before 清单；保留版本化资源供已打开会话使用。暂存已可恢复移入项目私有回收目录同标识路径。公网问询/portal、问询 JS/新 CSS 哈希、API 数据库健康及匿名身份接口 401 均通过，网页/API 进程未重启。无 API、数据库、配置、上传、APK 或小程序变更，未打正式交付包或提交/推送 Git。[验收](<QA_V1.9.10.md>)

## 2026-12-11 知识资料按浏览量排序（已上线）

发布 `knowledge-order-20261211-r2`，基于现网知识路由只替换一行列表 ORDER BY：浏览量降序、文档名称升序（中文拼音）、ID 升序；在 LIMIT/OFFSET 前执行。保留现网搜索字符集修复、导航配置与 PDF Range 支持，未覆盖工作区其他修改。无网页资源、数据库结构、业务数据、上传或私有配置变更，仅重载 `spare-parts-api`，网页进程不变。

知识路由 SHA256 从 `91ec310176b8966162165ed02e481757d89b604e0986f5b7c54dd6f16228e762` 更新为 `8adb81f396c8e39e8d0db2841604165701904eec63f9841c616dc43ae2e27c20`。锁内校验基线、保留旧路由并原子替换；回滚目录 `/opt/spare-parts/rollback/knowledge-order-20261211-r2` 含旧路由、前后 SHA 和 RESTORE.txt。恢复前确认当前路由仍匹配 after.sha256，再按说明原子恢复旧路由并只重载 API；如已有后续发布则须重合并，不能覆盖。

真实 MySQL 排序和三类现有账号 15 组跨页检查、数据库健康、公网知识页未变哈希与匿名 API 401 均通过。首次发布因验收选择不存在的启用制曲角色而自动回滚，随后改用现有角色重发；首次回滚资料仍保留。两批暂存已分别可恢复移入 `/opt/spare-parts/recycle-bin/knowledge-order-20261211` 与 `/opt/spare-parts/recycle-bin/knowledge-order-20261211-r2`，含原路径及状态记录。不发布 APK/小程序、不打正式包、不提交或推送 Git。[验收](QA_V1.9.10.md)

## 2026-12-11 知识库统一管理（已上线）

发布 `knowledge-navigation-20261211-209b8452ecff`，以最新线上完整 4595 文件基线定向更新 51 份网页文件，4645 份最终文件 SHA256 核验通过。入口 `e703050ac2aaa05e81315866abd8e6ea15d2d2f6b82036ba78a4550d13583f76` 原子切换为 `314e064ad6d57e20118c5ccc76e0600831aaf99d72122b2facb5491f87887ac1`。生产 Knowledge 模块仅替换侧栏、迁移选项 slot 和相应 handler，47 个模块仅传播资源引用且逆替换字节一致；保留同期问询、导出与 PDF 更新。此前发现并行发布时拒绝旧基线，未写线上文件。

API 仅增导航配置模块及 GET/PUT 路由，在最新现网路由上定向合入，保留已上线 PDF Range 支持。备份位于 `/opt/spare-parts/rollback/knowledge-navigation-20261211-209b8452ecff`，含旧网页入口、旧知识 API 路由、前后 SHA 清单和 [RESTORE.txt](</opt/spare-parts/rollback/knowledge-navigation-20261211-209b8452ecff/RESTORE.txt>)。仅重载 spare-parts-api，网页进程保持不变。本次预检发现旧的 PM2 bin 快捷路径不可用，实际核验后使用 `/root/.nvm/versions/node/v22.22.0/lib/node_modules/pm2/bin/pm2`（PATH 使用运行中 Node v22.23.1），未修改主机 PM2 安装。仅执行知识导航专用配置/历史表的幂等初始化，不运行历史 SQL，不改业务知识、库存、上传或私有配置。回滚时恢复旧入口与 API 路由，保留导航配置历史供恢复。

线上真实会话测试只签发并清理本次临时 token hash，不输出令牌、不修改账号权限；管理员同内容保存、revision 读回、409、查看账号 GET/PUT 与匿名 401 均通过，业务知识记录总数前后一致。公网页面、全部 50 份更新静态资源哈希与 API 健康通过。暂存及本次旧基线归档进入 `/opt/spare-parts/recycle-bin/knowledge-navigation-20261211-209b8452ecff` 并保留恢复记录；历史有效资源和回滚资料保留。未打正式交付包、提交或推送 Git。 [验收](QA_V1.9.10.md) · [使用](../docs/KNOWLEDGE_NAVIGATION_20261211.md)

## 2026-12-11 PDF 按需加载与全屏阅读（已上线）

发布 `pdf-progressive-20261211-f6a0fd82ea1d`，仅更新阅读器、Knowledge 的 PDF 加载回调及依赖引用，49 份网页增量、89 项前置和 137 项后置资源 SHA 校验通过；API 仅替换文件预览流与 Range 下载额度计数两处，不发布其他本地改动。现场并行更新触发旧基线保护后，重新捕获 `f755662b228caac30381e100bf512bb22c2227697ff08d278fdb52b5f2130b54` 并复测，保留同期问询与 App 导出样式更新。入口新 SHA：`e703050ac2aaa05e81315866abd8e6ea15d2d2f6b82036ba78a4550d13583f76`。

API 新 SHA：`src/app.js` 为 `1de6621b8551b8dea2f1423a408a23a172b6fa2f50954f26eca9ff2c4d16085d`；`src/routes/knowledge.js` 为 `a47232b89279590878aff779c42035ec4802b2c48830f179e5ee61d510e1362c`。锁内备份并按文件原子替换；只重启 API，网页进程不变。重启后的首次健康检查短暂连接拒绝，经重试恢复；本机与公网数据库健康、页面/关键资源 SHA、匿名 preview/download 及匿名 Range 401 全部通过。

回滚目录 `/opt/spare-parts/rollback/pdf-progressive-20261211-f6a0fd82ea1d` 包含原入口、两份 API、前后清单与 `RESTORE.txt`。恢复前核对当前 after 清单，再以同目录临时文件原子恢复入口和两份 API，重启 API 并校验 before 清单和健康；若已有后续发布须先对齐新基线。旧版本化资源保留供已打开会话使用。发布暂存已可恢复移至同标识 `/opt/spare-parts/recycle-bin/`，保留恢复记录。无数据库/配置/上传变更，无 APK/小程序发布，无 Git 提交或推送。[验收](QA_V1.9.10.md) · [详细记录](../docs/KNOWLEDGE_PROGRESSIVE_READER_20261211.md)

## 2026-12-11 App 备件导出标题行布局（已上线）

发布 `app-parts-export-layout-20261211-f0dfafbbbab4`。仅新增库存页 App 定向样式并原子切换入口，2 份文件更新，88 项资源哈希核验。初次发布因同期问询更新触发基线保护，未修改线上；重取最新入口 `975a3458ee4664b9b215c3725ac2b537de3855eba8c5bec01f084d4dd77e5b8e`，复测后发布，保留同期所有更新。当前入口 SHA256：`f755662b228caac30381e100bf512bb22c2227697ff08d278fdb52b5f2130b54`。

回滚资料 `/opt/spare-parts/rollback/app-parts-export-layout-20261211-f0dfafbbbab4` 含原入口、前后哈希及 `RESTORE.txt`，核对基线后原子恢复入口即可；保留旧版资源供现有会话使用。发布暂存已移至同标识的项目私有回收目录，保留原路径与恢复方式。服务器侧公网入口/脚本/样式、API 健康与匿名导出 401 均通过，进程未重启。无 API/数据库/配置/上传修改，无 APK、小程序发布或 Git 推送。[验收](QA_V1.9.10.md)

## 2026-12-11 移除智能问询固定追问（已上线）

发布 `inquiry-followup-20261211-d22f0133f1a9`。基于包含 App 备件导出的最新现网入口 `f0f976722de5ed8fab3c7da2c39e1271cd90dbe26cf64f3ab1c3eb168d473144` 定向重编译问询模块并更新引用，沿用现网全部 CSS 与其他页面，不部署工作区无关改动；49 份更新和 135 项完整资源清单核对通过。原子切换后的入口 SHA256 为 `975a3458ee4664b9b215c3725ac2b537de3855eba8c5bec01f084d4dd77e5b8e`。

备份 `/opt/spare-parts/rollback/inquiry-followup-20261211-d22f0133f1a9` 含原入口、前后哈希及 `RESTORE.txt`；按说明先核对当前基线再原子恢复入口，保留版本化旧资源供已打开会话使用。暂存已移至 `/opt/spare-parts/recycle-bin/inquiry-followup-20261211-d22f0133f1a9`，保留路径记录。公网页面/资源哈希、API 健康和匿名 POST 问询 401 通过；网页/API 进程未重启，无 API、数据库、上传、私有配置、APK 或小程序发布，也无 Git 提交/推送。 [验收及已知非本轮失败项](QA_V1.9.10.md)

## 2026-12-11 网页智能问询视觉优化（已上线）

发布 `inquiry-design-20261211-d3c0d3e72122`，基于线上知识库全屏修正版定向编译问询组件与 scoped CSS，并重链接受影响资源；新增/更新 49 份网页文件，完整核对 135 项新旧资源哈希。业务 setup AST 对比仅新增卡片标题/图标元数据，无查询逻辑变化。入口由 `a06b3fd9710b9e1f98fe6abf25247e0ea003d138ab2af3ab5035da353b9bd7e7` 原子切换为 `6f43011073ebaf9ee6f276c707193fc033cd47a661204a961b69a873f5006c25`。首次发布前检测到并行更新，校验拒绝旧基线且未写线上文件；重新捕获最新基线后发布成功，保留知识库更新及其他在用页面。

回滚目录 `/opt/spare-parts/rollback/inquiry-design-20261211-d3c0d3e72122` 包含原入口、前后校验清单与 `RESTORE.txt`；恢复前核对当前清单，再原子恢复入口。旧资源保留以服务已打开的会话。暂存进入 `/opt/spare-parts/recycle-bin/inquiry-design-20261211-d3c0d3e72122`，可按记录恢复。公网问询入口/资源哈希、API 健康与匿名问询 401 通过，网页和 API 进程未重启。未修改 API、数据库、上传、私有配置或原生客户端；未打正式交付包、提交或推送 Git。 [验收](QA_V1.9.10.md)

## 2026-12-11 App 备件导出（已上线）

备件总览增加共用导出入口，复用现有 API 与 Android 保存桥接，无需新 APK。基于最新线上版本定向发布 49 份文件，87 项资源哈希核验通过；未覆盖同期其他更新。发布前旧基线保护曾拦截一次，重新抓取并验证后发布成功。网页/API 进程未重启，业务数据、上传、私有配置均保留。服务器侧公网入口与库存脚本校验、API 健康及匿名导出 401 通过。本机公网浏览器受连接/TLS 失败影响未完成，不等于生产账号验收。

发布标识 `app-parts-export-20261211-c41848f27b93`。回滚资料位于 `/opt/spare-parts/rollback/app-parts-export-20261211-c41848f27b93`，按其中 `RESTORE.txt` 核对并恢复入口。发布暂存已移入同标识项目私有回收目录，保留旧版本资产供现有会话使用。无 SQL、Git 提交/推送或原生包发布。[详细记录](../docs/APP_PARTS_EXPORT_20261211.md) · [验收](QA_V1.9.10.md)

## 2026-12-11 知识库在线阅读（已上线）

更新网页与 App 共用阅读器。定向发布核验 49 份更新资源和 38 份既有资源，并原子切换网页入口。网页和 API 进程持续运行。回滚入口与校验文件位于 `/opt/spare-parts/rollback/knowledge-reader-20261211-3500352c52f0`，恢复前按 `RESTORE.txt` 核对。部署暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-11 库存列宽、库位定位与模型展示（已上线）

按线上版本定向更新，校验 51 份更新文件以及 36 份沿用资源。网页入口原子切换。回滚目录为 `/opt/spare-parts/rollback/inventory-position-20261211-1a64d99e444e`，按 `RESTORE.txt` 核对后恢复。网页和 API 进程持续运行，发布暂存已进入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-11 库存、功能权限及控制室（已上线）

按线上版本定向更新，核验 49 份版本化网页文件、37 份既有资源和 3 份 API 源码。API 启动幂等补齐 `app_feature_permissions.entry_visibility`，仅重启 `spare-parts-api`。回滚目录为 `/opt/spare-parts/rollback/workbench-ui-20261211-56f2125adabb`。按 `RESTORE.txt` 恢复入口及 API，并保留权限配置列。发布暂存已进入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-10 角色默认权限与账号权限（已上线）

发布核验 49 份版本化网页文件、37 份既有网页资源及 6 份 API 源码。API 启动时幂等创建 `app_feature_permissions`，仅重启 `spare-parts-api`。回滚目录 `/opt/spare-parts/rollback/feature-permissions-20261210-efaa3f3c6d0c` 保留原网页入口、原 API 文件、校验和及 `RESTORE.txt`。恢复时保留权限配置表。部署暂存已移至项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-10 ABB 备份导入与机器人资料库回归（已上线）

在用版本定向更新机器人程序的 ZIP 文件选择处理。校验 49 份版本化文件及 37 份既有资源，原子切换网页入口。公网机器人程序页面及资源正常，匿名访问备份接口返回 401。回滚资料位于 `/opt/spare-parts/rollback/robot-import-20261210-d4a8d67dcf0e`，按 `RESTORE.txt` 核对后恢复。部署暂存已移至项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-10 安卓 1.9.10-android.33（已发布）

先校验并发布独立安装包，再原子切换安卓更新清单。公网清单、安装包和校验文件与本地一致。旧安装包继续可下载，发布暂存已回收。回滚目录为 `/opt/spare-parts/rollback/android-workbench-20261210-33`，按 RESTORE.txt 恢复更新清单与校验文件。已安装 .33 的设备应以更高版本修复。 [下载安卓 APK](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.33.apk) · [验收](QA_V1.9.10.md)

## 2026-12-10 工作台功能入口与权限（已上线）

基于线上在用版本定向更新网页与 App 共用前端，原子切换入口并核对 49 份更新文件及 37 份既有资源。网页和 API 进程持续运行。最后一批回滚目录为 `/opt/spare-parts/rollback/feature-visibility-20261210-3ba630d42012`。如需回退本次全部入口调整，按两个回滚目录的 RESTORE.txt 依次恢复，第一批回滚目录为 `/opt/spare-parts/rollback/feature-visibility-20261210-3be6b3d210f7`。两批发布暂存均已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-10 消防器材台账删除权限（已上线）

基于服务器在用版本定向更新网页权限入口与一份 API 源码，仅重启 `spare-parts-api`。网页入口原子切换，48 份新资源及其余 37 份既有资源通过校验。回滚文件和 `RESTORE.txt` 位于 `/opt/spare-parts/rollback/fire-ledger-permission-20261210-d36e41af71ba`，发布暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-10 补货清单金额与筛选（已上线）

基于在用网页定向更新补货清单组件和样式。发布核验 49 份版本化文件及 37 份既有资源，原子切换网页入口，服务持续运行。回滚入口和校验置于 `/opt/spare-parts/rollback/replenishment-display-20261210-88f3aa067e8d`，部署暂存已移至项目私有回收目录。后续消防权限发布已包含本次补货更新。如需单独回退补货页面，应基于届时在用网页处理。 [验收](QA_V1.9.10.md)

## 2026-12-09 网页备件库存明细列布局（已上线）

后续居中物料编码和备件类型，回滚目录为 `/opt/spare-parts/rollback/inventory-code-alignment-20261209-491fd549a4a8`。已核对正式入口、资源校验和、API 健康及匿名访问拦截，暂存已回收。

定向更新在用网页的备件总览组件，核对 48 份版本化资源和 37 份既有资源。回滚目录为 `/opt/spare-parts/rollback/inventory-columns-20261209-7fc2875db267`，按其中 `RESTORE.txt` 恢复。暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-09 App 工具台账卡片与网页备件表头（已上线）

定向更新 App 和网页共用前端，原子切换网页入口。核验 48 份版本化资源和 37 份既有资源，网页与 API 服务持续运行。回滚文件和校验清单位于 `/opt/spare-parts/rollback/tool-ledger-app-20261209-ae9b7849368c`，按目录内 `RESTORE.txt` 核对后恢复。发布暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-09 三维库位备件资料入口（已上线）

货架和货位显示编号已同步。发布核验网页资源和制曲模型的实际授权读取。上一版网页入口、制曲模型和校验清单位于 `/opt/spare-parts/rollback/warehouse-numbers-20261209-69cd23a6f9a3`，按 `RESTORE.txt` 恢复。发布暂存已移入项目私有回收目录。

货架标牌提示精简在最新线上版本上单独同步。回滚入口及校验清单位于 `/opt/spare-parts/rollback/warehouse-label-cleanup-20261209-f304f98a6bc3`，发布暂存已入项目私有回收目录。

基于线上版本定向更新三维库位，原子切换网页入口。校验 48 份版本化资源和 77 份既有资源。回滚文件和校验清单位于 `/opt/spare-parts/rollback/warehouse-docs-20261209-e322de69ca21`，按目录内 `RESTORE.txt` 核对后恢复。发布暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-09 备件库存合并回收与数据管理界面（已上线）

发布更新了四个 API 文件及网页数据管理组件。备件与关联库存仍在同一事务内回收。仅重启 `spare-parts-api`。回滚文件位于 `/opt/spare-parts/rollback/data-stock-simplify-20261209-f187e3368f18`，按目录内 `RESTORE.txt` 操作。本次发布暂存和已回滚的首轮暂存均已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-09 流水全选与盘点、核对记录回收（已上线）

API 启动时幂等创建 `business_record_archive`。上线仅重启 `spare-parts-api`，网页入口和 48 份版本化资源已核验。回滚文件和校验位于 `/opt/spare-parts/rollback/data-record-recycle-20261209-ebfd916d090e`，部署暂存已回收。按目录内 `RESTORE.txt` 恢复代码。恢复单条记录可按 `record_kind`、`record_id` 和 `audit_id` 核对后移除对应的回收标记，原盘点单、明细、照片和模型核对原文均从原数据读取。 [验收](QA_V1.9.10.md)

## 2026-12-09 备件详情完整展示与原位编辑（已上线）

在当时线上成品中更新备件总览组件与关联资源引用。原子切换网页入口，并核验 48 份版本化资源和 77 份既有资源。网页和 API 进程持续运行。回滚入口及校验清单位于 `/opt/spare-parts/rollback/inventory-inline-edit-20261209-1dc1698fa82d`，恢复前按目录内 `RESTORE.txt` 核对线上版本。发布暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-09 出入库流水只清理记录（已上线）

网页在生产成品上更新流水管理组件。API 仅更新流水清理、查询和计数相关文件，启动时幂等创建 `stock_movement_archive`。仅重启 `spare-parts-api`，网页进程继续运行。发布前备份位于 `/opt/spare-parts/rollback/stock-movement-archive-20261209-24e6658f68c9`，恢复时按 `RESTORE.txt` 操作。

历史流水回收清单位于 `/opt/spare-parts/recycle-bin/stock-movements-before-20261201`。恢复前核对 `SHA256SUMS.txt` 和 `manifest.json`，使用 `RESTORE.sql` 仅恢复本批流水的可见性，保留原始流水和审计。 [验收](QA_V1.9.10.md)

## 2026-12-08 网页表格标题左对齐（已上线）

在正式网页入口原子更新表格的共用样式，核对 76 份引用资源的校验和。回滚入口位于 `/opt/spare-parts/rollback/table-left-20261208-e6c0d350152b`，按目录内 `RESTORE.txt` 操作。发布暂存已移至项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-08 工具台账直接维护与故障问询示例（已上线）

基于当时线上成品定向更新网页和 App 共用前端，原子切换入口。校验 47 份更新资源和 29 份未改动资源，网页与 API 进程持续运行。备份位于 `/opt/spare-parts/rollback/tool-inquiry-direct-20261208-26f9ba0ab6e2`，恢复前按同目录的 `RESTORE.txt` 核对当前发布。发布暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-08 工具台账详情与备注（已上线）

详情调整和停用修改记录的网页及 API 回滚位于 `/opt/spare-parts/rollback/tool-ledger-nohistory-20261208-ae5783a6c896`。备注仅在详情展示为后续网页更新，回滚入口位于 `/opt/spare-parts/rollback/tool-ledger-notes-20261208-cd2209902389`。按各自目录的 `RESTORE.txt` 核对前后校验和是否有后续发布。两次发布暂存均已移入私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-08 消防按月管理、盘点照片与窄窗口台账（已上线）

更新网页和 App 共用前端。公网四个入口及 48 份版本化资源通过校验，网页和 API 进程持续运行。回滚入口、前后校验清单和恢复说明位于 `/opt/spare-parts/rollback/ui-fixes-20261208-45246653262f`，发布暂存已回收。 [验收](QA_V1.9.10.md)

## 2026-12-08 工具台账跨页勾选与行内操作（已上线）

同步网页及工具台账两份 API 文件，重启项目 API。回滚入口、API 文件及前后校验清单位于 `/opt/spare-parts/rollback/tool-ledger-selection-20261208-27710d2bf42d`，恢复时按同目录 `RESTORE.txt` 核对。发布暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-08 消防器材详情与批量工具栏（已上线）

同步器材台账工具栏与详情卡片。公网工作台、消防点检及 47 份网页资源通过校验，网页和 API 继续运行。上一版入口、校验文件与 `RESTORE.txt` 位于 `/opt/spare-parts/rollback/fire-ledger-polish-20261208-1f660fb34429`，发布暂存已回收。 [验收](QA_V1.9.10.md)

## 2026-12-08 消防器材详情单件删除（首次上线）

基于线上在用版本更新网页详情，原子切换入口。公网工作台、消防点检及 47 份版本化资源通过校验。网页和 API 继续运行。上一版入口、前后校验文件与 `RESTORE.txt` 位于 `/opt/spare-parts/rollback/fire-detail-delete-20261208-5bcaab571cdd`。正式暂存和因线上基线变更而停止的暂存均已回收。 [验收](QA_V1.9.10.md)

## 2026-12-08 智能问询库存结果与快捷示例（已上线）

更新智能问询共用网页和 3 个 API 文件，只重启 `spare-parts-api`。回滚目录为 `/opt/spare-parts/rollback/inquiry-inline-20261208-d5fb034bd0a3`，内含原网页入口、原 API 文件、校验清单和 `RESTORE.txt`。保留已打开页面所需的旧版资源。正式暂存及未采用的两轮暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-08 备件台账与库存一并删除（已上线）

同步库存删除界面及三份数据管理 API 源码，仅重启 `spare-parts-api`。未执行数据库迁移。上一版入口、API 原文件、前后校验清单和恢复说明位于 `/opt/spare-parts/rollback/stock-master-delete-20261208-962caab04841`。发布暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-08 数据管理六组分类清理（已上线）

更新网页与三份数据管理相关 API 文件，仅重启 `spare-parts-api`。发布保持既有业务表结构。回滚目录 `/opt/spare-parts/rollback/data-cleanup-all-20261208-1993a48312fc` 保存上一版网页入口、原 API 文件、前后校验清单及 `RESTORE.txt`。发布暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-08 数据管理页内删除（已上线）

以当时在用的网页入口为基础发布，校验线上工作台、个人中心及 48 份版本化资源。网页和 API 进程继续运行。上一版入口、前后校验清单及 `RESTORE.txt` 位于 `/opt/spare-parts/rollback/data-cleanup-inline-20261208-62c402f0527c`。两次因在用版本变化而停止的暂存及最终发布暂存均已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-08 工具台账导入导出、详情与回收站（已上线）

同步网页和工具台账 API，重启项目 API。启动时幂等补充工具台账删除时间字段。上一版入口及三份 API 与迁移文件保存在 `/opt/spare-parts/rollback/tool-ledger-operations-20261208-997a5824b40d`。恢复前按同目录 `RESTORE.txt` 核对最新版本及回收站数据，保留数据库字段和操作历史。发布暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-08 工具台账页面与备件总览（已上线）

从正式网页版本生成本次定向更新，原子切换入口并校验 44 份网页资源。网页和 API 进程持续运行，旧版资源供已打开的页面加载。上一版入口、前后校验清单与恢复步骤位于 `/opt/spare-parts/rollback/tool-ledger-layout-20261208-267f1a68c825`。发布暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-08 消防月记录、盘点照片和工具台账入口（已上线）

同步消防月份展示和清除、器材台账工具栏、盘点照片，以及工具台账独立管理入口。仅重启项目 API。代码和网页回滚目录为 `/opt/spare-parts/rollback/fire-inventory-20261208-6b61c1176c8f`。两个发布暂存已移入项目私有回收目录。

10 月点检及月范围回收批次为 `2cbe64f7-b42d-45d6-ab20-5f394ac2427c`。11 月点检及月范围分两批回收，恢复时先恢复月份批次 `d6b524b6-46d9-433e-98c1-94e85b20fefd`，再恢复记录批次 `77569ddc-ac85-4cce-8743-2f8f9ab181b6`。批次及表行保存在私有数据库，服务器回滚目录对应批次含核对回执。代码回滚与业务数据恢复独立执行。 [验收](QA_V1.9.10.md)

## 2026-12-08 智能问询通用设备识别（已上线）

同步问询路由、意图解析和审计 3 个 API 文件，仅重启 `spare-parts-api`。回滚目录为 `/opt/spare-parts/rollback/inquiry-domain-20261208-1722cdead5cf`，按 `RESTORE.txt` 恢复，部署暂存已回收。 [验收](QA_V1.9.10.md)

## 2026-12-08 智能问询 AI 通用参考（已上线）

同步服务端问询、设备判断和调用审计，共 4 个文件，仅重启 `spare-parts-api`。回滚目录 `/opt/spare-parts/rollback/inquiry-ai-20261208-e32d0aed8cb7` 内有原文件、校验清单和 `RESTORE.txt`。部署暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-08 原粮车间工具台账（已上线）

同步工具台账 API 及网页和 App 共用页面。API 启动执行 `migration_tool_ledger_20261208.sql`，新增工具台账、导入批次和修改日志表。通过正式接口导入 425 条，复传仍为同一批次。首批代码、网页入口和校验位于 `/opt/spare-parts/rollback/tool-ledger-20261208-3171a73ba76b`。

按用户要求精简页面，第二次只切换共用网页入口。回滚目录为 `/opt/spare-parts/rollback/tool-ledger-20261208-eb5215124e3e`，按 `RESTORE.txt` 恢复。两个部署暂存均已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-08 智能问询输入框与故障分流（已上线）

更新智能问询共用页面和 `server/src/inquiry-intent.js`，仅重启 `spare-parts-api`。输入框保持在问答区上方，AGV 常见口语故障直接进入维修知识。网页入口和 API 原文件保存在 `/opt/spare-parts/rollback/inquiry-flow-20261208-854ea00da0ad`，按 `RESTORE.txt` 恢复。部署暂存已回收。 [验收](QA_V1.9.10.md)

## 2026-12-07 消防点检照片类型核对（已上线）

同步手机网页和 App 共用页面。指定器材与照片识别类型不一致时提示人工核对，提供原照重试及重拍。此次通过原子切换网页入口发布。回滚目录为 `/opt/spare-parts/rollback/fire-type-review-20261207-00f0f82983d4`，恢复前核对 `web-after.sha256`，按 `RESTORE.txt` 恢复入口。部署暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-05 网页库存翻页与批量勾选（已上线）

北京时间 18:44:18 切换网页入口。库存模块与关联版本化资源共 37 份通过公网 SHA256 核验，服务器原有 1,742 份资源及私有配置校验通过。网页和 API 进程保持运行。

回滚目录为 `/opt/spare-parts/rollback/inventory-selection-20261205-2872051c5970`。先按 `web-after.sha256` 核对在用版本，再按 `RESTORE.txt` 原子恢复旧入口并核验公网访问与 API。服务器暂存已移入同名项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-05 网页库存与 App 维修上报（已上线）

以生产在用版本组装，新增 37 份版本化资源，原子切换网页入口，并逐份核对公网资源和原有文件校验。服务进程、数据库和 Android 安装渠道沿用现有版本。刷新电脑网页或重新打开 App 即可加载。小程序是源码更新，仍待微信发布。

回滚目录为 `/opt/spare-parts/rollback/ui-priority-fixes-20261205-7936eca0c996`。恢复前按 `web-after.sha256` 核对当前版本，再按 `RESTORE.txt` 原子恢复旧入口并核验公网页面及 API。服务器暂存已移入同名项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-04 退役数据表清理（已执行）

先同步 API 和数据库安装入口，仅重启 `spare-parts-api`。北京时间 09:32:51 移除 12 张退役表，09:33:38 删除已停用的 MySQL 验证副本。此次依用户指示未做数据备份。部署暂存与验收回执位于 `/opt/spare-parts/recycle-bin/retired-db-20261204`。 [表清单与核验](../docs/CLEANUP_HISTORY.md)

## 2026-12-04 无用代码清理（已上线）

北京时间 09:18:31 完成 API 核验，同步 `src/routes/parts.js`、`src/robot-deposit-grid.js`、`src/robot-deposit-state.js`、`src/robot-sim.js`，仅重启 `spare-parts-api`。09:18:49 激活按在用版本构建的网页索引，增补经核验的消防详情和 ABB Worker 资源及其关联版本化文件。

回滚目录为 `/opt/spare-parts/rollback/api-unused-cleanup-20261204-e8737d09f85b` 和 `/opt/spare-parts/rollback/unused-web-20261204-6157559f4f39`，各有校验清单和 `RESTORE.txt`。部署暂存已回收，沿用原 Android 安装渠道和微信发布版本。 [验收](QA_V1.9.10.md)

## 2026-12-04 智能问询布局与 ABB 机器人程序权限（已上线）

北京时间 09:09:18 同步示例红色边框和加高后的输入框，核对公网入口及 API 健康。回滚目录为 `/opt/spare-parts/rollback/inquiry-polish-20261204-a830737317eb`。部署暂存已回收。

北京时间 09:06:27 将智能问询示例调整为可横滑的单行标签，同步重新核验的库存、库位和图纸问法。增补 37 份版本化资源并校验公网入口与 API 健康。回滚索引及校验在 `/opt/spare-parts/rollback/inquiry-workday-20261204-fb2f195cf5b3`，恢复步骤见 `RESTORE.txt`。部署暂存已回收。

北京时间 09:02:43 同步按车间展示的现场问法示例。增补 37 份版本化资源并逐文件校验，API 和网页进程继续运行。回滚目录为 `/opt/spare-parts/rollback/inquiry-examples-20261204-f96e164b6e34`，包含上一版网页索引、校验文件和 `RESTORE.txt`。部署暂存已回收。

北京时间 08:57:58 切换共用网页索引，增补 37 份版本化网页资源并核对原有资源校验。同步 `src/robot-usage.js` 和 `src/routes/robot-program.js`，只重启 `spare-parts-api`，两个网页进程保持运行。此次沿用当前数据库结构和 Android 安装渠道。

回滚目录为 `/opt/spare-parts/rollback/inquiry-robot-20261204-80db485374ce`，内有旧网页索引、两份原 API 文件、校验和 `RESTORE.txt`。部署暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-02 网页界面与 App 共用页面更新（已上线）

北京时间 13:25:12 完成发布。以 11:05:56 的 `inquiry-20261202-workshops-r3` 为基线，替换 1,073 份完整网页成品，更新 `src/inquiry-intent.js` 和 `src/routes/inquiry.js`。仅重启 `spare-parts-api`。线上知识搜索和数据检查的 MySQL 兼容处理、私有配置、账号额度字段和 Android 更新清单核验保持原值。此次未执行数据库迁移。

回滚目录为 `/opt/spare-parts/rollback/inquiry-20261202-ui-r1`，包括上一版网页 `web-dist-before`、两份原 API 源、`plan.json` 和 `RESTORE.json`。先核对在用文件，再将本版移至私有回收目录并恢复备份，重启项目 API 后复测连接、入口和权限。替换的旧网页文件随上一版保留，部署暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-12-02 智能工作中心与智能问询（已上线）

北京时间 11:05:56 完成车间范围与额度更新。核对了 1,086 份网页成品、9 份 API 源码及 3 个公网入口。仅重启 `spare-parts-api` 单实例。只执行本次幂等 `migration_inquiry_unlimited_20261202.sql`，新增账号额度授权列，普通存量账号默认限额。问询使用现有 `.knowledge-usage` 记录。

回滚目录为 `/opt/spare-parts/rollback/inquiry-20261202-workshops-r3`。先读 `RESTORE.json` 核对线上版本，按清单把受影响的现行文件移入私有回收目录，再恢复上一版网页和 API，重启 API 并复测。保留新授权列和额度记录。服务器暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

**首次上线记录**

北京时间 10:24:25 完成共用网页和 API 同步。保留线上页的既有内容，接入「智能工作中心 → 智能问询」及资料链接。核对 1,085 份网页成品、9 份 API 源码、3 个公网入口、匿名访问和授权库存查询。仅重启 `spare-parts-api`，两个网页工作进程保持运行。现有 App 重新打开即可加载页面。

上一版网页及 API 源码位于 `/opt/spare-parts/rollback/inquiry-20261202`，恢复方式见同目录 `RESTORE.json`。先核对现用文件与 `plan.json`，将待恢复的新版文件移入项目回收目录，再恢复网页和本次涉及的 API 文件，重启 `spare-parts-api` 并复测。服务器部署暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

北京时间 10:29:22 同步小程序模型横条的兼容处理。只更新 API 的 `src/ai-channels.js`，仅重启 `spare-parts-api`。回滚目录为 `/opt/spare-parts/rollback/mini-inquiry-model-label-20261202`，同目录含上一版文件和 `RESTORE.json`。部署暂存已移入项目私有回收目录。

## 2026-12-02 App 消防点检当月范围（已上线）

北京时间 09:59:59 完成共用网页成品同步。逐文件核验 1,084 份网页成品和公网入口，确认 API 服务与网页进程均正常。回滚目录为 `/opt/spare-parts/rollback/fire-app-current-month-20261202`，完整上一版网页在 `web-dist-before`。按 `RESTORE.json` 核对活动版本后，将现用网页移入项目回收目录并恢复原网页。部署暂存已移入项目回收目录。 [验收](QA_V1.9.10.md)

## 2026-11-28 App 备件详情关闭（已上线）

北京时间 14:26 同步网页成品。核对公网入口、网页文件哈希、API 健康和库存权限。App 重新加载业务页面即可使用，沿用当前 APK。回滚副本位于 `/opt/spare-parts/rollback/app-inventory-detail-close-20261128`，按 `RESTORE.json` 恢复上一版网页后复测入口和权限。部署暂存已移入项目回收目录。 [验收](QA_V1.9.10.md)

## 2026-11-28 App 盘点与备件详情（已上线）

北京时间 14:01 同步网页成品和 3 个 API 文件。仅重启本项目 API。完整回滚副本位于 `/opt/spare-parts/rollback/app-inventory-toolbar-20261128`，包含上一版网页、原 API 文件和 `RESTORE.json`。恢复前核对在用版本，按回滚记录恢复网页与 API，再核对健康和权限。部署暂存已移入项目回收目录。 [验收](QA_V1.9.10.md)

## 2026-11-28 App 盘点界面（上一批次）

北京时间 13:34 同步盘点相关网页成品。核对了公网入口、成品文件及盘点读取权限。上一版网页在 `/opt/spare-parts/rollback/app-inventory-density-20261128/web-dist-before`，同目录包含恢复记录。恢复时先确认当前部署版本，再将现用网页目录移入项目回收目录并恢复上一版。部署暂存已移入项目回收目录。 [验收](QA_V1.9.10.md)

## 2026-11-28 App 下拉刷新与冗余代码清理（已上线）

App 个人资料、平台用量和账号管理独立显示，通过下拉重新读取数据。库存、盘点、补货、流水、消防及其他业务数据页同步采用下拉刷新。最终合并版修复了首批发布中的知识库加载错误。正式网页及清理回滚分别位于 `/opt/spare-parts/rollback/app-pull-refresh-20261128`、`/opt/spare-parts/rollback/redundant-code-20261128`。两次仅替换网页，安卓安装渠道沿用 `1.9.10-android.31`。 [应用说明](USER_GUIDE_V1.9.10.md) · [清理记录](../docs/CLEANUP_HISTORY.md)

## 2026-11-28 消防异常整改导出、记录筛选和用量显示（已上线）

四个独立批次的回滚目录为 `/opt/spare-parts/rollback/deepseek-key-list-20261128`、`/opt/spare-parts/rollback/professional-filter-20261128`、`/opt/spare-parts/rollback/fire-issue-export-20261128` 和 `/opt/spare-parts/rollback/gpt-source-caption-20261128`。前三个同步对应网页与 API，最后一个仅同步网页。逐文件校验和调用权限核验通过，暂存已移入项目回收目录。 [验收](QA_V1.9.10.md)

## 2026-11-28 App 工作台、个人中心和网页工具栏（已上线）

北京时间 10:39，网页与安卓 `1.9.10-android.31` 上线。验证公网入口和发布资源，管理员的平台用量与账号列表读取成功，普通账号和未登录访问受到拦截。旧安卓安装包与上一版网页保留在正式下载和服务器回滚位置。回滚说明在 `/opt/spare-parts/rollback/app-account-access-20261128/RESTORE.json`。部署暂存已移入项目回收目录。 [使用说明](USER_GUIDE_V1.9.10.md) · [验收](QA_V1.9.10.md)

## 2026-11-28 平台用量与应用模型（已上线）

已同步个人中心网页和平台用量 API。系统管理员可查看供应商返回的余额和费用，应用名称合并为一项，保留不同模型和接入明细。腾讯混元卡片、专用读取模块和旧费用估算已从在用版本移除。仅重启 `spare-parts-api`，原网页及 API 回滚副本保存在 `/opt/spare-parts/rollback/platform-usage-20261128`，同目录有 `RESTORE.json`。被替代模块和部署暂存已移入本项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-11-28 消防器材台账、单表导出和三个月归档（已上线）

网页和 API 已上线。器材台账按现有筛选导出，系统管理员勾选后可批量移出在用台账。本月点检范围随所选器材更新，历史点检、照片和异常凭证保留。独立区域授权上线前为 0 条，相关入口和接口已移除，所属区域继续用于器材资料和筛选。

点检记录 Excel 只保留一个工作表，标题、文字和缩略图均居中。已执行一项幂等归档列和索引迁移，API 启动及每小时按北京时间滚动归档超过三个月的记录。回滚目录为 `/opt/spare-parts/rollback/fire-ledger-20261128`，同目录有 `RESTORE.json`。部署暂存已回收。

## 2026-11-28 消防点检与照片导出（已上线）

最新批次已按业务顺序调整网页标签。导出下载连续两分钟无进展时才提示超时，重复导出会在重新核对权限、记录和照片清单后复用成品。此次同步共用网页及 3 个消防 API 文件，仅重启本项目 API。直接上一版备份位于 `/opt/spare-parts/rollback/fire-export-delivery-20261128`，同目录的 `RESTORE.json` 记录恢复方式，部署暂存已移入项目回收目录。

同日更新导出交互和照片文件体积。手机「导出」移至月份标题右侧，电脑和手机均显示生成及下载状态。此后续批次同步共用网页及 3 个消防 API 文件，仅重启 `spare-parts-api`。直接上一版备份位于 `/opt/spare-parts/rollback/fire-export-progress-20261128`，同目录的 `RESTORE.json` 记录恢复方式，部署暂存已移入项目回收目录。

已同步电脑网页、手机网页和 App 共用页及 3 个消防 API 文件。仅重启 `spare-parts-api`，App 重新进入消防点检即可使用。完整上版网页及原 API 文件保存在 `/opt/spare-parts/rollback/fire-record-export-20261128`，恢复方式见同目录 `RESTORE.json`。部署暂存已移入项目私有回收目录。

原 PM2 启动路径缺失，从服务器现有 npm 缓存核对并恢复同版 PM2 7.0.3。旧启动路径指向 `/opt/spare-parts/.deploy-tools/pm2-7.0.3` 内的运行文件，该目录供当前 PM2 使用。网页进程和其他项目进程的 PID 经复核保持一致。 [操作说明](USER_GUIDE_V1.9.10.md) · [验收](QA_V1.9.10.md)

## 2026-11-27 备件台账按车间与编码更新（已上线）

已同步 3 份 API 文件，仅重启 `spare-parts-api`。导入按所选车间与原物料编码定位库存。网页和 App 共用页沿用现有导入入口。服务器回滚副本位于 `/opt/spare-parts/rollback/fixed-part-codes-20261127`，恢复步骤见 `RESTORE.json`。服务器部署暂存已回收。 [操作说明](USER_GUIDE_V1.9.10.md)

## 2026-11-27 制曲盘库与分车间备件适配（已上线）

已同步网页和 App 共用页及 8 份 API 文件，仅重启 `spare-parts-api`。盘点字段沿用现有盘点单明细存储，使用已保存的账面和实盘数据生成 Excel。完整网页与 API 回滚副本位于 `/opt/spare-parts/rollback/qu-spare-workshops-20261127`，同目录 `RESTORE.json` 记录恢复办法。部署暂存已移入项目私有回收目录。 [操作说明](USER_GUIDE_V1.9.10.md) · [验收](QA_V1.9.10.md)

## 2026-11-27 专业点检与维保记录管理员删除（已上线）

已同步网页与 App 共用页及 10 份 API 文件，仅重启 `spare-parts-api`。API 启动时幂等补齐两表的删除标记、操作人及维修来源归档字段。完整网页和 API 回滚副本位于 `/opt/spare-parts/rollback/work-record-deletion-20261127`，恢复步骤见 `RESTORE.json`。如果上线后已有记录被软删除，回滚网页时须保留 API 的删除过滤，避免已删除记录重新可见。

恢复单条记录时，在数据库事务中按业务表和记录 ID 核对删除标记。恢复点检记录时清除删除标记和操作人。恢复维修记录如需恢复原点检关联，先确认原点检当前没有其他关联维修，再根据归档的来源 ID 与关联时间补回关系。存在关联冲突时先核对业务归属。服务器部署暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md) · [操作说明](USER_GUIDE_V1.9.10.md)

## 2026-11-23 恢复 App 专业点检与维修记录导出（已上线）

北京时间 16:11 同步 App 在线页面。服务器回滚副本为 `/opt/spare-parts/rollback/app-record-exports-20261123/web-dist-before`，同目录的 `RESTORE.json` 记录恢复步骤。上线前的 38 个网页资源随回滚副本保留，部署暂存移至本项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-11-21 ABB 示教器右侧实体按键（已上线）

北京时间 20:41 同步 ABB 模型贴图加载逻辑和网页资源引用。1083 份网页成品、127 份 API 文件、2388 份私有与上传文件、Android 更新清单和服务进程均通过核对。网页回滚副本在 `/opt/spare-parts/rollback/abb-keys-20261121/web-dist-before`，恢复步骤见同目录 `RESTORE.json`。部署暂存已移入项目私有回收目录。 [验收](QA_V1.9.10.md)

## 2026-11-21 ABB 三维示教器 LCD 页面与窗口栏（已上线）

北京时间 20:30 同步 LCD 页面、窗口栏和资源引用。1082 份网页成品逐文件核验，38 份更新，37 份被替代的网页资源移出活动目录。API 文件、Android 更新清单、2388 份私有与上传文件和服务进程均已核对。完整网页回滚副本在 `/opt/spare-parts/rollback/abb-lcd-20261121/web-dist-before`，恢复步骤见同目录 `RESTORE.json`。本次部署暂存已移至 `/opt/spare-parts/recycle-bin/abb-lcd-20261121-staging-final`。 [验收](QA_V1.9.10.md)

## 2026-11-21 ABB 示教器正面视图（已上线）

北京时间 20:16 同步示教器前端及资源引用。1082 份网页成品完成核验，38 份更新，37 份旧成品退出活动目录。API 与运行进程已核对。完整网页回滚副本位于 `/opt/spare-parts/rollback/abb-front-20261121/web-dist-before`，同目录记录恢复步骤。部署暂存已移入 `/opt/spare-parts/recycle-bin/abb-front-20261121-staging-final`。 [验收](QA_V1.9.10.md)

## 2026-11-21 ABB 三维示教器与 RAPID 工作区（已上线）

北京时间 20:05 同步至 `/opt/spare-parts/web/dist`。基于已更新的线上版本组装，替换示教器、机器人联动、程序预演和 RAPID 阅读的四个网页分块，新增两个共享读取分块。1082 份网页成品逐文件核验，39 份更新，36 份旧成品退出活动目录。127 份 API 文件、2386 份私有与上传文件、Android 更新清单和运行进程通过前后核对。无需重启服务。

完整回滚副本位于 `/opt/spare-parts/rollback/abb-console-20261121/web-dist-before`，同目录有清单与 `RESTORE.json`。恢复前核对无后续版本，将当前 `web/dist` 移入项目私有回收目录，再恢复上一版网页并核查公网、健康与访问权限。本次服务器暂存已移至 `/opt/spare-parts/recycle-bin/abb-console-20261121-staging-final` 并记录恢复路径。 [验收](QA_V1.9.10.md)

## 2026-11-20 专业点检参考维修记录重做（已上线）

最终批次 `professional-inspection-20261120-qu-r2`：仅同步精确组装的网页成品及3个点检API文件，仅重启 `spare-parts-api`。整套网页1072文件校验通过；API首次安装已幂等新增两张专用表，本批次不执行额外迁移。配置、上传、其他业务与Android更新清单保持。9507项线上核验及63项MySQL/账号集成通过，业务数据未变。最终回滚目录 `/opt/spare-parts/rollback/professional-inspection-20261120-qu-r2`；保留前序回滚证据。未生成新包、未发布APK或小程序。[步骤、失败回滚与恢复](<../docs/PROFESSIONAL_INSPECTION_20261120.md>)。

## 2026-11-18 App 账务卡盘点与盘点管理（已上线）

同步网页成品和 6 个 API 文件，仅重启 API。沿用消防点检视觉配置，无数据库迁移。详见[部署与恢复记录](../docs/INVENTORY_COUNT_FIELD_20261118.md)。

## 2026-11-18 设备型号与备件移除（已上线）

「基础维护 → 设备型号与备件」及其批量导入、关联维护和接口已移除。工程知识中的设备型号可直接填写，原型号文字保留。网页/API已上线，刷新网页或重新进入App生效。小程序已更新源码，尚未发布。 [清理与恢复](../docs/EQUIPMENT_RETIREMENT_20261118.md)。

## 2026-11-18 工段长履职考评移除（已上线）

工段长履职考评已从网页、App共用页和API移除，小程序源码同步清理；相关模板、填报、照片管理、AI周总结和导出不再提供。专用代码、失效测试及无引用日期工具已可恢复回收，历史数据和照片保留。网页/API已上线，刷新网页或重新进入App生效；小程序未上传微信。 [清理、验证与恢复](../docs/DUTY_RETIREMENT_20261118.md)。

## 2026-11-18 资料详情与 PDF 全屏阅读（已上线）

线上网页成品已更新。API、Android 更新清单和运行进程均经哈希及状态核对。回滚副本及服务器临时文件的回收位置见[部署记录](../docs/KNOWLEDGE_READER_20261118.md)。

## 2026-11-18 维修上报、选人和导出（已上线）

App 顶部直接切换「维修上报」和「我的记录」。共同维修人改为仅点选，支持多选。修复 App 导出 Excel 时读取临时地址失败。安卓用户从「我的 → 检查更新」安装 1.9.10-android.26。 [验证与恢复](../docs/MAINTENANCE_APP_HEADER_EXPORT_20261118.md)。

## 2026-11-18 库存默认车间、直接盘点与资料阅读（已上线）

11:22 同步网页与 8 个 API 文件，11:33 补充手机标题间距。仅执行本次增量 SQL，将新盘点单默认状态改为“已完成”。主部署仅重启 API，标题补充无需重启。服务器回滚副本已保留。[部署记录与恢复方式](../docs/INVENTORY_KNOWLEDGE_COUNT_20261118.md)

## 2026-11-18 制曲备件独立接入（已上线）

现有备件管理按车间接入263种制曲备件、实盘1759个，单位统一个，不显示来源或仓库编号；制曲使用文字存放位置和独立物料/图片/模型绑定，保留原粮572条有效库存及全部原模型、货架布局。API562/562、网页820/820、生产构建、22项成品检查、8179项部署核验和14项真实MySQL/权限/模型核验通过。刷新网页或重进App库存页生效，无新APK、正式包、Git或微信发布。[验证与恢复](../docs/QU_SPARES_20261118.md)。

## 2026-11-18 制曲维修记录（已上线）

工作板块新增独立维修记录，App填写上报，网页版查询、详情和按周Excel导出。分AGV/电气，车号仅输入数字并自动显示车型，楼层与车号独立；仅电气选择工作站并带出楼栋。含故障原因、选填照片和姓名多选的共同维修人（含程子硕、厂家人员），维修人员可查/导出全部；其他车间入口可见但点击提示权限不足。已完成构建、接口、MySQL临时表、浏览器及服务器验证，刷新网页或重进App生效，无新APK/正式包。 [使用、验证与恢复](../docs/QU_MAINTENANCE_RECORDS_20261118.md)。

## 2026-11-18 消防已检识别核对内容（已上线）

已点检记录不再因识别与保存相差几秒出现只有时间的“识别记录”。有未识别清楚、后来人工确认的项目时，显示“识别核对（N项）”，展开列出项目、原识别状态、人工确认结果及已保存原因；正常项不混入。保留人员、登记时间、检查结果、照片和实际编号/位置/月差异，历史数据保持。68项相关回归、生产构建及37项手机/桌面成品检查通过，服务器14277项核验通过。重新进入App生效，无新APK/正式包。[验证与恢复](../docs/FIRE_RECOGNITION_DETAILS_20261118.md)。

## 2026-11-18 潜伏车结构说明补充（已上线）

根据设备说明并与原有总装、电路及实拍交叉核对，完善11处系统/部件说明：丝杆传动、剪叉导向、90毫米额定举升、差速驱动、抱闸、减震、载货检测及导航/避障分工，补充储能作用。85项AGV回归、生产构建及100项桌面/手机成品检查通过；服务器14229项核验通过。模型几何、接线拓扑及车型配置保持。刷新网页或重进App共用页面生效，无新APK/正式包。[依据与验证](../docs/AGV_CONFIRMED_DESCRIPTION_20261118.md)。

## 2026-11-17 App消防卡顿与弱网恢复（已上线）

消防详情先显示记录、照片后台加载；加载中可关闭并中止请求，切换/关闭后释放照片，避免连续查看累积内存。识别增加“停止等待”，保留照片和重试标识；服务器确认保存后立即解除锁定，进度后台刷新。网页814/814、54项消防相关回归、生产构建、手机弱网/连续操作及桌面成品检查通过；服务器13951项核验通过。退出并重新打开App加载共用页面，无需新APK。未进行用户手机真机或原生相机验收。[验证与恢复](../docs/FIRE_RESPONSIVENESS_20261117.md)。

## 2026-11-17 手机备件详情排版修正（已上线）

手机备件详情改为单列、左标签右内容，去掉厚重表格灰底并收紧标题与留白；货区、易损件和金额完整显示，长规格/用途正常换行。网页809/809、生产构建、320/390/430手机尺寸及桌面成品检查通过；14882项上线核验通过。已上线，重新进入App库存页生效，无需新APK/正式包。[验证与恢复](../docs/INVENTORY_DETAIL_MOBILE_20261117.md)。

## 2026-11-17 工程知识与备件资料分开展示（已上线）

工程知识33条与备件资料97条分开展示，列表、分类、搜索和统计各自独立；切换、重置与车间筛选保持正确的资料库状态，网页/App同步生效。API542/542、网页809/809、生产构建和服务器24项回归通过，实际MySQL分页/统计及130条记录保持核验通过。刷新网页或重进App生效，无新APK/正式包。[验证与恢复](../docs/KNOWLEDGE_LIBRARY_SPLIT_20261117.md)。

## 2026-11-17 区域与编号自然排序（已上线）

消防区域按一至七车间连续排列，同类工段、货区、货架层号、设备编号及知识标签/厂家筛选统一自然排序；中文和阿拉伯数字按数值比较，保留真实名称、ID、权限、手工排序及业务优先级。API537/537、服务器71项相关回归及实际11区域前后数据核验通过；API已上线，刷新网页或重进App生效，无新APK/正式包。[验证与恢复](../docs/BUSINESS_ORDER_20261117.md)。

## 2026-11-17 App保持登录（已上线）

App登录不再按8小时自动到期；尚有效的旧登录在App下次访问时自动转为保持登录，退出、改密、重置或停用仍会失效。网页/小程序原有效期保持。API530/530、服务器22项相关回归和18项MySQL临时表检查通过；API已上线，现有APK直接生效。已过期或已退出的登录需正常登录一次。无新APK/正式包。[验证与恢复](../docs/APP_PERSISTENT_SESSION_20261117.md)。

## 2026-11-15 知识资料内部署名清理（已上线）

清理知识库97条导入署名、26条资料说明、1条修订快照、21份研究摘录和12处模型备注中的内部协作信息；保留真实上传人、厂家来源、技术数据及待核实边界。API520/520、网页804/804、构建及服务器18项相关回归通过；网页/API与资料已上线，刷新网页或重进App生效。无新APK/正式包。[验证与恢复](../docs/KNOWLEDGE_ATTRIBUTION_CLEANUP_20261115.md)。

## 2026-11-15 DSH 排查修复同步（当前）

2026-11-15T14:39:41.057Z完成：3份API源码、32份网页文件，31份旧JS随上一版回滚退出活动目录。仅重启API id1，网页进程保持；117份API基线中114份未改变，2264份上传/私有文件校验保持。无新增迁移/手动历史SQL、APK或微信发布。完整上版网页/API源码位于`/opt/spare-parts/rollback/dsh-audit-fixes-20261115`，按RESTORE.json核对无后续发布、先回收当前目录再恢复并仅重启API。暂存已移至项目私有回收目录；小程序仅源码。[操作与验证](../docs/PROJECT_AUDIT_FIXES_20261115.md)。

## 2026-11-15 消防凭证去重（已上线）

只替换两份凭证组件及对应限定CSS，保留其他生产逻辑和照片手势；1066份活动网页，最终同步32份、31份旧JS退出活动目录。API/私有配置/上传/Android/PM2及PID保持，无重启。本任务前完整网页回滚在`/opt/spare-parts/rollback/fire-evidence-compact-20261115/web-dist-before`；最终文案校正前一版在`/opt/spare-parts/rollback/fire-evidence-compact-final-20261115/web-dist-before`。优先按任务说明选择目标，核对无后续发布后，先将当前web/dist移到项目私有回收目录，再恢复所选完整上一版，验证公网、健康和权限。两次暂存均移入项目私有回收区，RECYCLE.json可恢复；无SQL、新APK/正式包、Git提交或推送。[明细](../docs/FIRE_EVIDENCE_COMPACT_20261115.md)。

## 2026-11-15 后壳梯形槽与中部开关（已上线）

仅替换buildAgvModel编译函数及资源引用，32份更新、31份旧JS退出活动，1066份活动网页；API/上传/私有配置/Android/PM2与PID保持，无重启。完整上一版在`/opt/spare-parts/rollback/agv-rear-trapezoid-20261115/web-dist-before`，同目录manifest.json与RESTORE.json可恢复。先核对无后续发布，将当前web/dist移至本项目私有回收目录，再恢复完整上一版并验证公网、健康和权限。暂存移入`/opt/spare-parts/recycle-bin/agv-rear-trapezoid-20261115-staging-final`，RECYCLE.json可恢复暂存。无SQL、新APK/正式包、Git提交/推送或微信发布。[验收](../docs/AGV_REAR_TRAPEZOID_DEPLOY_20261115.md)。

## 2026-11-14 ABB面板提示移除（已上线）

仅替换AbbProgramControl及对应CSS提示规则和作用域，32份更新、31份旧资源退出活动；1066份活动网页，API/上传/私有配置/Android/PM2与PID保持，无服务重启。回滚为`/opt/spare-parts/rollback/abb-program-note-20261114/web-dist-before`，同目录manifest.json与RESTORE.json可恢复。先核对无后续发布，把当前web/dist移至项目私有回收目录，再恢复完整上一版并验证公网、健康与权限。暂存移入`/opt/spare-parts/recycle-bin/abb-program-note-20261114-staging-final`，RECYCLE.json可恢复。无数据库变更、新APK/正式包、Git提交或推送。[验收](../docs/ABB_PROGRAM_CONTROL_20261114.md)。

## 2026-11-14 消防照片缩放（已上线）

仅替换已部署FireInspection中的App照片手势挂载和独立手势模块，其他业务代码逆变换逐字一致、生产CSS及依赖保持。33份更新、31份旧JS退出活动，1066份活动文件；API/上传/私有配置/Android/PM2与PID保持，无重启。完整上一版为`/opt/spare-parts/rollback/fire-photo-touch-20261114/web-dist-before`，同目录manifest.json及RESTORE.json可恢复；先核对无后续发布，将当前web/dist移至项目私有回收目录，再恢复完整目录并验证公网、健康与权限。暂存已移入`/opt/spare-parts/recycle-bin/fire-photo-touch-20261114-staging-final`，RECYCLE.json可恢复暂存。无数据库变更、新APK、正式包、Git提交/推送。[验收](../docs/FIRE_PHOTO_TOUCH_20261114.md)。

## 2026-11-14 ABB清扫与甑盖模型（已上线）

仅同步网页模型逻辑与必要资源引用，32份更新、31份旧资源移出活动目录。API、上传、私有配置、数据库及Android清单保持，PM2/PID保持，无服务重启。完整回滚为`/opt/spare-parts/rollback/abb-rim-20261113/web-dist-before`，同目录manifest.json、RESTORE.json可恢复。先核对无后续发布，再将当前web/dist移至项目私有回收目录并恢复上一版。暂存移入`/opt/spare-parts/recycle-bin/abb-rim-20261113-staging-final`，RECYCLE.json保留原路径和恢复方式。无新正式包、APK、微信发布、Git提交或推送。[验收](../docs/ABB_RIM_CORRECTION_20261114.md)。

## 2026-11-13 后壳与储能模型（已上线）

1065份活动网页，32更新/31旧资源退出活动目录；仅更新AGV几何模块及资源引用，保留其他生产业务代码。117份API、2258份原上传/私有文件、Android更新清单、PM2及PID保持，无重启。完整上一版为`/opt/spare-parts/rollback/agv-rear-storage-20261113/web-dist-before`，同目录manifest.json和RESTORE.json提供恢复步骤：核对无后续发布，先把活动web/dist移至项目私有回收目录，再还原完整目录并验证公网入口、资源和API健康。任务暂存移入`/opt/spare-parts/recycle-bin/agv-rear-storage-20261113-staging-final`，RECYCLE.json可恢复暂存。无新正式包、APK、SQL或Git操作。[验收](../docs/AGV_REAR_STORAGE_20261113.md)。

## 2026-11-13 点选交互（已上线）

1065份活动网页，32份更新/31旧资源退出活动目录；仅替换AGV交互及限定样式，其他模块归一资源引用后逻辑逐字保持。117份API、2258份原上传/私有文件、Android更新清单及PM2/PID保持，无重启。完整上一版位于`/opt/spare-parts/rollback/agv-part-select-20261113/web-dist-before`，同目录有manifest.json和RESTORE.json。恢复前核对无后续发布，再把活动web/dist移入项目私有回收目录、还原完整目录并核验公网及API健康。部署暂存已移入项目私有回收目录，保留恢复清单。

## 2026-11-13 深包车头罩（已上线）

1065份活动网页，32份更新/31旧资源退出活动目录。API117文件、2248份原上传/私有文件、Android更新清单及PM2/PID保持，无重启。完整回滚`/opt/spare-parts/rollback/agv-deep-hood-20261112/web-dist-before`，按同目录RESTORE.json操作：先将活动web/dist移至项目私有回收目录，再恢复完整目录，核对公网页面/资源及API健康；不得覆盖后续他人的发布。Three.js实现字节相同，仅对新模块导入的四个压缩编号做语义映射；生产库与全CSS保持。

## 2026-11-12 新老车头同步（已上线）

1065份活动网页，32更新/31旧资源退出活动目录；保留全CSS和非AGV模块逻辑，仅更新AGV几何及引用文件名。备份`/opt/spare-parts/rollback/agv-both-front-20261112/web-dist-before`，按同目录RESTORE.json恢复前先将活动目录移到本项目私有回收目录。API/数据库/私有配置/上传/Android/PM2及PID保持，无重启。不要覆盖后续发布。

## 2026-11-12 车头壳返修（已同步）

仅更新AGV编译几何及关联资源文件名；1065份网页，32份资源更新、31旧资源退出活动目录，全部原网页保存在`/opt/spare-parts/rollback/agv-front-shell-20261112/web-dist-before`。同目录manifest.json和RESTORE.json可恢复，先将当前web/dist移到本项目私有回收目录再还原。API/业务数据/私有配置/上传/Android和PM2保持，无重启。不要用本副本覆盖后续其他发布。

## 2026-11-12 潜伏车模型（已同步）

仅更新网页/既有App共用页面，32份文件（AGV模块、两组限定CSS及引用文件名），31份过期资源移出有效目录，原完整网页保留在`/opt/spare-parts/rollback/agv-photo-rebuild-20261112/web-dist-before`。没有API、数据库、私有配置、上传或APK变更，没有服务重启。服务器核验13465项通过。恢复：先将活动`web/dist`移到本项目私有回收目录，再将上述完整副本还原为`web/dist`，按回滚目录RESTORE.json核对公网入口/资源和API健康。不得覆盖其他模块的后续修改。

## 2026-11-07 App 列表与中控选择器精简

2026-11-07 17:23 已同步网页和 App 共用界面。App库存总览合并筛选标题；App与网页中控电脑选择改为下拉框；App消防移除扫码定位和独立编码查找，拍照入口居中，已点检按实际时间从新到旧排列；App盘点列表移除总数提示和日期标签，刷新移到日期筛选右侧。生产构建与 10780 项发布校验通过。已安装的 App 重新进入页面即可加载此次界面。

网页回滚副本位于 /opt/spare-parts/rollback/mobile-workspace-20261107/web-dist-before。回滚时先将活动网页目录移入项目私有回收目录，再还原完整上一版网页。

## 2026-11-07 行车标签保留修正（00:51已同步）

2026-11-07 行车标签交互修正：对齐机器人，选中后保留其他标签，仅显示当前部件引线；直接切换标签、取消后恢复全部引线。桌面20个和手机6个标签保留实查通过，43项行车测试及生产构建通过，00:51已同步，9895项发布断言通过。[验证与恢复](../docs/CRANE_LABEL_LINES_20261107.md)。以下为历史记录。

## 2026-11-07 行车部件标签、窖帽与资料精简（00:39已同步）

2026-11-07 智能行车：补齐具体部件标签，152个功能部件可独立绿色点选；四列12口窖池改为正方形，整片水封窖帽移开后隐藏；清除资料页码、来源说明及部件页码。749项网页、43项行车测试与生产构建通过，00:39已同步服务器，9718项发布断言及7张公网图片/最新资料与模型JS哈希核验通过。[验证与恢复](../docs/CRANE_COMPONENTS_PITCAP_20261107.md)。以下为历史记录。

## 2026-11-06 行车实拍修正与分步拆解（23:48已同步）

2026-11-06 智能行车实拍修正与拆解：按古井车间公开实拍统一红色主体和金属部件，集成53部件，修正限重器通道和翻转附件归属；拆开改ABB同款8秒/15阶段、复位倒序组装。746项网页与40项行车测试、桌面/手机及生产构建通过，23:48已同步服务器，9427项发布断言和7张公网图片校验通过。[依据与恢复](../docs/CRANE_APPEARANCE_DISASSEMBLY_20261106.md)。以下为历史记录。

## 2026-11-06 智能行车精细化与随车斗接料（22:39已同步）

2026-11-06 智能行车精细化：联合DSH核对总装/部件图和原工程，完善27部件、9机构/16轴、四列12口窖池；抓料卸入随车长方体转运斗，开盖后隐藏，满斗停机且逐池保留物料。双侧面板和按钮统一ABB风格。743项网页回归、37项行车复验及桌面/手机检查通过，22:39已同步服务器，9431项发布断言和7张公网图片校验通过。[验证与恢复](../docs/CRANE_REFINEMENT_DELIVERY_20261106.md)。以下为历史记录。

## 2026-11-06 消防App界面精简与已点检分类（16:05已同步）

消防App点检界面改为紧凑单列，标题、状态、关闭同排，照片可重拍/补拍，未识别项就地确认并在底部保存；移除四个详情选项、重复标题和说明。原“已完成”改名“已点检”，仅显示正常点检记录，异常统一进入“异常整改”，含历史关闭记录。具体器材拍照直接关联，通用拍照仍自动匹配编号、无法唯一匹配才人工选择。网页706/API474全量回归（含149项消防检查）、52项服务器消防测试和构建通过；已用合成数据检查App界面与实际发布成品，10类账号权限、995件本月器材结果投影及业务计数通过。1055网页、1API源码+1配套测试已同步，989份原上传/私有资料和Android24保持。重新进入App消防页面生效，无需新APK。未调用真实模型或操作生产点检；真机相机未实测。 [验证与恢复](../docs/FIRE_APP_LAYOUT_20261106.md)。以下为历史记录。

## 2026-11-06 消防先拍照、未识别项人工确认（15:40已同步）

消防统一先拍照识别本月表；个别空白/模糊/低置信度结果按用户提供的灭火器和室内消火栓标准逐项人工选√/×，全部确认后才保存，保留原识别、人工结果、人员与时间，异常进入整改。具体器材页直接绑定当前器材；通用拍照按高置信唯一编码自动匹配，未识别/多匹配才选择。移除独立手动登记、补录时间/原因、草稿提示及关联代码，旧直接提交接口返回410；历史数据保留。网页700/API472、服务器52项及构建通过；1055网页、5API源码+4配套测试、8758项上线断言与10类账号权限通过，989份原有上传/私有资料、业务计数及Android24保持。App重进云端页面生效。按照用户要求停止自动界面操作验证，完整App预览交由用户检查；不把合成数据或单测当现场照片/原生相机验收，无新APK/整站包、SQL或Git提交推送。 [验证与恢复](../docs/FIRE_PHOTO_FIRST_20261106.md)。以下为历史记录。

## 2026-11-06 消防确认本月结果、编号可人工查找选择（15:06已上线）

消防识别确认本月月份标记及对应各项√/×，年度不限制，其他月份或唯一已填写历史行不能代替本月。编号未识别或置信度低不再拦截，核对页始终提供按编号/区域/位置搜索的器材选择，选中后带入台账编号和位置，保存不重复调用模型。消防80项API/71项网页、服务器24项照片流程测试及生产构建通过；1055网页、1API源码+1配套测试、8737项部署校验及10类账号权限通过，989份既有上传/私有资料、业务计数及Android24保持。App重进共用页生效；无现场照片/真实模型重试、原生相机或真机验收。未发布其他进行中的ABB修改，无SQL、新APK/整站包或Git提交推送。 [验证与恢复](../docs/FIRE_MONTH_SELECTION_20261106.md)。以下为历史记录。

## 2026-11-06 消防识别改用系统月份，取消卡片日期拦截（14:31已上线）

消防点检继续按北京时间自然月自动更新；识别不再要求卡上年度、月份与当前日期一致或置信度达到门槛，不再要求拍清年度。核对页、网页及App凭证显示系统所属月份。保留器材编号核对、同卡/同一检查行、六项检查格、区域权限与保存后计完成规则。当前工作区网页697/API456及生产构建通过，另消防78API/68网页、服务器22照片流程测试通过；线上1055份网页、1份API源码和1份配套测试、8733项文件/服务核验及10类账号权限通过，989份原有上传/私有资料、业务表计数和Android24保持。其他正在修改的ABB源码未发布；复用线上其他模块并校验依赖换名后的业务代码一致，ABB Worker字节保持。App重进生效。未做现场照片重试、原生相机或真机验收；无新APK、整站包、SQL迁移或Git提交推送。 [验证与恢复](../docs/FIRE_CALENDAR_20261106.md)。以下为历史记录。

## 2026-11-06 ABB 原速播放与示教器角度栏修复已上线（13:26）

联合DSH确认锅内短运动被逐段HTTP往返和0.01秒等待链拖慢。网页改用独立Worker运行同一份纯数据解释器及运动学源码，保留原speeddata/VelSet和100%/1×，不再逐段联网；不支持Worker时保留鉴权API降级并压缩大请求。六轴角度栏下移至右侧底部，取消无交互的默认J1高亮；运行时空闲另一甑也能合盖，隐藏部件不绕过几何检查。692网页/452 API回归及生产构建通过，Worker120mm对照最终料面/1391段/6次接料完全一致，浏览器40mm在100%/1×完整收尾且0个逐段仿真HTTP；左右800mm解释器路径各8622段/37次接料完成。1055网页+4API、8714项部署检查和四类权限通过，989份上传/私有资料及Android24保持。线上浏览器页未能打开，线上以HTTP/资产哈希/权限核验，非真机验收。 [验证与恢复](../docs/ABB_SPEED_PENDANT_DELIVERY_20261106.md)。以下为历史记录。

## 2026-11-06 ABB 右键平移、电池仓入口和按甑合盖已上线（13:04）

移除选中电池仓后出现的资料快捷入口及失效跳页说明；模型改为右键单击后移动鼠标平移，再次右键、Esc、左键或离开画布退出。合盖按对应甑的机器人/工具及相机实际占用判断，另一甑程序未结束不再全局拦截，暂停时空闲甑也能完成合盖动画；关闭过程中重新进入占用区会恢复打开。686项网页回归和构建通过，1054份网页及7559项部署检查、四类账号权限核验通过，API/983份私有文件与上传/Android24保持。锅内速度问题仍在联合排查，尚未修复验收。 [验证与恢复](../docs/ABB_INTERACTIONS_20261106.md)。以下为历史记录。

## 2026-11-06 ABB 程序播放性能修复已上线（10:48）

修正渲染慢帧导致运动时间被截断的问题；部件标签缓存真实三角面定位、相同料面状态复用网格、部件内复用材质，并减少高频状态深层代理。正常100%/1×浏览器完成120mm全流程至 main 第339行 EXIT，重置回位和 GoHome 单例程通过；681项网页回归及生产构建通过。1054个网页文件、6264项部署检查与四类权限通过，983份上传/私有资料、API进程与Android24保持。本轮仅更新网页，没有新APK、SQL或Git推送。约63秒采样中标签定位7.82→0.33秒、料面更新6.41→2.66秒；这是CPU函数采样，不是帧率或现场节拍承诺。 [验证与恢复](../docs/ABB_PLAYBACK_PERFORMANCE_20261106.md)。以下为历史记录。

## 2026-11-06 ABB 资料阅读、双镜头与本体按钮已同步（02:22）

技术资料顶部改用当前文档名，工具栏合并，支持连续/双页阅读、跳页和章节；抱闸按钮退回原 CAD 本体安装面，SMB 盖板分割选区、无重复叠面。相机合为一杆一盒双镜头，测高/测温握手独立反馈，曲面锅盖和液压机构联动；页脚状态稳定显示。网页677/API451全回归、最后8项几何回归及构建通过；左右800mm各37次接料并收尾，资料/示教器浏览器核验通过。最后1899项上线校验和四类权限通过，824份上传/私有资料与Android24保持。硬件尺寸/速度/传感反馈仍为离线近似，未接现场设备。 [交付与恢复](../docs/ABB_MODEL_CORRECTIONS_20261106.md)。以下为历史记录。

## 2026-11-05 红外相机、液压锅盖与定点补料已同步（19:48）

按现场照片加入下视红外相机，左右定位/采集握手/区域和角度联动原程序；液压油缸驱动锅盖开合，机器人退出、相机退避后合盖。补齐IR41定点等待时出料，竖直移动仍不计铺料。网页660/API448及构建通过；双甑800mm各37次接料、8622段运动并收尾，双甑120mm与浏览器120mm跨红外完整循环通过。首批1054网页+3API共1845项校验，最后2API补丁1826项校验及4类账号权限通过，767份上传/私有资料及Android24保持。相机无真实热像温度，锅盖尺寸/油缸行程及流量为离线近似，未接现场液压PLC/控制器。 [交付与恢复](../docs/ABB_INFRARED_HYDRAULIC_20261105.md) · [部署校验](ABB_INFRARED_VERIFY_20261105.json)。以下为历史记录。

## 2026-11-05 ABB 连续上甑、料面与操作区已同步（18:56）

全流程反复接料至预设高度并收尾，空斗低于1L返回，挡料板/皮带/打散/暂存斗协调；料面改连续深褐散料、边高中间低，斗口跟随局部料面，区分左右锅及锥度。正常程序速度使用源speeddata/VelSet与六轴上限，默认100%/1×；收起面板继续运行、参数居中、示教器主视角切换及消防位置列已修。网页658/API438回归与构建通过，左右800mm真实备份离线各37次接料、9028段运动并结束，浏览器40mm完整循环/短屏无滚动验收通过。首批1054网页+5API核验通过，终检后补齐局部料面测量对分层/盖顶变量的反馈；3API补丁1827项线上核验及4类账号权限通过；上传/私有配置/Android24保留。速度、散料及40mm边中高差仍为离线近似，非现场节拍或古井内部SOP；未验收真机/控制器，无新APK/整站包/SQL/Git推送。 [交付与边界](../docs/ABB_CONTINUOUS_DELIVERY_20261105.md) · [部署校验](ABB_CONTINUOUS_VERIFY_20261105.json)。以下为历史记录。

## 2026-11-05 消防弹窗、异常卡片与 Android24 已同步（11:33）

消防点检、记录、异常详情与卡片按手机重新排版，直接展示器材编号、问题、上报人和位置；工作中心介绍按账号入口生成，消防演示不再显示考评。现有无设备提示保留。网页640项回归、最终相关16项及构建通过，1054网页/550上传与私有文件哈希、公网页面与APK共1615项部署校验通过。Android24正式签名/lint通过，更新窗口关闭改右上角叉号；[下载App](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.24.apk)。消防共用页重进生效，叉号需安装新App；原生模拟器未启动到可用界面，真机/覆盖安装仍未验收。无新整站包、SQL迁移或Git推送。[验证与恢复](../docs/FIRE_APP_DIALOG_20261105.md) · [当前部署](../output/CURRENT_DEPLOYMENT_V1.9.10.json)。以下为历史记录。

## 2026-11-05 消防、App盘点与布料斗修复已上线（09:28）

消防编码筛选与筒体贴标多角度补拍、App按账号权限盘点/居中分步弹窗、账实核对/同行审批，以及布料斗皮带按程序信号启停和正反转已同步。网页636/API419及构建通过，1054网页+4API哈希、10类账号权限/实际编码搜索和公网入口检查通过；生产业务记录/私有文件保持，无SQL迁移、新APK或整站包。真实现场贴标、原生相机仍未验收。[范围、验证、昨日漏检与恢复](../docs/FIRE_APP_CHECK_ABB_20261105.md)。以下为历史。

## 2026-11-05 联合复核补充

当前服务器于01:33完成1054网页+3小程序源码更新，4421项线上核验通过；网页628、小程序21、Android纯逻辑12场景、生产构建通过。App沿用android.23，通过共用云端页面生效；小程序未上传体验版。原生/真机与真实双指仍未验收。历史发布归档和回滚目录按本次指示回收，恢复请查回收映射，不再依赖原路径。当前没有新整站归档包。详见 [联合复核与清理](../docs/FINAL_USAGE_DELIVERY_20261105.md)。以下为历史记录。

## 2026-11-04 23:54 ABB 工位程序与资料阅读已同步

主画面支持真实调用链全流程与分例程预演、设备/料量联动、演示倍速；示教器同步同一会话，状态移到底部。弧形挡料板、独立链板开关、SMB仓标记、底部360°/全屏及PDF自适应/滚轮/双指缩放已更新。网页623、机器人API55及构建通过，1054网页+4API、4176项线上核验通过；现有App重进共用页面生效，无新APK。最终PDF界面/原生App与DSH整站复核、电脑和服务器全面清理尚未完成，未关机。[交付与边界](../docs/ABB_WORKCELL_DELIVERY_20261104.md) · [待办交接](../docs/WEB_APP_FINAL_AUDIT_20261104.md)。

## 2026-11-04 酿酒工位网页更新

按服务器《酿酒机器人.zip》的有效接料点、工具TCP和左右锅标定重排工位，去除喂料机支腿；两种布料头完整出口覆盖检查通过，锅体按内底/内高/半径与倾斜显示。打开接料设备自动到程序接料位。网页612、机构专项18项和生产构建通过；服务器已于20:57完成1053份网页更新，4159项线上断言通过；10类账号、接料例程、24项鉴权模型与App资产Cookie通过，API进程/私有配置/原备份/上传/现有APK保持。App重进共用页面生效，无新APK。 [验证与恢复](../docs/ABB_PROGRAM_LAYOUT_DELIVERY_20261104.md)。

## 2026-11-04 ABB 加载与新喂料机（19:54已同步）

已同步1053份完整网页与 `server/src/app.js`、新增 `server/src/model-transfer.js`、`web/server.js`；无需新生产依赖。实际传输压缩、会话鉴权、旧两模型地址404及保护哈希核验通过。App共用页面重进生效，无新APK/整站包。现场回滚 `/opt/spare-parts/rollback/abb-loading-20261104-r1`，旧18:46备份另保留。[详细恢复](../docs/ABB_LOADING_FEEDER_DELIVERY_20261104.md)。

## 2026-11-04 ABB 整改同步完成（18:46）

1047份网页成品整目录与3份机器人API已同步，补修线上实际备份XOR/多值CASE。网页594、机器人API50及构建通过；公网权限/模型哈希和最终文件核验通过。现有App加载同一云端页面，重进生效，无新APK/整站包。当前回滚 `/opt/spare-parts/rollback/abb-20261104-r2`；本次最初暂存包不含追加API，不能当最终发布包使用。[详细部署、边界和恢复](../docs/ABB_DEPLOYMENT_20261104.md)。

## 2026-11-04 中控密码管理已上线

工作管理中心新增九台电脑的中控密码管理，入口全员可见，仅系统与制曲人员可查看，系统/制曲管理员维护。按现场照片和后续指示调整四排桌台、空调与大屏位置；去掉小桌与冗余文字。已纠正独立跳页，改为工作中心内切换，入口图标/名称/箭头与其他功能对齐，手机编号自动避让。40项回归、45项导航/权限检查及生产构建通过，服务器页面/API与资源核验通过；现有App重进加载云端入口，无新APK/整站包。原713份业务成品及本地暂不发布的ABB工作保持。[交付、边界与恢复](../docs/CONTROL_PASSWORDS_20261104.md)。

## 2026-11-03 21:25 第三轮联合整改已上线（V1.9.10）

车型标题与模型工具移出画布，模型区按实际剩余视口自适应高度并铺满宽度；系统与部件合为一棵分组树，搜索、整组拆装/进度、单件显隐与剖切在同一面板操作。背景改为蓝灰渐变、细网格和柔和接触阴影，移除单色大圆盘。DSH按原图恢复雷达端真实空槽、缩回扫描头上盖并修正超级电容线束侵入；Codex负责界面、独立复核和上线。

网页555/555测试与生产构建通过，本机隔离浏览器的四车型/桌面与App网页布局、整组拆装/搜索/显隐/剖切/93%拆解实测；新车437网格几何/材质/变换与基线相同，410份GLB保持。线上714份成品及页面/入口资源、API健康与未登录鉴权等2703次断言通过（含文件哈希，不是2703次业务请求）。276份API/私有配置/上传/App更新资源保护哈希及其他服务保持。只更新网页，现有App重进页面生效；没有新APK/整站包、Git提交推送或真机/原生模拟器验收。 [联合记录、验收及回滚](../docs/AGV_THIRD_JOINT_20261103.md)。服务器回滚：`/opt/spare-parts/rollback/agv-third-20261103/web-before`。

以下为历史记录；最新上线状态以本节为准。

## 2026-11-03 19:48 第二轮联合整改已上线（V1.9.10 / Android23）

网页和App全部移除AGV报障、维修工单、消息、QQ联动及原生提醒；保留车辆/电路展示和历史业务数据。老车后部凹槽与内部件收容已修，车型标号忽略；模型占整幅画布，左右常驻栏改按需抽屉，手机底栏使用“更多”菜单。备件保留已有材质并降低过曝，410份GLB和物料绑定不变；修复全站两侧8px白条。原粮bjk知识问答、履职总结、消防图片识别三项真实合成调用均成功。

网页554/API385测试、生产构建通过；线上三角色1125项核验通过，714份网页、17份API/测试哈希一致，退役路径17项均不存在（现场实际回收8文件），162份上传、私有配置、历史AGV表计数及其他项目服务保持。Android23正式签名/lint通过，公网清单与APK字节一致；[下载App](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.23.apk)。本机原生模拟器仍在ucrtbase.dll启动崩溃，浏览器App界面已核验，原生模拟器/真机、相机扫码与升级安装尚未验收。

Windows本轮回收16项/839文件/4,377,848,724字节（含10个被替代QA目录及临时模拟器下载/AVD），另21个空测试临时目录、3份退役通知/推送专用指南及重复暂存归档已回收，必要恢复映射已合并；退役源码和旧构建另有回收清单。服务器部署暂存移入项目私有回收目录，当前回滚和旧APK保留，不永久删除或清空回收站。当前正式整站归档是历史基线，本次没有新整站包、Git提交/推送、微信上传或应用商店发布。详见[逐项交付、审查及恢复](../docs/AGV_RETIREMENT_DELIVERY_20261103.md)与[DSH联合记录](../docs/AGV_SECOND_JOINT_20261103.md)。



---

以下为历史批次，功能现状以本文顶部为准。

## 2026-11-03 18:17 追加问题接续

老车近照纠偏与界面精简、整页PDF/worker兼容、网页报障移除、三项AI切原粮bjk、个人中心/数据管理/外层白边已上线。网页576/API421及构建、线上三类账号947断言和四图纸105页解析通过。AI上游503，真实生成尚未验收；手机视觉未验收，不恢复网页/真机UI自动操作，无新APK或整站包。[完整范围、验证与恢复](../docs/FOLLOWUP_DELIVERY_20261103.md)。

---

## 2026-11-03 16:07 老车实物纠偏已部署

只同步716份完整网页并reload spare-parts-web，API/私有配置108份哈希与其他服务PID保持；线上HTTP/成品等852断言通过。回滚`/opt/spare-parts/rollback/agv-photo-20261103/web-before`，先将现用dist移到私有回收目录再恢复，只reload本项目网页；不改数据库、库存、上传和私有配置。410份GLB未变，无新APK或整站包。[本轮依据、验证与恢复](../docs/AGV_OLD_PHOTO_CORRECTIONS_20261103.md)。

---

## 历史：2026-11-03 14:45 联合接续已部署

716份完整网页及4份API源码上线；旧src/routes/ai-call-logs.js从在用目录移入私有回收目录。仅本项目API重启、网页重载；私有配置新增三条USAGE_*只读来源路径，不含凭据。模型88目录名称/说明定向纠正，库存/绑定不改，无迁移、APK或整站包。回滚：/opt/spare-parts/rollback/joint-20261103-afternoon。恢复前核对后续配置/目录修订，不用旧包覆盖全站或执行历史SQL。[本批交付与恢复](../docs/JOINT_CONTINUATION_20261103.md)。

---

## 2026-11-03 02:09：全330备件模型最终同步

716份网页成品已同步，330目录模型及12个规格参考已部署；本轮最终激活只更新网页，API沿用01:14的资料库实现。新增33资料（同SHA旧64跳过），补正1项ACT100来源修订，线上330模型/97原件/371项读取与权限校验通过。没有新APK、整站包或Git推送。

当前回滚位于`/opt/spare-parts/rollback/spare-final-20261103`：`web-before`为前一轮116冻结模型网页，`before.json`与部署/激活/线上核验/资料导入/元数据修订回执、原ACT100快照和RESTORE说明保留。回滚网页前将现用目录移到本项目私有回收目录，再恢复web-before并只reload spare-parts-web；API、库存、绑定、上传和配置不覆盖。01:14资料库代码/兼容字段的历史恢复材料仍保留于knowledge-library-20261103；两列可空JSON不删除。[完整说明](../docs/SPARE_DOCUMENT_LIBRARY_20261103.md)。以下为历史部署记录。

## 2026-11-03 01:14：资料库与冻结模型批次已同步

6份对应API/导入源码、完整716份网页成品已更新，116个冻结目录模型与12规格参考；两张知识表各新增可空reference_metadata JSON列。64资料原件于核验后幂等入库，不改库存/绑定/私有配置。仅重启本项目API和重载网页，其他服务保留。回滚目录/opt/spare-parts/rollback/knowledge-library-20261103，恢复步骤见其中RESTORE.md；新增资料与两列向后兼容，回滚代码不覆盖业务数据库。无新APK/归档包。详见[本轮说明](../docs/SPARE_DOCUMENT_LIBRARY_20261103.md)。以下为历史步骤。

## 2026-11-02 23:09：手机排版兼容及联网备件首批已同步

703份完整网页成品原子替换，只重载spare-parts-web。与上一现场相比，模型资产仅3个GLB变化；API/小程序/原生/配置/上传不变，无迁移。回滚在/opt/spare-parts/rollback/mobile-layout-20261102/web-before；恢复时先将现用dist移到项目私有回收目录，再恢复web-before、只重载网页进程。不要改.env或执行历史SQL。4角色26项检查、23:18最终健康200通过；当前android.22保持，无需发布新APK。

本轮来源、哈希、清理清单及恢复见[记录](../docs/MOBILE_LAYOUT_REVIEW_20261102.md)。以下为历史步骤。

## 2026-11-02 22:20：App使用/PDF/模型批次已部署，android.22已发布

本批完整703份网页成品原子替换到`/opt/spare-parts/web/dist`，只重载`spare-parts-web`；API源码/进程、小程序、私有配置、上传与业务数据不变。24份明确模型资源变化已逐份比较前后哈希，其他模型保持。22:22:43线上4角色93项检查通过，22:23:53安卓22公网文件/清单/校验通过。

回滚目录`/opt/spare-parts/rollback/app-media-20261102`保留`web-before`、`before.json`、部署清单与`native-before`。恢复网页时将当前dist移入项目私有回收目录，再恢复web-before，仅重载本项目网页服务。安卓推荐版本需同时恢复native-before的latest.json和SHA256SUMS.txt；21 APK保留，已升级设备不能静默降级，必要时发布更高versionCode。不要执行历史SQL、复制.env或用旧整站包覆盖现场。详细回执与清理恢复见[本轮说明](../docs/APP_MEDIA_REVIEW_20261102.md)。以下为历史步骤。

## 2026-11-02：联合修复已部署（网页、android.21）

北京时间19:57:46已将702份完整网页成品原子替换至`/opt/spare-parts/web/dist`并只重载网页服务；API源码、进程及数据库不变。20:00:26已发布同签名android.21至[下载入口](https://czsdsg.cn/app-download)，核验公网APK、latest.json与SHA256SUMS.txt；20版保留。最终健康接口200、网页两实例online，API及其他项目PID保持。

回滚目录`/opt/spare-parts/rollback/web-app-joint-20261102`保留`web-before`和部署/验证记录。Android推荐回退须同时恢复`native-before/latest.json`及`native-before/SHA256SUMS.txt`，保留两版APK；已升级设备不能静默降级。暂存已移至项目私有回收目录，本地暂存进入Windows回收站，均未清空或永久删除。恢复细节见[本轮联合记录](../docs/WEB_APP_JOINT_REVIEW_20261102.md)。本轮不生成整站归档包、不做迁移、Git推送、微信或应用市场发布；以下为历史步骤，不能用旧包覆盖当前现场。

## 2026-11-02：AGV 联合完善、交互反馈与消防布局

- AGV 分潜伏车、平衡重、翻曲车，潜伏车再选老/新；顶部合为紧凑工具栏。标题“潜伏式AGV（老）/（新）”。模型几何由 Harness 负责增量复核，Codex 负责目录、交互和集成，双方文件范围见协作记录。
- 一键拆开/复位；功能按钮直接显示下一步“归位/拆开 N 件”，操作后聚焦并使相关部件高亮，其余淡显。说明放到模型下方整行，返回全车视角时保留当前装配状态。手机全车图减少密集引线，完整部件清单保留在模型下方。
- 电路按潜伏老/新 #20/#26、平衡重 #24、翻曲 #25 分别读取已鉴权原图；移除重复大流程图。无线取电、转换、负载供电与储能桌面一行展示；图纸入口集中，版本差异放“资料说明”。不提供模型下载，不把电路图当成空间布线或示意模型当成制造 CAD。
- 55/56/57 号为新潜伏车，其余已登记潜伏车为老车；未登记车号显示待确认。表单、工单列表/详情与 AI 参考按服务器规则自动关联，不增加人工选择车型。优先本车/同代历史，跨代案例仅参考现象，排除不匹配的车型专用电路和平衡重/翻曲资料。
- 消防台账详情/二维码/维护同一行，缩减行高；区域权限设置改居中弹窗、区域列表更紧凑。自然月、仅拍照和人工核对规则保持。
- 北京时间2026-11-02 18:49:43已同步702份网页及3份API源码；18:52生产4类账号55项检查通过。私有配置、业务数据、上传和其他项目保持，回滚位于 `/opt/spare-parts/rollback/agv-joint-20261102`。 无SQL迁移、Git提交/推送、新APK/IPA或微信发布；不恢复用户已停止的页面自动检查。仅通过 Computer Use 向 Harness 交接授权的任务。

[详细记录](../docs/AGV_FIRE_USAGE_20261102.md)，以下保留历史验证结果。

# V1.9.10 部署说明（2026-10-19）

## 2026-11-02：AGV车型、消防拍照、平台统计与工作台铺宽（本轮）

- 工作台顶栏、概览和业务卡片取消固定最大宽度，大屏两侧保留24–48px边距。
- AGV展示移除维修状态侧栏、轮询和专用API；工单进度仍在维修工单。老车/新车独立切换，知识20/26分别用于两套电路；新车补Kinco A5/A6驱动器，机械外壳沿用现有总装资料，不捏造新车机械图或照片归属。
- 点击车身全部拆开，点部件或功能组归位，再点重新拆开；部件自身高亮，无包围框，15/17组部件均有图中标注。
- 消防识别、手工点检和整改证据统一只拍照，移除相册回退。保留自然月规则、编号/位置核对与失败重试。
- 移除GPT业务选择、配置、测试及调用，DeepSeek保留。个人中心只读GPT目标密钥的跨应用平台用量，Admin凭据仅在本机，使用现有代理采集并同步脱敏快照，不调用模型、不创建计划任务；未出账费用显示待出账。
- API409/409、网页401/401、安卓Debug/Lint、小程序29脚本17页192事件682表达式通过，生产构建通过。用户要求停止Computer Use后未继续界面检查；未做真实手机拍照和苹果签名安装验收。

[本轮变更、验证与同步说明](../docs/AGV_FIRE_USAGE_20261102.md)。以下均为历史记录，本轮规则优先。


## 最新网页同步：2026-11-02 15:29:37 AGV 内部第二轮

前端395/395及生产构建通过；仅替换本项目网页成品，701文件、65,217,991字节逐份大小/SHA256一致。index SHA256 `f06d893454e61305f5fac348abb508a64a1eb2db168541d69ccfa91b79de3570`；车模分块SHA256 `47554b1de774a01b7af61cbef507313deb7b3e7f37e70a04294761b4dd56b8a6`。服务器内网和经服务器访问公网入口/资源200、健康200、匿名车队401；107份API源码/配置/运行器及同机进程PID保持，无服务重启。

最终替换前网页保留于服务器私有目录 `/opt/spare-parts/rollback/agv-internal-20261102-152937/web-before`，内部轮开始前外观版另保留于 `/opt/spare-parts/rollback/agv-internal-20261102-152648/web-before`；原始回滚仍保持。两次目录移动不是原子替换，回滚只恢复网页，勿覆盖API、数据库、上传或私有配置。上传包/清单/空暂存已移至对应项目私有回收目录，可恢复。未生成整站交付包、APK、SQL或小程序发布，未提交/推送Git。

[完整验证、截图及恢复边界](../docs/AGV_MODEL_20261102.md)。以下为历史记录。

2026/11/2 14:22:06三端排查修复已同步：手机个人中心补退出登录；苹果原生容器及手机主屏幕模式横屏保持App界面；小程序盘点增加所属车间选择、按车间查询/提交与越界校验，并容错包含“%”的筛选文字。API409/409、网页390/390、安卓Debug构建/Lint、小程序17页脚本/事件检查通过；生产5类账号46项接口与701份网页、92份小程序源码核验。小程序仅更新源码留档，尚未微信上传/发布；沿用正式android.20，无新APK/IPA、SQL迁移或Git提交。真实手机相机/扫码、Safari与微信真机仍未验收。

2026/11/2 13:34:35已上线：AGV电路图与知识库PDF改为直接读取已鉴权文件内容，修正线上安全策略拦截临时地址的问题；去掉车模“展开结构/复原”按钮、“结构视图”和“模型依据”，部件常驻模型旁，窄屏移至下方，保留点车身展开/收回。前端388/388、生产构建通过，701份网页文件核验；四份原图解析及管理员/普通账号在线读取成功，匿名拒绝。浏览器操作被用户Esc停止，本轮未完成浏览器显示和真机验收。API、业务数据、私有配置及其他项目保持，未发布新APK。

2026/11/2 13:21:26已上线：去掉“车辆维修状态”标题右侧的空白刷新按钮及专用样式，保留进入/切回页面刷新、每30秒自动更新及失败时“重试”。前端383/383和生产构建通过，701份网页成品与公网页面/资源核验；API、私有配置和其他项目进程不变。登录页版本号、检查更新和输入框居中仍仅为待办，尚未实施。

## 2026-11-02 App界面隔离、消防按月与核对（已上线）

网页/API于北京时间11:28同步并校验。App独立界面壳与专用组件位于src/app，业务页不再堆叠网页导航和后台工具；消防改为紧凑拍照、编号/位置核对、按月清单，移除消防模型选择；机器人手机阅读优先、管理与阅读工具收起。库存/补货/盘点/履职/知识和个人资料按App操作边界展示，桌面网页保留管理功能。

消防只识别编号与本月检查内容，位置按台账自动带入，保存前可改编号与本次位置；同码多件人工选定，保留修改凭证。每月1日新一轮，历史记录及未关闭异常保留。

API405/405、前端383/383及生产构建通过，6份API与701份网页文件核验，262份保护文件及同机其他项目保持。沿用android.20，业务页面更新无需重装。苹果当前可用Safari主屏幕版，原生安装版未签名/真机验收。真实现场照片及未截图的最终页面不冒充已验收。未发布新APK/IPA、整站归档包或Git提交推送。

[使用、逐页检查与恢复](../docs/APP_SURFACE_20261102.md) · [安卓/苹果入口](https://czsdsg.cn/app-download)。以下为历史交付记录，当前行为以本节为准。

北京时间2026/10/29 23:04:48上线修正：车模已去掉外部无线供电站及对应控件，仅保留车载部件；“复原”同时恢复整车、角度和缩放。网页378/378测试及生产构建通过，无API、数据库或APK改动。

## 2026-10-29 用户流程审查、AI选择与车辆电路（网页/API已上线，android.20）

网页/API于北京时间2026/10/29 19:16:52完成本轮最终同步。修正手机库存按钮竖排、报障推荐包含当前工单、模型标注遮挡和电路分类不易选择；增加站内PDF阅读、账号名称展示与配置未保存保护。潜伏式AGV共用一个结构模型，THM取电板、TPM、EKK、EKV四组车载组件分别展示，外部无线供电站仅在电路资料中说明，模型下载已移除。

知识问答、AGV参考、机器人分析、履职总结和消防图片识别均标注服务商及实际模型：DeepSeek · deepseek-flash；GPT · gpt-5.4-mini仅系统管理员可选，个人中心配置/用量/审计一并适配。xiangmu密钥仅服务器私有保存。DeepSeek实调用成功；服务器调用OpenAI仍超时，GPT尚不可用，界面保留失败提示，不冒充成功。

API398/398、网页377/377、生产构建、安卓正式构建/Lint通过；701份最终网页文件校验。原生工作台、我的与常用在Android15模拟器以合成身份实际检查；App业务页另做窄屏布局验证，不代替真实手机、QQ浏览器或苹果签名安装验收。本轮沿用android.20，无需为在线页面变化重装。小程序同步选择源码，未上传微信审核。

清理收尾：本地727文件 246700152字节进入Windows回收站；服务器1425文件 242762528字节进入项目私有回收目录。包括构建缓存、上传暂存、中间网页、android.17/.18及旧测试服务脚本。保留正式android.20、上一版android.19、有效上传、私有配置与必要回滚；校正线上APK校验文件仍指向android.18的问题。仅保留8534供模型预览，本轮模拟器已关闭，其他项目进程未结束。

[安卓/苹果下载入口](https://czsdsg.cn/app-download) · [android.20 APK](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.20.apk) · [用户流程、截图、验证与回滚](../docs/AI_AGV_UX_REVIEW_20261029.md)。本轮未生成整站归档包、提交/推送Git或发布应用市场；旧归档包不含当前更改。以下为历史记录。

## 2026-10-29 AGV双入口、知识AI参考与科技工作台（android.20，已发布）

同一工作台分为“AGV维修工单”和“AGV车辆展示”，共用账号和数据。车辆3D模型依据知识库使用说明书制作，支持点击车身逐步展开/收回及部件说明，车辆维修状态由未关闭工单判断；共享56/57号不重复计数。报障时推荐知识与历史经验，详情中主动AI分析，同车型不按楼层/车号硬过滤，本车历史优先。线长/工段长可填写原因撤销本人未接单的误报，保留审计及管理员恢复。账号楼层按岗位紧凑排列，手机表单和列表文字重新排版。

14条误归原粮的AGV故障知识已更正到制曲，正文附件保留。消防月统计与筛选同行靠右；工作台改科技风；安卓原生登录重做，登录页自动提示更新并提供手动检查。网页最终于北京时间14:13:36同步，API14:10:22同步，android.20于14:11:51发布。旧App未提示时，请先手动检查更新或通过下载页安装android.20。

API392/392、网页375/375、生产构建、安卓正式构建/Lint及170项模拟器检查通过。线上5份API、508份网页成品、真实权限/模型/知识归属核验；真实已有工单AI分析成功且已审计，原工单未修改。模型内部为结构示意；真实手机、苹果原生签名安装未验收。保留android.19及本轮前网页/API回滚，同机其他服务不变。

[安卓/苹果下载入口](https://czsdsg.cn/app-download) · [android.20 APK](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.20.apk) · [本轮使用、验证与回滚](../docs/AGV_WORKSPACE_20261029.md)。本轮无整站新归档包、Git提交推送或应用市场发布；以下为历史记录，旧整站包不能覆盖当前服务器。

## 2026-10-29 android.19 与苹果主屏幕版增补

当前网页及android.19已发布，修复弹窗标题、资料返回、盘点日期和按钮；二维码提供安卓/苹果入口。苹果当前可用的是主屏幕网页 App，原生 iOS 源码尚未构建签名。无数据库迁移，保留现有账号/业务/配置。505份网页及APK完整性已核验，QQ主动消息仍受群授权限制。详见 [本轮完整说明](../docs/MOBILE_REVIEW_20261029.md)。本轮无整站新归档包，以下历史整站包不能覆盖当前服务器。

## 2026-10-29 手机界面收尾与账号车间筛选（android.18，已发布）

网页/API已于北京时间10:42上线，android.18于10:43发布。精简消防点检与知识问答；常用功能取消8项上限，改为分类图标卡片；进入业务隐藏底栏。更新面板重排、增加下载/可安装提示和最新版下载二维码；修复扫码下载页受登录状态干扰。AGV按人员楼层选择固定车号，管理员可在手机删除/恢复工单；知识库统一称潜伏式AGV，原因和处理方法逐条展示。收紧网页消防、AGV筛选和台账；数据管理按功能分组，账号管理支持车间与账号/姓名组合筛选。手机3D图例收起、渐进加载、展示后聚焦货架，像素比上限提高到2。

按用户要求未执行本轮功能自测、模拟器或真机验收，仅完成生产构建、正式签名/包名/版本核验、文件哈希及线上服务/下载状态检查。网页构建与安卓正式构建/Lint通过，4份API及501份网页成品核验一致；业务记录、私有配置、上传和同机其他服务保留，不执行数据库迁移。早期局部测试不视为本批最终验收。QQ主动群通知的40034105平台授权限制及未开通的厂商离线推送不因本轮发布自动解决。

[下载android.18](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.18.apk) · [最新版下载页/二维码](https://czsdsg.cn/app-download) · [本轮说明](../docs/MOBILE_CLARITY_20261029.md)。

本轮未重打整站归档包、未提交或推送Git、未上传小程序或应用市场；历史整站包不含本轮修改，不能用于覆盖当前服务器。

以下为历史记录，当前状态以本节及本轮说明为准。


## 2026-10-29 App整改、AGV回收与AI模型配置（android.17）

网页/API及android.17已同步并验证。修复AGV网页离开时报错及App待导航吞返回，缩短加载超时并提供恢复；优化手机库存、流水/补货/盘点、消防入口与表单，修复知识/履职异步和重复提交。网页系统管理员、制曲管理员可将AGV工单移入回收记录并恢复，其他车间只读；消息/统计/导出同步，恢复不补发历史通知。系统管理员可在“API与Codex用量→配置接口”编辑公网HTTPS OpenAI兼容地址、模型与API Key，测试后保存热生效；密钥不回显，私有文件及历史不入包，换域名必须新Key。图片输入须单独声明，文字测试不代表图像识别通过。

API 379/379、网页 370/370、生产构建、安卓正式构建/Lint及374项模拟器检查通过。服务器16份API/SQL与500份网页文件核验，原有业务行及私有文件保持，同机其他服务不变。原生产AI配置本轮未替换。QQ私信已由用户确认，主动群提醒仍受平台40034105授权限制；用户真机/厂商输入法、实际图片识别和锁屏离线通知未代替实测。

[下载android.17](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.17.apk) · 历史本地文件已不在工作区 · [整改、使用与恢复说明](../docs/APP_REMEDIATION_20261029.md)。保留android.16回滚。本轮无整站新包、Git提交推送、微信或应用市场发布。以下为历史记录。


## 2026-10-28 QQ私信与群@回执

补齐官方机器人私信和已绑定维修群@消息的固定连接回执，无需Agent或大模型API Key。签名消息入持久队列后异步回复，真实消息ID及msg_seq去重，四分钟过期，不保存聊天正文；不将被动回复当成主动消息授权通过。仅增补QQ发件表reply_message_id字段，原工单与消息保留。API355/355、网页327/327及生产构建通过；实际私信/群回执待上线后联调。沿用android.16，无需新APK，不提交推送。

## 2026-10-28 五层楼、AGV输入与数据管理联动（android.16）

网页/API已于北京时间16:07:45上线，制曲固定一楼至五楼，移除新增、改名和停用楼层的页面、客户端方法与API；保留原四/五楼ID、账号分配及工单快照。AGV车号提示数字键盘，移除输入内部重复红框；手机报障表单独立滚动、提交栏可见，android.16输入时隐藏底栏。数据管理新增库存/盘点、履职、消防台账和照片/导入、AGV维修与消息、模型核对、账号等分类，显示真实计数与数据库分配空间、链接对应管理页。旧AI日志和机器人归档批量清理改为私有可恢复回收，本次没有执行实际数据清理。

消防识别HTTP200且结果未满足自动完成条件显示“识别待核实”，后续保存限长原因；旧记录没有保存的原因不倒填。历史404仍显示目标记录不存在，模型已响应不再写成密钥失败。QQ主动消息40034105仍待平台授权排查，不依赖Agent API Key，未宣称群消息或锁屏响铃已验收。

API353/353、网页327/327和生产构建通过；安卓正式构建/Lint、导航44与备案/布局89检查通过。合成浏览器390×460验证滚动、车号焦点与提交栏；厂商输入法真机仍待用户验证。服务器6份API/SQL、500份网页成品同步，167份保护文件及同机其他服务保留。android.16已于北京时间16:13:20发布，公开清单与APK字节/哈希验证通过，735份保护文件及所有服务进程保持，android.15留作回滚；无整站包、Git提交推送或微信上传。以下为历史记录。

## 2026-10-28 App消息与QQ通知（android.15）

网页/API已于北京时间15:01:54更新，App内消息约10秒刷新，新报障、接单和完成共用App与QQ通知事件；接单清除过期待接单提醒。QQ发送支持持久记录、去重、限速及有限重试，回调验签防伪。机器人凭据与公网回调验证通过；目标维修群已通过真实验签事件绑定；主动发送测试返回40034105，群状态接口确认allow_proactive_msg=false，待群内开启主动消息。未向生产创建测试工单。android.15已于北京时间15:32:36发布，公开APK大小、SHA256及清单逐字节核验通过；726份保护文件及所有服务进程保持，android.14保留回滚。

API352/352、网页327/327、生产构建通过；安卓正式构建及Lint通过（0错误、2项既有警告），模拟器通知8、备案/布局89、导航44、启动68通过。群内到达及锁屏声音尚未验收。原有业务与账号保留，不生成整站包、不提交推送、不上传小程序或应用市场。详情见[使用、配置、QA与回滚](../docs/AGV_RETIREMENT_DELIVERY_20261103.md)。以下为历史批次。

## 2026-10-28 AGV与App整理（android.14）

网页/API已上线。新增报障、账号楼层对应、车间/厂家维修统一接单与站内消息；报障人自动取登录账号，其他车间只读。App常用自选、图标和个人页优化，后台配置/导出/批量维护留在网页。四类岗位合并同义称呼，维修分车间与厂家。新增系统通知及声音设置；离线推送尚未开通或接入，不能作为锁屏收信验收。六张新表与维修类型字段增量补齐，不执行历史SQL或改真实业务。API339、网页327通过；安卓正式构建/Lint与模拟器通知、图标、常用、启动及大字体验证通过。详情见 [AGV使用、QA与回滚](../docs/AGV_RETIREMENT_DELIVERY_20261103.md)，根目录版本仍V1.9.10。本次不生成整站包、不上传小程序审核。


## 2026-10-28 App 入口、登录与后台更新（已发布 android.13）

消防点检回到“工作管理”，底栏为工作台／我的。启动读取已有会话；登录后等待授权主页再切换，避免重复网页登录和门户闪现；初始化超时可重试。我的“关于与隐私”改为“检查更新”，保留个人资料、退出、隐私说明及备案查询。登录后后台自动检查、下载并校验新版，可稍后安装；更新面板显示状态与安装包占用，支持下载中停止并清理，仅清本机更新文件。

正式构建与Lint通过（0错误、2项既有警告）；Android 15隔离模拟器启动68、凭据47、导航44、更新42、备案与布局78、消防72项通过，android.12至13同签名覆盖升级后的加密凭据4项保留校验通过。使用合成账号与资料，不代表厂商真机或真实业务验收。

最新安卓：[下载android.13](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.13.apk)，2,003,935字节，SHA256 `741e6a9b3eb643591af1063b87675a8b51f3ab4e30f43916444ebdab0ae19a12`。原包名、备案和正式签名保留。公开APK与清单逐字节/哈希核验通过，721份保护文件和全部PM2进程保持一致，android.12保留回滚。本轮仅更新独立APK/清单，网页/API/数据库/小程序未变，无整站包、Git提交推送或应用商店上传。

[本轮使用、验证与回滚说明](../docs/APP_FLOW_UPDATE_20261028.md)。以下为历史记录。

## 2026-10-28 11:27 原粮考勤及历史移除（已上线）

按用户指示移除原粮考勤的页面、API、解析逻辑、专用迁移、脚本、样式和资料保留设置，并联动网页导航、工作台、账号权限、数据管理、App功能目录及小程序入口。旧考勤请求登录后返回404，匿名请求仍受401认证保护；旧网页地址回到工作台，不保留历史入口。现有履职、履职照片、备件、机器人和消防功能保留，履职日期的上班/休息标记仍用于履职填报。

2026-10-28北京时间11:27:07网页/API上线，11:27:58发布android.12。考勤历史从在用数据库移除：1份报告、2份导入源、0条备注，三张专用表及对应考勤资料审计退出在用系统；共享审计保留。按项目可恢复清理规则，原数据和旧代码仅放服务器私有回收目录 /opt/spare-parts/recycle-bin/attendance-retire-20261028/，不在业务端展示。其余77张数据表及131份保护文件上线前后核验一致；APK发布仅更新预期的下载清单。回滚依据 /opt/spare-parts/rollback/attendance-retire-20261028/，恢复脚本只恢复本次考勤内容，不覆盖其他业务数据。

三端职责：网页维护器材编码、位置、台账、权限并查看点检结果和进度；App以现场拍照、AI识别及实际操作为主，保存成功自动记人员/时间并更新红绿状态；小程序保留轻量查询和已有便捷入口，不照搬网页后台或重复建设App点检流程。小程序考勤入口与功能定义已从源码移除，关联权限/旧链接回归通过；本次未上传微信审核。

本次API334/334、网页326/326、发布文档4/4、生产构建通过；7份API/迁移、499份网页成品、113份源文件一致。线上810项核验通过，包含考勤表与接口退出、履职照片SQL、消防分级权限、库存、机器人及模型；未向生产写入模拟业务。安卓构建/Lint与原正式签名校验通过，模拟器凭据43、导航35、备案48项通过，未声称厂商真机验收。

最新安卓：[下载android.12](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.12.apk)，1,998,815字节，SHA256 4c4d20366f5a6965d8fc3a21e720ab56052ff1cc5c8cd5db2bc6c18f93306d47，原包名/备案/签名不变，公开APK字节校验通过，android.11保留回滚。以后说某功能不要，同次排查三端、板块、权限、接口、数据管理及说明并适配，已记入AGENTS.md。本次无整站压缩包、Git提交/推送或微信上传。

以下为历史记录，当前行为以本节为准。


## 2026-10-28 消防权限、导入核实与园区模型（已上线）

网页/API于北京时间10:50:44更新，android.11于10:50:51发布。原粮管理员继承消防台账管理权限，原粮工段长/员工继承查看和拍照点检权限，其他人员延续原区域授权。照片保存前重新核验当前账号和区域权限。部分导入保留未选行，已导入行禁选且不重复创建；仅所选记录存在警告时要求核实。原1003行Excel仍待实际逐行核对，未自动导入。

网页月份与导航同行，移除重复标题；点检记录查询和导出放在同一自适应筛选区。安卓去掉首页重复“工作台”标题，延续三栏导航、固定正式域名及原备案/签名，覆盖升级保留本机凭据。[android.11下载](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.11.apk)，1,998,687字节，SHA256 `0a57dbd7f906b6cbfb4a8a14be651ec4892b6e354f78bae0e4256b06bcdff8f6`。

消防网页新增“园区模型”：按已确认2D及实景绘制建筑、实体架空连廊和共用转角，去掉辅助闭环线按钮。五车间右侧与二车间对齐，空地在五六之间；四车间上沿齐平、竖向延长；制曲与破曲之间留物理间隔；一至七车间长边仅上排窗、短边玻璃较多。河流按最新箭头仅轻微弯曲，经河西连廊下方延伸。外部仅标厂房名，点击原粮五粮后可选择一楼备件库房间；房间位于厂房内部朝六车间一侧。精确尺寸、岸线和器材坐标尚未实测，模型不用于安装校核或自动绑定消防点。三楼输送核对图已将BB6放回四车间内，后续皮带从四车间接入河西连廊。

API386/386、网页375/375、真实MySQL隔离18项、生产构建通过；118份源文件稳定，4份API与501份网页成品同步，线上734项核验通过。安卓本次模拟器凭据43、导航35、备案及布局48项通过，正式构建与Lint通过，公开APK字节及哈希已核验。用户两张原始检查卡调用真实模型复核：X003本月检查行识别正常通过；005照片仍因编码/月行/格线不清被阻止自动完成，应补拍。清晰合成卡此前真实模型验证通过；本次未写入正式点检记录，厂商真机现场流程仍待验收。

部署前发现线上备件新增为570条、库存579条，已重新备份当前数据库并以当前19张业务表为基线，新增数据及132份保护文件均保留。回滚在 `/opt/spare-parts/rollback/fire-refinement-20261027/`（沿用原工作目录名，实际本次发布于10月28日），当前部署前数据库为 `database-predeploy.sql.gz`；旧网页及已完成暂存可恢复回收。android.10保留供回滚。本次不生成整站部署包、不改小程序、不提交推送。

以下为历史批次；当前行为以本节及最新使用/QA说明为准。


## 2026-10-27 14:01 简化消防点检与安卓重做（已上线）

网页/API已于北京时间13:59:51更新，android.10于14:01:44发布并核对公开下载字节。消防网页仅维护器材类型、编码、位置并查看每件红绿状态、照片、人员、时间；取消创建、派发和选择任务，按北京时间自然月自动统计。App直接拍照，唯一设备及本月检查结果识别并保存成功后绿色，未点检红色；异常独立保留。新器材自动加入本月，跨月重置本月状态、保留历史。

安卓改为工作台／点检／我的三栏；登录重排，移除三点菜单、重复网页导航、常用星标和重复业务卡片。我的仅保留个人资料、关于与隐私、退出；检查更新在关于内。默认固定连接正式站点，无需手填域名。沿用包名、备案及正式证书，可覆盖升级。

[android.10下载](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.10.apk)，大小1,998,743字节，SHA256：`bf1a11b04924b6c49c365e6f76049fa26c0e39874479e8eaad3cdcd49185359b`。API384/384、网页366/366，自动月份真实MySQL隔离验证15项；安卓模拟器登录43、导航35、会话交接17、拍照工具72、备案及布局48项通过；构建及Lint通过。线上721项核验通过，132份保护文件及原有业务数据保留（内部新增一个本月统计行，未制造器材或点检）。原1003行Excel仍待逐行核对确认，不把模拟数据当正式验收。

2D外侧连廊已按最新手绘图修正：三—二—一，三—六，六—五，五向右接一—四纵廊；四车间竖向，无外围框线和二—五直连。内部三楼输送保留独立图层，未开始3D。电脑已核实的8701份冗余文件共约1.83GB移入回收站，9个在用显卡缓存保留；移除276条失效MuiCache标签，相关4份备份也已回收。未清空回收站。

本轮不生成整站部署包、不改小程序、不提交推送。服务器回滚：`/opt/spare-parts/rollback/app-ui-20261027/`；已替换网页和暂存移至项目私有回收目录。测试与验收证据：`.local/app-ui-20261027/`；电脑清理清单：`.local/system-cleanup-20261027/file-cleanup.json`。以下早先批次均为历史，当前行为以本节为准。


## 历史：2026-10-27 10:39网页/API更新

**本轮网页/API于2026-10-27北京时间10:39:48完成部署并核验通过**，`activation.json`记录为`2026-10-27T02:39:48.289Z`。本轮包含消防拍照自动点检、人工模型核对、盘点差异显示与相关界面调整。版本保持V1.9.10，不生成新部署包，不能使用2026-10-19归档覆盖当前服务器。本轮保留已发布android.9，不重编或发布APK、不改小程序，无Git提交推送。

### 本轮增量与接口

- 网页按完整生产构建目录同步498份成品，API同步18份本轮文件及所需SQL，保留现有依赖和私有配置。API381/381、网页366/366在服务器私有stage单次完整通过；最终构建监测的122份源文件前后稳定。网页入口SHA256为`f319ff1e7d1edc8c8415ea1f49f8c31c265d1074ecc81439e4db649308afc5af`，不能只上传部分模块或混用旧网页资源。
- 消防新增`server/sql/migration_fire_photo_month_20261027.sql`，由当前消防初始化入口幂等补充`fire_cycles.inspection_month`。月份是任务明确字段，旧任务按创建月份回显，不按截止日期跨月推算。保留既有消防表、点检、照片、来源预览和授权。
- 模型新增`server/sql/migration_model_reviews_20261027.sql`，由`ensureModelCatalog`末尾调用模型核对初始化，幂等创建独立`part_model_reviews`。核对历史追加保存，不批量确认现有101项待核对模型，不变更现有模型绑定或库存；不执行历史SQL或`schema.sql`。
- 新模型核对接口为`GET /api/part-models/:id/review`、`POST /api/part-models/:id/reviews`；原目录和备件DTO返回当前有效核对结论。读写沿用现有模型及车间范围，共用模型仅系统管理员维护。服务器核验文件及依据指纹、登录账号和时间；请求须包含所见版本，版本冲突先刷新。
- 消防新增`POST /api/fire-inspection/photo-recognitions`及进度/记录/异常分页读取，照片识别复用服务端`DEEPSEEK_API_KEY`及官方图片接口；`FIRE_PHOTO_AI_MODEL`默认`deepseek-flash`，`FIRE_PHOTO_AI_ENABLED=false`可关闭。只在私有配置核对能力，密钥不得写入网页、日志、文档或包。重复请求幂等，同一照片不能跨期重复完成；不通过真实正式点检来试运行。
- 盘点修复仅规范新提交和读取冻结数量的显示口径；不回写历史`is_abnormal`、审批记录或当前库存，无对应历史数据修正SQL。

### 现场保护、核验与回滚

现场回滚资料在`/opt/spare-parts/rollback/fire-photo-20261027/`，覆盖源码/配置、完整网页和数据库。最初132份文件保护基线保留不改；第一次preflight发现另一任务已发布android.9造成清单变化，检查中断时尚未改动有效业务代码。核实并保留android.9最新清单及当前APK后，另建133份部署前保护清单，本轮上线前后均一致，19张既有业务表哈希与行数也一致。没有通过改写旧基线忽略并发变动。

735项线上核验全部通过，含网页/API文件哈希、HTTPS资源、接口/角色权限和受保护资料等检查，并非735个API用例。历史盘点单ID2的7项冻结账面与实盘相等，当前`differenceCount=0`，旧`recordedAbnormalList`7项及审批保留。1003条消防导入仍待确认，正式消防周期/记录为0；新增`part_model_reviews`表为0记录，未自动批准101项模型，也未以合成资料创建正式点检或核对结论。

服务复核来自`deployment-final-services.json`，不是`activation.json`：UTC`2026-10-27T02:42:25.232Z`，API进程`spare-parts-api` PID3866106，网页两进程`spare-parts-web` PID3866133、3866150，均online，Node22.23.1，健康接口HTTP200。部署激活与服务复核使用各自回执，不将文件上传当作成功证据。

旧网页、部署stage和传输包已移入`/opt/spare-parts/recycle-bin/fire-photo-20261027/`；首次因Android清单变化而中断的暂存已移入`/opt/spare-parts/recycle-bin/fire-photo-20261027-preflight-android-drift/`，均可恢复并保留原路径/清单。不是永久删除。唯一`http://127.0.0.1:8534/portal`预览继续留给用户核对2D图，没有重复启动服务，未记为已释放。

本轮完成后的7项服务器QA暂存另移入`/opt/spare-parts/recycle-bin/fire-photo-20261027-finished-qa-stage/`，恢复清单为其中`RESTORE.json`，本地回执为`.local/fire-photo-20261027/qa-stage-recycle.json`。Windows中间构建569文件已进入系统回收站；随后4个目标（两份传输tar、API临时stage、agent旧网页构建）共542文件、78,334,016字节也已回收，逐项求和已核对`local-finished-staging-recycled.json`，与前批分别记录。最终498文件网页构建、源码、测试、证据、正式发布包、android.9及有效回滚均保留。

回滚前先保留新增照片、点检及模型核对历史；恢复本轮备份中的整套兼容API和网页，保留新增列及`part_model_reviews`表，不能DROP或以旧数据库覆盖新记录。必要时关闭拍照AI，不删除既有证据。旧有效代码或暂存如需移出，使用项目私有回收目录并保留清单、原路径及恢复方法；`.env`、上传、业务数据和有效回滚资料始终保留。

园区2D确认图为独立现场纠正稿：制曲左上、一二三同排、四车间竖长、4号转台在实际纵廊，设备归属及BB10连廊名称待核已修正。整体仍待用户确认后才做3D，不作为生产地图/消防点位绑定。下方各章节为此前已发布批次，本轮部署时间和进程分别由上述两份回执记录。

## 2026-10-27 android.9登录修复发布

独立APK/更新清单更新至/opt/spare-parts/app-updates/android，先核对已部署android.8基线并备份旧清单/APK，校验后原子替换；旧包继续保留。回滚目录计划为/opt/spare-parts/rollback/app-login-20261027/，**[手机下载android.9](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.9.apk)**及在线清单已发布，公开HTTPS下载APK大小2,005,347字节、SHA256同本地，清单逐字节一致。回滚为/opt/spare-parts/rollback/app-login-20261027/；旧android.8保留，现场3个保护文件与全部PM2进程PID/目录/状态前后一致，无服务重启。只改App下载文件，网站/API/数据库/私有配置不变，无需重启；手机已安装9不能靠旧清单强制降级。

## 2026-10-27 Android独立备案信息版（android.8）

仅需发布android-app/releases/1.9.10-android.8中的APK与latest.json到既有/opt/spare-parts/app-updates/android；先备份旧清单/旧APK、校验新版APK，再原子替换清单。保持原包名/签名，versionCode由7增至8；android.7保留。只发布APK不重启或更新网页/API，不改数据库/上传/私有配置，不影响同机其他项目。

已完成发布及公开HTTPS下载核验；APK大小2,004,695字节，SHA256为f0cecdb6556f76bfb0ffb003c6e0f03d08de3dafddf625c620822a464e1df23c；清单SHA256为83f9f313544e17877523be1e53abfa1f4ef164b43c7d658376f0666edb62c3d8。备份在/opt/spare-parts/rollback/app-filing-20261027-1000/（latest.before.json、旧APK、保护文件及进程清单、published.sha256），无重启。回滚发布指向可恢复备份清单；已安装8的手机不强制降级，必要时以更高versionCode修复。

## 2026-10-26 消防点检与 android.7（当前已上线）

本批更新10份API源码/增量SQL及完整499份网页，正式APK/清单独立发布至`/opt/spare-parts/app-updates/android/`。全站版本不变；原归档整包未重打，不包含本批。新增`fire_*`业务表仅由当前`ensureSchema`执行`migration_fire_inspection_20261026.sql`，不能重跑历史SQL或schema.sql，不覆盖既有.env、上传与业务数据。

备份位于`/opt/spare-parts/rollback/fire-inspection-20261026/`：`server-before/`含本次改动前代码和私有配置，`web-dist-before/`为完整前一网页，`database-before.sql.gz`为上线前业务数据库备份，`android-before/`为旧更新清单。私有文件不能放入网页、仓库或公开包。

现场核对进程后仅重启`spare-parts-api`并滚动更新`spare-parts-web`；499份网页、10份API、130份受保护文件、6张原表及HTTPS/权限/更新等702项检查通过。原库存等表哈希不变。来源Excel只保存为待确认导入，没有确认疑似重复、分配实际人员或提交模拟正式点检。

android.7/code7同正式签名，APK 2,000,159字节，SHA256为`03ff1863a4cd261d71763385a373aa21a2fb7b274cfd02453620f93efb93ba9a`；先发布APK并验哈希，最后原子替换latest.json。公开下载与清单核验通过，android.6保留。安装由用户设备确认。

回滚：保存新增消防数据和照片后，停止本项目API，恢复`server-before/`旧代码，将本批新增代码可恢复移出有效目录，恢复`web-dist-before/`整套网页，再重启经核对的API/网页。新增消防表及其业务记录保留，不能DROP或用旧空库覆盖。安卓可恢复旧清单，但不能强制降低已安装versionCode。旧活动网页和部署暂存已移入`/opt/spare-parts/recycle-bin/fire-inspection-20261026/`，恢复说明及清单在该目录和备份的`activation.json`。隔离QA资料与测试表继续保留，不混入正式点检台账。

使用及验收：[消防说明](../docs/FIRE_INSPECTION_20261026.md)、[QA](QA_V1.9.10.md)。以下2026-10-24及更早章节为历史批次。

## 2026-10-24 本轮网页首页、模型读取与压缩（历史）

模型展示台已由正式内置浏览器实测恢复：229可观察/101待核对、部位引线及所选模型关联7种；物料566/549已绑定/17未绑定。网页采用独立outDir构建并核对561个受监测源文件稳定后部署，未依赖其他任务可能覆盖的共享dist。282项网页测试、497份成品、462份非构建资源、35项HTTPS资源及39项线上接口/权限检查通过；2项现场条件不足跳过。

网页回滚：`/opt/spare-parts/rollback/portal-web-20261024-142000/web-dist/`。新入口SHA256前缀 `83c0bfe7`。恢复前先保留当前网页，配合本次文件清单核对；本批未改业务配置、SQL或模型绑定，不以旧整站包覆盖当前现网。

压缩仅在 `/etc/nginx/nginx.conf` 中本站443的 `location /` 和 `location /api/` 增加gzip（level5、min_length1024）。既有系统代理及直连6项响应传输/解压哈希通过；模型目录152799→10914字节，绑定列表386175→39337字节。不修改系统代理、TLS、CSP或其他站点location。压缩回滚副本为 `/opt/spare-parts/rollback/gzip-20261024-141428/nginx.conf.before`；恢复配置后须先 `nginx -t` 再reload。

恢复确认后的额外回收及临时包收尾已完成并核验。Windows首批219文件16361816字节，加收尾4目标499文件97062426字节，共718文件113424242字节；收尾包含2包、497份重复构建和空TIA目录0文件。服务器19目标5236文件357110406字节，加新增2包40642585字节与本轮早先已移入且现补回执的2套旧网页994文件112748401字节，共6232文件510501392字节。补核验不是再次移动。主私有回收目录 `/opt/spare-parts/recycle-bin/extra-cleanup-20261024-142437/` 及其中deployment-transfers均有manifest/RESTORE；旧网页对应model-read/portal-web回收目录也已补清单。218个既有受保护文件、6张业务表不变，3个退役旧源码按清单移出。C盘复查无新增候选，既定保留原型及EBUSY占用arg0继续保留，前批Codex27文件不重复累计。

API306项、工具18项通过；移出旧关联模块的4项专属测试，保留1项有效迁移安全回归。10/19整站归档包未重打，本批未发布新APK/小程序；下方另一App任务的独立发布事实仍保留。以下同日内容为此前阶段。

## 2026-10-24 App重做追加（android.6）

**网页已上线，android.6正式APK与更新清单已发布，可按系统提示覆盖更新。** 本轮仅替换 `/opt/spare-parts/web/dist/` 的完整网页成品，并发布独立 `app-updates/android/` 下的正式APK及`latest.json`；未更新API、执行SQL或重启服务。现场配置、数据库、上传、模型及绑定、机器人备份/分析、额度与审计保留。497份网页共56,419,841字节，本地/服务器逐一哈希一致；34份公开JS及另30项HTTPS/API/角色/安全/更新检查通过。221份受保护文件与6张业务表前后SHA256不变，诊断会话已移除。

最终APK为 `digital-workbench-1.9.10-android.6.apk`，versionCode=6，58,835字节，SHA256 `d7f06fdbb33f0ea9b9fa402fec6235525a091dd591e80c61936a57485a4f2dab`，沿用正式包名与签名；本地文件/清单/校验在 `android-app/releases/1.9.10-android.6/`，公开APK及清单已核对一致。.5正式APK保留；未发布.6中间成品已进Windows回收站。回滚目录 `/opt/spare-parts/rollback/app-rebuild-20261024-141440/` 保留 `web-dist` 与 `latest.before.json`；`/opt/spare-parts/recycle-bin/app-rebuild-20261024-141440/` 保留 `previous-effective-dist`、`web-dist-upload.tar.gz`及原路径/校验/恢复清单。恢复前先保留当前现场；APK安装需用户系统确认，较高版本不能靠回退清单强制降级。

本轮未重打2026-10-19整站归档包，不修改旧包校验；不提交推送或发布小程序。详见 [App重做记录](../docs/APP_REBUILD_20261024.md) 与 [Android验证](../android-app/VALIDATION.md)。下述同日API更新及回滚属于此前使用体验修复，不能当作本轮重新执行。

2026-10-24已直接SSH同步本轮完整网页及3份API实现：`src/data-management.js`、`src/routes/data-management.js`、`src/inventory-guards.js`。API仅重启本项目`spare-parts-api`，网页运行器/配置/依赖/SQL未改。后续样式与卡片修正只替换完整网页，不再重启API。2026-10-24当前更新已上线：修复原16项使用问题及二轮边界，处理样式未加载造成的大齿轮/排版异常；物料绑定恢复简易3D模型与实物图并排卡片，保留照片上传、更换、放大及独立模型预览，模型展示台继续保留。网页269项、API310项测试和构建通过；497份正式网页文件、35项HTTPS构建资源、39项线上接口/权限检查通过，462份非构建资源、6张业务表和218份既有受保护文件不变。

本轮回滚：`/opt/spare-parts/rollback/user-fixes-20261024-100302/`中`web-dist/`与`api/`是本轮开始前配套副本；`web-dist-before-cards/`是恢复样式后、卡片变更前的上一版网页。回滚前先移开当前网页并保留现场配置/上传/数据库；完整回滚须恢复3份API并仅重启该API进程。冗余中间副本及传输包移入`/opt/spare-parts/recycle-bin/user-fixes-20261024-100302/`，原路径、SHA256与恢复方式见其中两份回收清单。旧包未重打，不可把2026-10-19归档包当本轮更新包。

2026-10-23最新修正：完整网页与226项新/修改模型资源已上线；只有SKF22220E新增目录及505024988这一项定向绑定变化，无API代码/依赖/配置/SQL变更。回滚 `/opt/spare-parts/rollback/model-repair-20261023-140333/`，回收 `/opt/spare-parts/recycle-bin/model-repair-20261023-140333/`；恢复旧网页时须配套回退这一个绑定，保留模型记录与有效上传。218项测试、构建、本地浏览器及27项线上检查通过。详情见 [本轮部署与恢复](../docs/MODEL_REPAIR_20261023.md)。下述同日内容为此前阶段，归档包未重打。

2026-10-23后续已上线：模型展示台、紧凑绑定、实物照保留和3D库位会话缓存。仅同步完整网页，无API/SQL/模型文件变更；新回滚目录 `/opt/spare-parts/rollback/showroom-catalog-20261023-133037/`，旧网页及暂存包移至同名私有回收目录。212项网页测试、构建、25项真实接口/权限与照片读取通过，本轮浏览器交互尚未验收。详见 [本轮上线记录（历史摘要）](../docs/MODEL_WORKFLOW.md)。既有归档包未重打。

2026-10-23追加：备件三维展台已直接同步完整网页至 `/opt/spare-parts/web/dist`，API、模型文件、配置、依赖及绑定不变，无SQL，无需重启API。回滚网页和运行器位于 `/opt/spare-parts/rollback/showroom-20261023-104638/`；回滚保留。用户后续要求冗余清理默认回收：本地用系统回收站，服务器收尾文件已移至 `/opt/spare-parts/recycle-bin/showroom-20261023-104638-final/`，含原路径及恢复清单；此前删除历史如实保留。下述历史部署/清理示例执行前须遵守最新AGENTS.md回收规则。归档包未重打，不含此次修改；当前说明与验证见 [展台上线记录（历史摘要）](../docs/CLEANUP_HISTORY.md)。

同日后续网页布局整理已单独同步：文件名完整换行、每卡编辑菜单、源码工具栏展开/收起、移除折叠及冗余代码。仅替换完整网页构建，API不重启；现场回滚网页在 `/opt/spare-parts/rollback/robot-layout-20261020/web-dist/`。独立APK和小程序均无需发布，整站压缩包未重打。

2026-10-20现网追加已直接部署：不可读置底、备份单行、失败跳过持续生成，以及累计注释保存/导出修复。改动仅完整网页和API的robot-library.js、robot-agent.js、robot-backup-export.js，无SQL/依赖变动，小程序不变；回滚副本在 `/opt/spare-parts/rollback/robot-continue-20261020/`。下述压缩包未重打，不包含本次追加。恢复旧API时应保留32MB记录读取兼容，不能截断已产生的大记录。

> 后续独立App更新：android.5新增本机加密记住密码，已发布正式HTTPS更新渠道。该次未重打下方完整包（其中仍为android.4），不用重部署网页/API或执行SQL。现有App从“我的→检查App更新”升级；独立成品与校验见 [Android README](../android-app/README.md)。

正式文件：spare-parts-v1.9.10-20261019-full-robot-reader-current-attendance.tar.gz。本次交付完整部署包：缺少可靠增量核验工具，API、完整网页成品/运行器和模型成套同步。现网已通过SSH应用本轮修复，本次交付不重复部署。小程序源码保持原功能/权限，本轮无需重新发布。

## 本轮追加

机器人源码阅读与智能体面板已重新排版，网页/App同步，不需要重装APK。考勤仅保留当前成功导入；新导入在同一事务中替换旧报告、源文件和备注，不保留历史选择入口，失败时回滚。原粮考勤读取/管理权限不变。

此段说明记录当时的考勤清理。考勤功能和配套脚本已于 2026-10-28 下线。当前部署和升级以文档顶部记录为准。

## 内容与保留边界

包内 server/ 是 API 源码与锁文件，web-dist/ 是完整网页，web-runtime/ 是网页 Node 运行器，miniprogram/ 为小程序源码，docs/ 为功能、清理及历史参考。app-updates/android/ 含正式APK、latest.json和SHA256SUMS.txt；android-app/含使用和验证说明，不含Android源码或签名私钥。

不得覆盖现场 .env，不整目录同步 server/data 或 uploads。只更新 data/ledger-model-catalog.json；模型目录按既有幂等批次补齐，不覆盖人工绑定或库存。备份并保留：
- MySQL 业务库、历史表/审计、台账、所有上传与现场配置。
- ROBOT_LIBRARY_DIR，包括 .usage 次数、.deleted 私有归档及删除标记。旧默认 server/uploads/robot-program-library 若已有数据，沿用该路径；需搬迁时先停 API、完整复制并核对后才修改路径。
- AI_AUDIT_DIR，包括 .knowledge-usage 次数和调用审计；升级或回滚均不能用空目录替换。
- 私有供应商凭据和只含脱敏数据的 Codex 用量快照，不复制 Codex 登录文件到服务器。

本轮新功能无需 SQL 迁移。启动仅执行当前 ensureSchema 必要幂等检查（既有原粮履职、考勤/清理审计、身份字段、账号大小写规则与模型批次）；升级不得重跑 schema.sql、migration_all.sql、历史 SQL、台账导入或自动改绑脚本。首次安装须另行在空库规划现存基础结构及管理员初始化，不把新装流程用于业务库。MySQL 要求 8.0+，用户名规则 utf8mb4_0900_as_cs；先用真实库的测试副本验证启动和大小写账号。原粮员工仅备件查询/详情/库位和本人维护，不能借升级扩大权限。

## 升级前核对

1. 比对外层 SHA256SUMS-V1.9.10.txt 后解压，在包根目录运行 sha256sum -c SHA256SUMS-V1.9.10.txt。
2. 备份现场数据库、API/网页整套目录、配置、上传和上述持久目录。上一版包在本机 output/rollback/；现场若不是该版本，以现场实际完整备份为回滚基线。
3. 先在测试库验收结构、角色、历史照片查询、清理事务、额度持久化和模型目录。本轮知识检索/追问、权限拒绝与机器人批次已通过现网MySQL/API实测；其余业务不据此视为全部验收。
4. 使用 Node.js ^22.13.0 或 >=24.0.0；npm ci --omit=dev 使用包内锁文件。文档转换/OCR 外部工具见 docs/DOCUMENT_PREVIEW_V1.4.0.md。
5. 记录现有 PM2、端口、Nginx 路径及运行用户。机器人库/额度/知识额度使用本地文件，API 必须单实例单进程（PM2 fork、instances=1）；多服务器不能直接共用文件台账冒充事务存储。

## 私有配置合并

合并到现有 .env，不用模板覆盖。密钥由现场安全配置，本包不携带。当前三个业务模型通道均直连 DeepSeek，不依赖 OpenClaw：

~~~dotenv
DEEPSEEK_API_KEY=<现场已有Key>
KNOWLEDGE_AI_ENABLED=true
KNOWLEDGE_AI_MODEL=deepseek-flash
ROBOT_AGENT_ENABLED=true
ROBOT_AGENT_MODEL=deepseek-flash
ROBOT_LIBRARY_DIR=/opt/spare-parts/data/robot-program-library
AI_AUDIT_DIR=/opt/spare-parts/data/ai-call-logs
# 原粮周总结沿用现场已授权的开关；需要时启用
RAW_DUTY_AI_SUMMARY_ENABLED=true
RAW_DUTY_AI_MODEL=deepseek-flash
CODEX_USAGE_LOCAL_ENABLED=false
~~~

路径只是示例，已有库/日志须指向原实际目录。通过运行 API 的同一用户创建新持久目录，权限 700，.env/凭据文件 600，不对静态服务开放。

个人中心用量仅系统管理员可访问：
- DeepSeek 使用上述 Key 读 API 余额，GLM 使用 GLM_API_KEY 读普通 API 余额；不是 GLM Coding Plan。
- 混元个人套餐使用只读 hunyuan:DescribeTokenPlanUsage 权限；配置 TENCENT_HY_USAGE_SECRET_ID、TENCENT_HY_USAGE_SECRET_KEY，或 TENCENT_HY_USAGE_CREDENTIALS_FILE 指向服务端私有 SecretId,SecretKey CSV。不能把模型调用 Key 当云账户凭据，不把桌面文件放入网页/包。
- 服务器默认不运行本机 Codex 登录查询。若需显示个人电脑额度，在本地仓库执行 node tools/sync-codex-usage.cjs <本地输出路径>，仅将脱敏 JSON 安全同步到服务端私有目录，再设置 CODEX_USAGE_SNAPSHOT_FILE；该本地工具不在服务器包内。快照无自动定时同步，上游失败如实显示不可用。

旧本站 OPENCLAW_*、PLC_AGENT_TOKEN、PLC_UPLOAD_DIR、PLC_MAX_FILE_SIZE、ROBOT_AGENT_TRANSPORT/API_URL/ID 不再读取。现场先核对其他项目后再清理本站专用 agent/cron/hook/轮询，详见 docs/RETIRED_FEATURES_20261018.md。仍使用的混元模型、个人套餐和共享网关不关闭；本轮未操作生产 OpenClaw。

## 配套更新示例

由现场在备份和测试库验收后执行。例子沿用 /opt/spare-parts 和 spare-parts-api/spare-parts-web，先核对实际部署。包中 web-dist/ 内容须放到 /opt/spare-parts/web/dist/，不能平铺 web/。

~~~bash
set -euo pipefail
PKG=/tmp/spare-parts-v1.9.10-20261019-full-robot-reader-current-attendance
APP=/opt/spare-parts
test "$(realpath "$APP")" = /opt/spare-parts
test -f "$APP/server/.env"
test -f "$PKG/server/data/ledger-model-catalog.json"
test -f "$PKG/web-dist/index.html"
(cd "$PKG" && sha256sum -c SHA256SUMS-V1.9.10.txt)

pm2 stop spare-parts-api
# 只在这四个受发布管理的代码目录清理旧文件，不能对 APP/server 或 data/uploads 使用 --delete。
for item in src scripts sql nginx; do
  install -d "$APP/server/$item"
  rsync -a --delete "$PKG/server/$item/" "$APP/server/$item/"
done
install -d "$APP/server/data"
cp "$PKG/server/data/ledger-model-catalog.json" "$APP/server/data/ledger-model-catalog.json"
cp "$PKG/server/package.json" "$PKG/server/package-lock.json" "$PKG/server/README.md" "$APP/server/"
cp "$PKG/server/.env.example" "$APP/server/.env.example"
(cd "$APP/server" && npm ci --omit=dev)

test ! -e "$APP/web/.dist-v1.9.10-online-app-ai-progress"
install -d "$APP/web/.dist-v1.9.10-online-app-ai-progress"
rsync -a "$PKG/web-dist/" "$APP/web/.dist-v1.9.10-online-app-ai-progress/"
test -f "$APP/web/.dist-v1.9.10-online-app-ai-progress/index.html"
pm2 stop spare-parts-web
cp "$PKG/web-runtime/server.js" "$PKG/web-runtime/package.json" "$PKG/web-runtime/package-lock.json" "$APP/web/"
(cd "$APP/web" && npm ci --omit=dev)
if test -d "$APP/web/dist"; then mv "$APP/web/dist" "$APP/web/.dist-previous-v1.9.10-$(date +%Y%m%d%H%M%S)"; fi
mv "$APP/web/.dist-v1.9.10-online-app-ai-progress" "$APP/web/dist"
test -f /opt/spare-parts/web/dist/index.html
pm2 restart spare-parts-api --update-env
pm2 restart spare-parts-web --update-env
pm2 logs spare-parts-api --lines 50 --nostream
~~~

保持原 Nginx HTTPS/API/模型资源授权代理，不把知识附件、上传或私有目录改为公开静态 alias。API 先检查数据库/结构再监听；失败时停止升级并按原备份回滚，不反复运行历史初始化 SQL。依赖安装失败则恢复旧代码/依赖，不能混用新旧网页文件。

## 小程序与安卓

本轮小程序功能/权限与上一正式包一致，不需要重新发布。以后确有小程序变更时，使用现场 AppID/project 配置，核对request/upload/download合法域名及业务域名，经微信开发工具/真机验证后重新编译、上传发布；不得因部署网页/App而改动小程序权限。

安卓正式版为1.9.10-android.4，App与网页使用相同业务与服务端权限。首次安装包内 app-updates/android/digital-workbench-1.9.10-android.4.apk；旧debug体验版需先处理签名不一致，不能直接覆盖正式签名。正式同签名版本支持“我的/更多→检查App更新”，由系统确认安装。网页/API修复不必重新安装App。

Android更新文件部署到独立 /opt/spare-parts/app-updates/android/，不得放进会整体替换的web/dist；先校验APK与SHA256SUMS.txt、同签名及版本递增，复制带版本号APK后最后原子替换latest.json。保留旧APK/清单供诊断，禁止用较低versionCode冒充可覆盖回滚。现网已发布本包APK，无需重复操作。

新服务器需在HTTPS站点中添加以下独立静态位置（先备份现有配置，nginx -t通过后reload，不覆盖已有API/模型授权规则）：

~~~nginx
location ^~ /app-updates/ {
    alias /opt/spare-parts/app-updates/;
    autoindex off;
    add_header Cache-Control "no-store" always;
    types { application/json json; application/vnd.android.package-archive apk; text/plain txt; }
    limit_except GET HEAD { deny all; }
}
~~~

以包内latest.json指定的同源HTTPS地址为准。换域名或备案后切域名须重新生成匹配域名的更新清单，并核对App连接地址和证书；不能将旧清单直接用于其他域名。

## 升级后与回滚

按 QA_V1.9.10.md 使用真实账号核对权限、当前正文/版本、引用、计次、各端共享额度、原粮状态、照片清理事务和用量凭据。不要用正式资料试删；历史凭证永久清理需管理员核对确认。

旧 /api/work、/api/plc、/api/program-agent、旧采购等登录后返回通用 404，无登录仍按统一鉴权；未知网页回工作台。新 /api/robot-program、原粮、考勤、库存和工程知识必须仍可用。废弃实现和待现场清理项见 docs/RETIRED_FEATURES_20261018.md 与 [历史摘要](../docs/OPERATIONS_CURRENT.md)。

回滚：停止新进程，恢复现场升级前整套 API 源码/锁文件、网页运行器与完整 dist，重新安装原锁文件依赖并恢复原配置。保留数据库新增结构、全部上传、机器人库（含额度/删除标记）、知识额度及审计，不用旧空目录覆盖。升级后已有业务写入，数据库是否回退须按备份时间点评估，不能直接覆盖业务库或 DROP 新表。旧版可能重新露出已废弃功能，回滚后按旧权限限制访问。

本包生成不等于再次部署。现网本轮修复已应用，保留服务器回滚副本；本次仅生成交付。Android 15模拟器覆盖升级通过；微信/安卓各厂商真机全业务未验收，现架构无需生产OpenClaw。


## 2026-10-20：机器人逻辑与统一数据管理（已同步现网）

本轮仅更新8个API实现文件与完整网页构建，不执行SQL、不覆盖.env和上传。代码回滚目录：`/opt/spare-parts/rollback/robot-overview-data-20261020/`，保留原API、web-dist及新文件列表；当前代码与网页哈希清单同目录。清理7个旧部署暂存目录223,157,176字节，123份业务/私有文件清理前后哈希不变，保留当前版本和回滚资料。

仅系统管理员生成/继续/补充注释，管理数据；车间管理员问答按原配额。新总览/批次/对话字段可兼容原记录；回滚不截断记录，不删除新增总览字段。清空分析、删除资料与彻底清理归档属于用户在数据管理内确认的业务操作，不由部署脚本执行。

Codex每日09:00本机快照计划已建立：`tools/sync-codex-usage-server.ps1`，先脱敏采集再SSH校验原子替换，失败保留旧快照；电脑需开机。当前真实接口已核验今天采集时间。网页/App业务刷新生效；原生APK仍android.5、小程序未发布。归档整站包未重打。
