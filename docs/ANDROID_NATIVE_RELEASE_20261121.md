# Android 原生修复 1.9.10-android.29

2026-11-21 18:23 北京时间发布到 App 内更新。打开「我的 → 检查更新」即可覆盖安装。[下载正式 APK](https://czsdsg.cn/app-updates/android/digital-workbench-1.9.10-android.29.apk)

## 改动

- 专业点检使用页面自己的返回按钮，原生壳移除重复工具栏。
- WebView 在文档就绪后加载安卓样式，避免页面刚打开时访问尚未创建的节点。
- 发布 APK 沿用 android.28 的已核验运行时代码基线，合入本次 MainActivity 修复，版本号升为 29。

## 核验

- 正式签名构建和 Lint 通过，0 个错误、3 个警告。签名证书与线上 android.28 完全一致。包名 cn.digitalworkbench.mobile，最低 Android API 26，正式包大小 1,957,446 字节。
- Android 15 隔离模拟器 259 项和 Android 脚本 8 项通过。android.28 的实际更新器用隔离输运读入新版清单和正式 APK，完成真实签名、大小与哈希校验。通过 Android 安装管理器从 .28 覆盖安装到 .29，保留首次安装时间、测试文件和设置。新版检查返回已是最新版。专业点检、维修和库存分别核对原生工具栏。 [旧版更新提示](validation/20261121/android-native-release/28-update-ready.png) · [升级后](validation/20261121/android-native-release/29-latest.png)
- 公网 HTTPS 读回 APK、更新清单、SHA256 文件，逐字节匹配。上一版 APK、应用下载页和服务健康检查通过。 [发布核验](validation/20261121/android-native-release/result.json) · [本地 SHA256](../android-app/releases/1.9.10-android.29/SHA256SUMS.txt)
- 覆盖安装和原生功能使用模拟器，现场手机尚未验收。

## 恢复

服务器 /opt/spare-parts/rollback/android-native-release-20261121 保留上一版清单、校验和恢复说明。必要时可恢复更新渠道指向先前版本。已装 .29 的设备后续修复需使用高于 29 的版本号。
