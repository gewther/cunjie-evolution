# 雨夜街区资源记录

2026-12-13（北京时间）从芬里尔尺度调试站已有资源接入。原始下载时刻未核实。两项均采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。

- [Mint · Cyberpunk City Block](https://mint.gg/free-3d-models/cyberpunk-city-block) 的原始 GLB。city-base.jpg 为内嵌底色图，手机端上传前缩至 1024²。city-block-lod.bin 沿用调试站 Blender 减面版，去底座后按高度归一化并量化坐标、法线、UV。src/district.js 的 addBlocks 用于外围街区。
- [Poly Haven · Asphalt Track](https://polyhaven.com/a/asphalt_track) 的 [1K 原图](https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/asphalt_track/asphalt_track_diff_1k.jpg)，[许可](https://polyhaven.com/license)。asphalt-track.jpg 原样复制，MD5 92e0682878c39430e521cce235ac1f75。src/district.js 的 roadSurface 按 5 米重复采样，提供路面颗粒和凹凸细节。

店面、排水槽、道路标线、屋顶设施与高架护栏均为本项目几何构件。
