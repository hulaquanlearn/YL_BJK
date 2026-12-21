# 园区立面及连廊几何修复 — 2026-12-11

## 用户确认的规则

- 只有三↔六、二↔五、一↔四这三组相对立面使用三排大窗。
- 这些车间其余立面使用下部实墙/竖柱、仅顶部一排窗；七车间无上述相对面，使用上排窗。
- 修复连廊穿窗、墙体未开洞、共用转角构件重复等问题，不改变既有确认平面、厂房名称、河道或消防坐标。
- 原粮/制曲等其他建筑不套用六车间的立面规则，但接头处同样需避让。

## 实现

- 新增共享纯几何生成器，以有限正体积长方体描述墙、窗玻璃、楼板、屋顶和支柱；所有构件做确定差集，避免内部体积交叠。
- 墙体真正减去窗洞、门洞；玻璃只占窗洞中部薄层，不再把完整实墙放在窗后。窗户排布按立面方向和连廊接触区间确定。
- 先把连廊平面从建筑范围裁出，再对共用转角做并集。四车间原布局控制点保留，渲染终止在实际立面，不画到楼内。
- 原粮五粮东侧保留原接点 z=80.5，破曲东侧保留 z=27；沿墙掠过不误生成其他窄门。连廊接触区保留上排窗净距。
- 最终 Three 网格删除相接内部面，按建筑/连廊与材质批量合并；建筑选择及高亮保留。房间查看时拾取忽略隐藏的厂房网格，俯视/立体/复位状态一致。
- 已确认布局、河道、房间位置和业务权限不变。

## 实施与验收状态

- 前端首轮全量回归 **1039/1039**；稳定源码最终重跑 **1052/1052**（包含工作区同期新增的其他专项）；本次几何/布局/导航/权限专项 **23/23**。所有643个门窗洞对全部非玻璃构件均无遮挡；2463个实体之间无正体积重叠。触面相接不计穿插。
- 稳定源码最终 Vite 生产构建成功。初次全量构建受系统临时目录旧 esbuild 文件锁影响失败，改用本次独立临时目录后成功，未删除或修改原临时文件。
- 使用本机 Blender 4.5.17 LTS，导入同一运行时的真实表面缓冲区，而非重画一份外观相似模型。已人工查看总览、相对大窗、外侧小窗、四车间接头、原粮五粮转角五张图；建筑/连廊检查工程不包含网页的地面、河道和文字标签。
- Blender最终独立测量 **2463个实体、0正体积交叠**，检查工程已保存。测量取Blender实际网格世界坐标边界，对本次轴对齐长方体适用；未声称任意网格Boolean或全局流形检查。初次导入操作较慢被中断，改为直接创建同样实体网格；另避免将整份巨大单行顶点JSON写进Blender文本编辑器，检查工程只内嵌分行的实体/开口元数据，实际运行时顶点保留在网格中。
- 候选 Edge WebGL2 复验29张截图、9组检查通过；覆盖六个大窗面、其他侧面、原粮/四车间接头、俯视/复位、房间进退与切楼、390×844和900×568响应式。使用真实Edge WebGL2 ANGLE SwiftShader软件光栅，不是WebGL桩，也不等于硬件GPU或真机验收；身份/API为隔离合成数据，未使用真实生产账号登录。
- 已发布 `park-geometry-20261211-8c5120af75e5`。完整4794份before/4844份after核验通过，overlay恰51文件；旧资源不覆盖，48父JS逆变换逐字节一致，入口HTML除新CSS/版本引用外不变。布局门禁从原线上chunk的literal AST提取11建筑/12连廊/7河点/1房间/说明，对本地原布局逐项deepEqual，不执行旧chunk业务代码。
- 持共享发布锁备份并原子切换入口：`ddfb8c8b66aa50c3201aa14aaea16203da0af70e3364b32142d80326c5fc745a` → `92dc72904db37b6f1ae10f1fb3b54565172f315ca26f35eebd427a5d19435600`。锁内通过公网站点TLS核验4个入口及全部50份新增静态资源SHA、真实健康database connected及匿名消防权限401，网页/API PID未变。主代理另经SSH独立复核公网站点健康、匿名消防/知识导航401和园区入口SHA。
- 回滚 `/opt/spare-parts/rollback/park-geometry-20261211-8c5120af75e5`；发布暂存已可恢复进入 `/opt/spare-parts/recycle-bin/park-geometry-20261211-8c5120af75e5`。恢复前持同一发布锁、核验现网仍为本次after，有后续发布则停止重合并。旧版本化资源继续保留供旧会话及回滚使用。不重启服务、不改API/DB/上传/私有配置，不执行SQL，不打正式包或APK/小程序，不提交推送Git。
- **公网浏览器最终通过**：4个入口、51份变动文件逐SHA一致，健康connected、真实匿名消防权限401、无mock匿名访问正确跳转登录。线上真实静态另由Edge读取并先验SHA后渲染，29张新截图/9组检查通过，0脚本错误/缺资源；此模型交互复验的身份和API仍为隔离数据，不冒充真实生产登录后权限验收。最初本机Node HTTPS/native curl代理握手失败，改用正常工作的Edge BrowserContext.request传输后全部完成，未放宽TLS或证书校验；服务器独立公网TLS复核也通过。

## 稳定源码

| 内容 | SHA256 |
| --- | --- |
| 网页组件 | `57395ef165bfb436541d4af7110e36f0e91916eb74fb0f21085d90399460e0a3` |
| 共享几何 | `ecc51fb749b781afe627a1403348a0dc3398e856aca0696de0dd84f4de99ea56` |
| 原布局（只读） | `95b138f12a717654d22f35eeb1368eda430db15cc6d50a91734c0dc72130e845` |
| Blender检查工程 | `fb4e5966b5b34cdc36fe4b98265d1232e90ae603f61bf92386f3e0bbbc8cf78a` |

## 关键文件

- [共享几何](<../spare-parts-web-release/src/utils/brewing-park-geometry.mjs>)、[网页组件](<../spare-parts-web-release/src/components/fire/FireParkModel.vue>)、[几何回归](<../spare-parts-web-release/test/brewing-park-geometry.test.mjs>)。
- [最终全量测试日志](<../.local/park-geometry-20261211/final-frontend-tests.log>)、[最终专项日志](<../.local/park-geometry-20261211/park-tests.log>)、[最终源码构建日志](<../.local/park-geometry-20261211/final-build.log>)。
- [原粮转角渲染](<../.local/park-geometry-20261211/blender-grain.png>)、[相对面大窗渲染](<../.local/park-geometry-20261211/blender-facing.png>)、[外侧面渲染](<../.local/park-geometry-20261211/blender-outer.png>)。
- [Blender检查工程](<../.local/park-geometry-20261211/park-geometry-reviewed.blend>)、[Blender测量结果](<../.local/park-geometry-20261211/blender-results.json>)、[保存后重开日志](<../.local/park-geometry-20261211/blender-reopen.log>)。
- [公网SHA及匿名认证报告](<../.local/park-geometry-20261211/online-verification.json>)、[公网静态浏览器报告](<../.local/park-geometry-20261211/online-browser-results.json>)、[线上原粮转角截图](<../.local/park-geometry-20261211/online-browser-park-geometry-20261211-8c5120af75e5/corridor-junction-grain.png>)、[发布结果](<../.local/park-geometry-20261211/published.log>)。

## 精度边界

园区仍为相对坐标外观示意，非实测工程模型。几何无穿插只对本次生成的建筑/连廊构件及所测状态成立，不代表现场尺寸、承载、工艺或消防安全核验。没有新增消防点坐标，没有修改业务数据或权限，没有发布 APK/小程序。
