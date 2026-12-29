# 雨夜街区资源记录

2026-12-13（北京时间）从芬里尔尺度调试站已有资源接入。原始下载时刻未核实。两项均采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。

- [Mint · Cyberpunk City Block](https://mint.gg/free-3d-models/cyberpunk-city-block) 的原始 GLB。city-base.jpg 为内嵌底色图，手机端上传前缩至 1024²。city-block-lod.bin 沿用调试站 Blender 减面版，去底座后按高度归一化并量化坐标、法线、UV。src/district.js 的 addBlocks 用于外围街区。
- [Poly Haven · Asphalt Track](https://polyhaven.com/a/asphalt_track) 的 [1K 原图](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_track/asphalt_track_diff_1k.jpg)，[许可](https://polyhaven.com/license)。旧版 asphalt-track.jpg 原样保留，MD5 92e0682878c39430e521cce235ac1f75。

店面、排水槽、道路标线、屋顶设施与高架护栏均为本项目几何构件。

## 雨港天际线 · 2026-12-14（北京时间）

- `day-harbor.webp` 晴昼港湾。用 OpenAI 图像生成模型为本项目生成的 2172 × 724 全景画，包含港区、山脊和云层。
- 初版雨夜港湾由同一工具根据晴昼图生成，V72 已更新。两张全景图均由 `src/horizon.js` 加载，片元着色器处理边缘衔接、薄雾和云层漂移。
- 近景行人沿用 [Cesium Man 署名与授权](../crew.txt)，更新了头盔和工装的程序化材质。

## V72 雨夜街区 · 2026-12-29

以下八张贴图均为本项目生成和烘焙的资源。JPEG 尺寸均为 1024 × 1024。

- `facade-night-{color,emissive,rough,normal}.jpg` 共用 8 × 8 开间。底色与亮窗自发光使用 sRGB，粗糙度和切线空间法线使用线性数据。日景及加载回退沿用程序绘制的楼面。
- `street-signs-atlas.jpg` 使用 sRGB，左侧四列为日文竖招，右上为自动售货机，右下为候车亭线路图。
- `asphalt-wet-{color,normal}.jpg` 为无缝湿沥青底色（sRGB）与切线空间法线（线性），按 22 × 26 平铺，叠加在道路标线和积水遮罩上。
- `night-harbor.webp` 更新为 1728 × 576 的雨港夜景，使用 libwebp 质量 89 编码。
