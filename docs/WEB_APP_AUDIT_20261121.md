# 故障知识校核与网页、App 巡检

2026-11-21 已同步工程知识与共享网页。现场版本为 V1.9.10。

## 故障原因与维修措施

逐项对照 15 条现用知识、51 个旧版本和 14 条维修记录。修订 11 条，将混在一起的部件和检查结果拆开，补录能明确归类的维修案例。原因清单由 93 项增至 113 项，其中 19 项仍标「对应措施待核」。

- 手操器快插头缺失对应补装缺失的快插头。激光头损坏和无线取电板损坏各对应更换实际损坏的部件。
- EKK 信号线虚接对应重新接插。缺失线路、部分断线等缺少准确处置的情况单列待核。
- 补入断电按钮回弹失灵及更换触点、激光头供电线松脱及重新压接等原维修案例。重复措辞按同一项归纳，只有暂时恢复的案例保留在维修记录。
- 工程知识库和查找参考共读同一份资料。线上已读回全部 15 条、原因和对应措施。浏览器按完整新数据逐项核对，两处合计 375 项。

## 网页和 App 巡检

1. **登录、权限和工作台。** 复现原粮账号进入工作台或工作管理时白屏。修正线上成品的专业点检入口条件渲染，原粮、制曲维修和管理员入口已复查。 [原粮工作台修前](validation/20261121/web-app-audit/01-web-workbench-before.png) · [修后](validation/20261121/web-app-audit/02-web-workbench-after.png)
2. **备件、台账和统计。** 走查库存、出入库、补货、盘点、3D 库位、统计、模型库和数据检查。实测库存详情、趋势切换、盘点结果及隔离保存。将盘点的快捷操作改为「填入账面数」，区分按钮和核对结果。 [Android 盘点](validation/20261121/web-app-audit/05-android-inventory-count.png)
3. **工程和现场。** 走查工程知识、机器人程序、维修、专业点检、消防点检、设备模型和中控密码。抽查保存维修、专业点检照片和记录详情、消防台账与记录切换。单独带入原因或措施时，在可能与已填内容组合的情况下提醒核对。 [带入核对](validation/20261121/web-app-audit/03-maintenance-reference-confirmation.png)
4. **移动导航和个人中心。** 原生模拟器发现专业点检有两个返回入口。已装 Android 由现有工具栏提供返回，共用网页隐藏重复入口。Android 更新源码和手机网页由专业点检自身顶栏提供返回。原生启动样式注入等待文档就绪。已检查账号管理入口、资料、用量、数据管理和公开下载安装清单。 [模拟器首页](validation/20261121/web-app-audit/04-android-home.png) · [维修上报](validation/20261121/web-app-audit/06-android-maintenance.png) · [专业点检](validation/20261121/web-app-audit/07-android-inspection.png)

## 验收及恢复

- 网页 815 项、API 526 项、网页生产构建和 Android 调试构建、Lint 通过。复查 46 个角色与入口组合、9 个隔离业务操作及 28 个移动导航检查。线上 9411 项核验通过。 [结果清单](validation/20261121/web-app-audit/result.json)
- 已安装 Android 官方命令行工具、模拟器及 Android 15 系统镜像。注册 workbench-audit-api35，使用 WHPX。Android 15 模拟器内，调试版连接隔离页面，13 个业务页及原生启动、登录、导航、消防工具、更新专项共 269 项通过。启动超时夹具重跑通过。iOS 使用浏览器尺寸模拟。实际现场相机、扫码、系统保存及第三方 AI 服务未作真机验收。巡检阶段使用调试版验证原生变更。后续正式发布 android.29。 [原生发布核验](ANDROID_NATIVE_RELEASE_20261121.md)
- 知识旧版可从修订历史恢复，独立快照位于 /opt/spare-parts/rollback/fault-cause-measures-audit-20261121。网页两次同步的回滚目录为 /opt/spare-parts/rollback/web-app-audit-repairs-20261121 和 /opt/spare-parts/rollback/web-app-navigation-audit-20261121。已核对线上成品和权限，服务器部署暂存已可恢复回收。
