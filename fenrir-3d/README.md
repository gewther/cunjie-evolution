# 寸界 · 芬里尔 3D V34

此目录对应 30 米芬里尔 3D 站点源码提交 `d642b806c5db2d2f1ed1105c585db584f6b2c58f`。原版与 GitHub Pages 工作流保持独立。同步范围包括 52 个站点文件、24 个测试和 4 个资源处理脚本。未包含私人托管配置。

## 运行

在仓库根目录执行 `python -m http.server 8000 --bind 127.0.0.1 --directory fenrir-3d/dist`，使用支持 WebGL 2 的浏览器打开 [游戏](http://127.0.0.1:8000/) 或 [信使视角](http://127.0.0.1:8000/?view=hero)。静态部署时完整保留 dist 内的路径，确保 JS 模块、WASM 与 GLB 通过 HTTP 正确提供。无需安装 npm 依赖。

在「更多」选择力度。数字键 1、2、3 切换轻、中、重踏，空格踩踏，G 横碾，B 后拖。信使模式下按 V 切换人称。

## V34 跃步

进入「驾驶」，按 J 或点「跃步」。松杆原地跳，方向键 W/A/S/D 或摇杆决定跃步方向。方向在下令时锁定，街区边缘会限制位移。先跑再松开方向可观察急停。落地后停留片刻可触发敬礼，短时间连跳后有机会欢呼。继续移动会中断表演。

30 米预设的跃步最远 4.8 米，腾空约 1.08 秒。两脚分别计算地面接触，共用一声落地音。急停动作约 0.64 秒，从收步开始计时，已经迈出的步子会先完成。

## 回归测试

使用 Node.js 24，在本目录以 Bash 执行以下命令。测试包含骨骼、碰撞、切换视角、踩踏及移动输入的逻辑检查。发布前另行检查 WebGL 画面和手机手感。

```bash
for t in tests/*.mjs; do node "$t" || exit 1; done
```

后续修改游戏逻辑请编辑 dist/src。tools 中的脚本用于处理美术资源，运行游戏无需重建模型。bake_surface.py 需要另备未烘焙的源模型。

## 资源

- [街区和沥青](dist/assets/district/SOURCES.md)
- [行人模型及修改说明](dist/assets/crew.txt)
- [Three.js r187](https://github.com/mrdoob/three.js) · [MIT](THREE-LICENSE.txt)
- [Draco 解码器](https://github.com/google/draco) · [Apache 2.0](DRACO-LICENSE.txt)
