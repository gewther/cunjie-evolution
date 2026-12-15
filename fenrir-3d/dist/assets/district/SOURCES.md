# 雨夜街区资源记录

2026-12-13（北京时间）从芬里尔尺度调试站已有资源接入。原始下载时刻未核实。两项均采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。

- [Mint · Cyberpunk City Block](https://mint.gg/free-3d-models/cyberpunk-city-block) 的原始 GLB。city-base.jpg 为内嵌底色图，手机端上传前缩至 1024²。city-block-lod.bin 沿用调试站 Blender 减面版，去底座后按高度归一化并量化坐标、法线、UV。src/district.js 的 addBlocks 用于外围街区。
- [Poly Haven · Asphalt Track](https://polyhaven.com/a/asphalt_track) 的 [1K 原图](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_track/asphalt_track_diff_1k.jpg)，[许可](https://polyhaven.com/license)。asphalt-track.jpg 原样复制，MD5 92e0682878c39430e521cce235ac1f75。src/district.js 的 roadSurface 按 5 米重复采样，提供路面颗粒和凹凸细节。

店面、排水槽、道路标线、屋顶设施与高架护栏均为本项目几何构件。

## 雨港天际线 · 2026-12-14（北京时间）

- `day-harbor.webp` 晴昼港湾。用 OpenAI 图像生成模型为本项目生成的 2172 × 724 全景画，包含港区、山脊和云层。
- `night-harbor.webp` 雨夜港湾。以上述晴昼图为输入，用同一工具生成夜景变体。
- 两张图均为本项目生成内容，无第三方下载链接或 CC0 授权声明。使用 FFmpeg / libwebp 等比缩放至 1728 × 576，质量 89。由 `src/horizon.js` 按场景加载，片元着色器处理边缘衔接、薄雾和云层漂移。
- 楼面贴图在 `src/environment.js` 内由程序绘制。近景行人沿用 [Cesium Man 署名与授权](../crew.txt)，更新了头盔和工装的程序化材质。
