# 芬里尔 · 雨夜工业街区

![中心街口 2 倍图层预览](evidence/rainworks/center.png)

预览用 Chromium Canvas 依次绘制三层，取景起点为 120、360、1000 px。仅展示背景，未叠加机甲、界面或实时特效。

## 材质登记

两项均来自 Poly Haven，采用 [CC0 1.0](https://polyhaven.com/license)，允许商用、修改与再分发。仅使用 1024² diffuse JPG。游戏包仅含加工后的纹理。

| 来源 | 原文件 | 加工与去向 |
|---|---|---|
| [Asphalt 02](https://polyhaven.com/a/asphalt_02) | [1K JPG](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_02/asphalt_02_diff_1k.jpg) | 灰度归一化，透视压缩，平铺、冷色调色，绘制裂纹与反光，嵌入 city-near.svg |
| [Concrete Wall 004](https://polyhaven.com/a/concrete_wall_004) | [1K JPG](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/concrete_wall_004/concrete_wall_004_diff_1k.jpg) | 提取灰度细节，混入原楼面，开透明街口，叠加残墙、碎石、管线与警示灯，导出 city-mid-rain.webp |

三层均保留 2400 × 240 世界画布。新栅格统一为 WebP。远层在当前可见范围绘制云、塔群、管廊和雾，最大采样范围为 2000 × 0.12 + 400 = 640 px，留出 40 px 余量。扩展镜头前需延长远景。中层加载失败时仍用原 SVG。近层路面从 y=202 开始，标线、路缘和碰撞未移动。

## 运行时

保留 WebGL / Canvas2D 与三趾动作图集。沿用高度投影和降雨，增加五处灯下水面闪光。落地尘雾、石屑和水滴复用最多六个接地印记，按模拟时钟绘制 0.72 秒，低特效和减弱动态下关闭。场景仅表现破损外观，无新增碰撞体。

构建与测试使用 `python tools/build_all.py --from-release`。
