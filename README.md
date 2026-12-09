# 四渡赤水 · Cesium 三维专题工程

这是可直接修改的原生 JavaScript 工程。浏览器直接加载 src/ 下的 ES 模块和本地 CesiumJS 1.130.1 未压缩版本。启动和部署均无需 npm、构建工具、外网底图或 Cesium ion 密钥。

## 本机运行

Windows 安装 Python 3 后，双击“启动演示.cmd”。也可在工程目录运行 `py -3 preview.py`（Linux/macOS 用 `python3 preview.py`）。脚本会打开浏览器并显示本机地址，按 Ctrl+C 停止预览。

通过 HTTP 或 HTTPS 访问，浏览器需支持 WebGL 2。进入专题后选择底部阶段，地图右上角第四个按钮在俯视和倾斜之间切换。鼠标滚轮缩放，左键拖动浏览，按住 Ctrl 并拖动可调整视角。单击地图要素显示详情。行军动画关闭后保留每段路线的末端方向箭头。

## 内网部署

把整个工程复制到 IIS、Nginx 或现有静态站点目录（例如 chishui/），从浏览器访问该目录下的 index.html。Windows 预览脚本仅用于本机开发。启用扩展名限制的服务器需能返回 .js、.css、.json、.geojson、.bin、.wasm 和图像；.js 使用 JavaScript MIME 类型，.geojson 使用 application/geo+json，.wasm 使用 application/wasm，.bin 使用 application/octet-stream。保留 vendor/Cesium 中的 Workers、Assets、Widgets 和 ThirdParty 及其相对路径。平台可把页面地址挂到专题入口。

## 源码导航

| 修改目标 | 文件与入口 |
| --- | --- |
| 初始选章、界面交互、要素详情 | src/app.js。loadStage 合并共享点与当前阶段要素，控制场景和说明栏。 |
| 地球、影像及相机 | src/viewer.js。createViewer 配置 Viewer，frameStage 根据路线与视口确定相机。 |
| 地形与高度采样 | src/terrain.js。读取 terrain/catalog.json 和 Int16 栅格，通过 CustomHeightmapTerrainProvider 提供离线地形。 |
| 地名、路线、地域、点击高亮 | src/battle-scene.js。BattleScene 把 GeoJSON 转为 Cesium Entity，以 CustomDataSource 管理 12 类专题图层。 |
| 箭头速度、间隔、大小 | src/route-animation.js 顶部的 movement。箭头按地理距离沿折线移动，朝向随三维相机和当前线段更新。 |
| 图例、类别和颜色 | src/layers.js。routeStyles、layerLegend 和 featureCategory 对应 GeoJSON 中的 properties.type。 |
| 阶段日期、简介、文件和影像范围 | data/campaign.json。stages 顺序即界面顺序；成对的 == 表示说明文字加粗。 |
| 编辑地理数据 | data/stage-1.geojson 至 stage-4.geojson、data/places.geojson、data/river.geojson。GeoJSON 坐标顺序为经度、纬度。 |
| 编辑版式和图标 | index.html、style.css 和 assets/。 |
| 调试引擎内部 | vendor/Cesium/Cesium.js 为官方 CesiumUnminified 的浏览器脚本，许可与第三方声明在 vendor/。 |

例如，将 src/route-animation.js 里的 metresPerSecond 改为原值的一半，刷新后各阶段的行军箭头会以一半速度播放。修改 data/stage-2.geojson 并刷新，再切换到二渡即可看到数据变化。

## 接入已有球平台

本工程提供独立 Viewer。需要在宿主已有的 Viewer 内渲染时，可复用 src/battle-scene.js 中的 BattleScene、src/route-animation.js 与数据读取模块。宿主将自己的 Viewer、提供 elevation(经度, 纬度) 的地形采样对象、箭头纹理和河流数据传给 BattleScene，再调用 setStage(features) 更新要素。球平台使用的 SuperMap iClient 3D 版本需在宿主环境联调。启动后开发者控制台可用 window.chishuiScene.viewer 检查相机和数据源。

本地影像和专题要素来自天地图长征专题，影像已重采样为等经纬度，以便在 Cesium 地球上正确定位。局部高程来自既有演示的 Mapzen Terrain Tiles 栅格。影像和高程的精细程度受采集范围与原始分辨率限制。
