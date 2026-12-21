# 酿造产线本机预览

从项目根目录用 PowerShell 运行。使用网页项目已安装的依赖、设备模型及本机 Blender 4.5。Blender 路径按本机安装位置调整。

```powershell
node tools/modeling/brewing-line/build.cjs --cell
node .local/brewing-line-v1/cell.mjs
& E:\Blender\blender.exe --background --factory-startup --python-exit-code 1 --python tools/modeling/brewing-line/line.py
node tools/modeling/brewing-line/build.cjs
node --test tools/modeling/brewing-line/test.mjs spare-parts-web-release/test/*park*.test.mjs
```

前两步导出复用的设备单元。第三步重新生成几何、GLB 和可编辑的 Blender 文件，如有手工修改请另存。第四步把模型和交互逻辑打进同一 HTML，同时更新网页 public/models/brewing-line/line.html 和 line.js。网页版使用同源外部脚本，模型内嵌数据经 gzip 压缩，沿用 /models 的会话校验。仅改播放逻辑或界面时可直接运行最后两步。

[查看模型说明及布局假设](../../../output/brewing-line-v1/说明.md)。
