# 四渡赤水 · Cesium + Vue 3 三维专题

「四渡赤水」三维战役地图专题的 Vue 3 重构版：在三维地球上按四个历史阶段展示 1935 年 1—3 月中央红军的行军路线、战斗地域与敌我态势，并在每个阶段内提供按史实分步的战役推演。CesiumJS、本地专题影像与地形数据随工程分发；全球影像、行政区划标注和省级界线通过天地图在线服务加载，需要网络和有效 token。Node.js 只用于开发与构建。

> 原「原生 JavaScript + 直接加载 vendor/Cesium」版本保存在 Git 初始提交中，可随时检出对照。

## 技术栈

| 层 | 选型 |
| --- | --- |
| 视图 | Vue 3.5（`<script setup>` 组合式 API） |
| 构建 | Vite 7 |
| 三维引擎 | CesiumJS 1.130.1（未压缩 UMD，`public/vendor/Cesium`） |
| 全球底图 | 天地图 WMTS（`img` / `cva` / `ibo`，运行时联网） |
| 状态 | 模块级 `shallowReactive` store（`src/stores/battle-map.js`），未引入 Pinia |
| 路由 | 无。单页专题，封面/主界面用 `v-if` 切换 |
| 样式 | 原生 CSS（`src/styles/main.css`），未引入 UI 框架 |

## 快速开始

要求 Node.js `^20.19.0 || >=22.12.0`（Vite 7 的要求）。

```bash
npm install       # 仅首次，需要网络
npm run dev       # 开发服务器 http://127.0.0.1:5173/
npm run build     # 产物在 dist/
npm run preview   # 预览 dist，http://127.0.0.1:4173/
```

Windows 下也可以双击 `启动演示.cmd`：它用 Python 3 启动 `preview.py`，服务 `dist/` 目录，不依赖 Node.js。首次使用需先 `npm install && npm run build`。

构建产物不需要 npm 或构建工具；本地专题影像、地形和 GeoJSON 可离线使用，天地图全球底图与标注需要联网。部署时只复制 `dist/`。

## 相机操作

Cesium 默认鼠标操作在本工程中保留：

| 操作 | 行为 |
| --- | --- |
| 左键拖动 | 旋转视角 |
| 右键拖动 | 缩放 |
| 滚轮 | 缩放 |
| 中键拖动 | 倾斜/俯仰 |
| `Ctrl` + 左键或右键拖动 | 倾斜/俯仰（中键的替代操作） |
| `Shift` + 左键拖动 | 自由环视 |

正俯视时相机 pitch 约 -89.9°，中键**向下**拖会被 Cesium 的 -90° 限位挡住，**向上**拖即可开始倾斜；也可以点右上角 `◩` 直接切换到倾斜视角。

## 分步战役推演

四个阶段共 **23 个步骤**（一渡 6、二渡 5、三渡 5、四渡 7），数据在 `public/data/operations.json`：

- 每个步骤用 `dates` 精确匹配 GeoJSON 要素的 `日期` 字段；已校验四个阶段的所有路线日期都有归属，没有遗漏。
- 每一步还可以用 `categories` 只显示需要强调的图层（例如“威逼贵阳”只显示红军行动与敌军调动），避免无关路线干扰。
- 每个步骤有独立的 `camera` 参数（中心、距离、俯仰、航向），切换步骤时相机平滑飞行；`◩` 在当前步骤的俯视/倾斜之间切换，`⌖` 回到当前步骤。
- 底部“战役推演”控制台支持：上一步、播放/暂停、下一步、点击分段跳转、1×/1.5×/2× 倍速。
- 键盘：`空格` 播放/暂停，`←` / `→` 上一步/下一步。
- 右侧栏显示当前步骤的**战略意图、战术动作、红军/国民党军参战部队、战术要点、战果**，并附“史料依据”；下方可展开本渡全部步骤。

推演遵循“史实优先”原则：步骤日期、地点、部队番号和战果参考中国军网、人民网等公开史料；**路线坐标沿用工程原有 GeoJSON**，按历史日期分步显示，不臆造新的部队或路线。详细来源见文末“史实依据”。

## 视觉与资源呈现

第二轮升级重点解决“资源朴素、效果一般”：

- **底图色彩分级**：天地图与本地影像降低饱和度、略降亮度、提高对比度，让红色/蓝色战役路线成为视觉主体，同时保留卫星影像细节。
- **路线光晕**：当前步骤的红军/国民党军行动线增加宽幅半透明光晕，箭头仍沿路线移动；防御线保持虚线细线。
- **战役节点**：新增战斗、渡口、决策、目标四类 SVG 图标，预渲染为 canvas 纹理，避免部分浏览器直接加载无尺寸 SVG 出现黑块；节点下方按当前步骤显示日期/行动短注（如青杠坡“1/28 拂晓”、皎平渡“5/3—9 渡江”），不会把其他步骤的时间标到当前画面。
- **兵力对比**：侧栏用红色/蓝色比例条展示约 3 万余人对约 40 万人，数字为公开史料中的约数。
- **路线与箭头**：当前步骤行动线加宽幅半透明光晕，箭头图标放大到 21px；防御线仍保持细虚线，避免主次不分。
- **加载优化**：`index.html` 对天地图 `t0..t7` 做 preconnect/dns-prefetch；进入专题时显示影像加载遮罩，底图就绪后淡出。
- **类型化 UI**：每一步标注“决策 / 机动 / 战斗 / 渡河 / 追击 / 谋略 / 结局”，步骤卡、进度分段和步骤列表用不同色系区分。
- **信息层次**：步骤卡显示标题、日期、地点、摘要和战略意图；侧栏用“战略意图 / 战术动作 / 参战部队 / 战果”分层展示。
- **加载体验**：进入专题时显示“战场影像加载中”遮罩，底图就绪后淡出；高分屏继续按设备像素比渲染（最高 2x）。
- **地图边框**：地图内圈加细金线边框，配合暗角，形成作战图版式。

## 全球底图与行政区划标注

三维地球的影像图层自下而上为：

1. 纯色全球底图（避免 Cesium 边缘拉伸）
2. 本地长征专题影像（离线 / 关闭天地图时的回退）
3. 天地图全球影像 `img_w`（在线时覆盖本地影像）
4. 天地图省级以上境界 `ibo_w`
5. 天地图行政区划注记 `cva_w`

天地图这套 WMTS 影像、注记和境界的有效瓦片最高到 18 级，19 级会返回占位图或空白，所以不再继续增加层级。拉近后发虚的主要原因是原先两张单张本地影像盖在最高层；现在它们作为底层回退，在线时不再遮挡天地图。Viewer 也改为按设备像素比渲染（最高 2x），高分屏下底图和注记会更清晰。关闭“天地图影像”可以查看本地回退影像。

配置位于 `public/data/campaign.json` 的 `tianditu` 节点，当前 token 已写入：

```json
"tianditu": {
  "token": "<天地图 token>",
  "imageryLayer": "img",
  "labelLayer": "cva",
  "boundaryLayer": "ibo",
  "minimumLevel": 1,
  "maximumLevel": 18
}
```

更换 token 或图层只需要改这里：开发模式刷新即可，部署版需要重新 `npm run build`。侧栏“地图图层”顶部提供三个开关：

- **天地图影像**：全球卫星影像
- **行政区划标注**：天地图矢量中文注记（行政区划、地名，高缩放级别也会带道路编号等）
- **省级界线**：省级以上行政境界线

如果觉得天地图注记与专题地名重复，可关闭“行政区划标注”。内网无外网时，这三个图层会加载失败，但本地战役影像、地形和专题要素仍正常显示。

注意：三个图层依赖 `t0..t7.tianditu.gov.cn`，token 会随 `dist/data/campaign.json` 一起发布，请按天地图控制台的域名、配额和服务条款使用。

## 目录结构

```text
index.html                 Vite 入口
vite.config.js             base './'、assetsDir 'static'
src/
  main.js                  先加载 Cesium，再挂载 Vue
  App.vue                  页面骨架、封面/主界面、错误提示
  components/
    CoverView.vue          封面
    AppHeader.vue          标题栏、返回、全屏
    MapStage.vue           地图容器、指北针、地图工具、移动端面板按钮
    StepIntro.vue          当前步骤标题/日期/摘要卡
    OperationPlayer.vue    推演播放、步骤跳转、倍速控制台
    InfoRail.vue           阶段说明、当前步骤、要素详情、行军动画、图层图例
    StageTimeline.vue      底部四阶段时间轴
  stores/
    battle-map.js          唯一场景的状态与动作
  cesium/
    loader.js              动态加载 public/vendor 的 Cesium
    assets.js              以 document.baseURI 解析静态资源
    data.js                读取 campaign.json 与各阶段 GeoJSON
    terrain.js             本地 Int16 高程栅格 + CustomHeightmapTerrainProvider
    viewer.js              Viewer 配置、影像、相机取景
    tianditu.js            天地图 WMTS 全球影像、行政区划注记、省级界线
    battle-scene.js        GeoJSON → Cesium Entity，12 类图层、步骤路线重建、战役节点
    route-animation.js     行军箭头动画
    marker-icons.js        战役节点 SVG 预渲染为 canvas 纹理
    layers.js              图层分类、配色、图例
  styles/
    main.css               全局样式（沿用原设计）
  utils/
    step-types.js          步骤类型 → 颜色/样式映射
public/
  data/                    专题数据（campaign.json、operations.json、4 个阶段、地名、赤水河）
  terrain/                 本地高程栅格与 catalog.json
  assets/                  影像、图例、箭头、战役节点图标、封面
  vendor/Cesium/           CesiumJS 发行版及许可
preview.py                 零依赖静态预览脚本（服务 dist）
启动演示.cmd               Windows 一键预览
```

`public/` 下的内容会原样复制到 `dist/` 根目录，因此运行时路径与旧版一致（`data/...`、`assets/...`、`vendor/...`）。

## 架构说明

1. **Cesium 先于 Vue**：`src/main.js` 先调用 `loadCesium()`（`src/cesium/loader.js`）注入 `Widgets/widgets.css` 与 `Cesium.js`，成功后再动态 `import('./App.vue')`。这样所有 `src/cesium/*` 模块在求值时都能拿到 `window.Cesium`，同时 Cesium 不进入 Vite 的模块图，Workers/Assets 仍按 `CESIUM_BASE_URL` 从 `public/vendor/Cesium/` 原样加载。
2. **状态与引擎分离**：`battle-map.js` 用 `shallowReactive` 保存 `viewer`、`battle`、阶段索引、图层可见性、选中要素等；Cesium 原生对象只放在顶层，避免被 Vue 深度代理。组件只读 `state` 并调用 `enter / goStage / toggleLayer / ...` 等动作。
3. **资源路径**：`assetUrl()` 以 `document.baseURI` 为基准；`vite.config.js` 的 `base: './'` 与 `build.assetsDir: 'static'` 保证构建产物可放在任意子目录，且不与 `public/assets` 重名。
4. **宿主入口**：初始化完成后保留 `window.chishuiScene = { viewer, battle, loadStage, goStep, state, basemap }`，方便在控制台检查或由宿主平台调用；`goStep(index)` 可直接切换推演步骤，`basemap` 中包含天地图影像、注记和界线图层对象。

## 从原生版迁移的对应关系

| 原文件 | 新位置 |
| --- | --- |
| `src/app.js` | `src/App.vue` + `src/components/*` + `src/stores/battle-map.js` |
| `src/data.js` | `src/cesium/data.js` |
| `src/terrain.js` | `src/cesium/terrain.js` |
| `src/viewer.js` | `src/cesium/viewer.js` |
| `src/battle-scene.js` | `src/cesium/battle-scene.js` |
| `src/route-animation.js` | `src/cesium/route-animation.js` |
| `src/layers.js` | `src/cesium/layers.js` |
| `src/check-protocol.js` | `src/main.js` 中的 `file:` 协议检查 |
| `index.html` | `index.html` + 各 Vue 组件模板 |
| `style.css` | `src/styles/main.css` |
| `assets/ data/ terrain/ vendor/` | `public/assets`、`public/data`、`public/terrain`、`public/vendor` |
| `preview.py` | 改为服务 `dist/`，MIME 更完整 |

## 修改指引

| 修改目标 | 文件 |
| --- | --- |
| 初始选章、封面、整体交互 | `src/App.vue`、`src/stores/battle-map.js` |
| 阶段标题、日期、简介、影像范围、天地图配置 | `public/data/campaign.json` |
| 分步推演步骤、相机、节点、史料 | `public/data/operations.json` |
| 推演控制台/步骤卡 | `src/components/OperationPlayer.vue`、`StepIntro.vue` |
| 步骤状态、播放时钟、相机驱动 | `src/stores/battle-map.js`、`src/cesium/viewer.js` |
| 路线按步骤重建、战役节点 | `src/cesium/battle-scene.js`、`src/cesium/route-animation.js` |
| 地图色调、路线光晕、加载遮罩 | `src/cesium/viewer.js`、`src/cesium/battle-scene.js`、`src/styles/main.css` |
| 步骤类型颜色/标签 | `src/utils/step-types.js`、`src/components/StepIntro.vue` |
| 全球底图、行政区划注记、省级界线 | `src/cesium/tianditu.js`、`public/data/campaign.json` |
| 行军路线、地名、河流 | `public/data/stage-1.geojson` 至 `stage-4.geojson`、`places.geojson`、`river.geojson` |
| 箭头速度、间隔、大小 | `src/cesium/route-animation.js` 顶部的 `movement` |
| 路线/图例颜色和分类 | `src/cesium/layers.js` |
| 相机取景、影像叠加 | `src/cesium/viewer.js` |
| 地形与高度采样 | `src/cesium/terrain.js`、`public/terrain/catalog.json` |
| 界面与响应式布局 | `src/components/*`、`src/styles/main.css` |
| Cesium 版本 | 替换 `public/vendor/Cesium/` 整目录（保留 Workers、Assets、Widgets、ThirdParty 相对结构） |

例如把 `movement.metresPerSecond` 改为原值的一半，刷新后各阶段行军箭头以一半速度播放；修改 `public/data/stage-2.geojson` 后刷新并切到二渡即可看到变化。

## 数据与资源

- **阶段**：一渡 1 月 29 日、二渡 2 月 18—21 日、三渡 3 月 16—17 日、四渡 3 月 21—22 日；`campaign.json` 的 `stages` 顺序即界面顺序，描述中成对的 `==` 表示加粗。
- **分步推演**：`operations.json` 定义 4 个阶段、23 个步骤、5 条公开史料来源；步骤 `dates` 与 GeoJSON 的 `日期` 一一对应，`categories` 控制本步显示的图层，`camera` 控制观察中心与俯仰，`type/intent/maneuver/red/blue` 供界面分层展示，`balance` 提供兵力对比。
- **节点注记**：每个步骤的 `markers[].note` 为该步骤专属的时间/行动提示，避免跨步骤复用错误日期。
- **要素**：6 个 GeoJSON 共 539 个 Feature；阶段数据由 ArcGIS 导出，坐标系 `EPSG:4490`，坐标顺序为经度、纬度。
- **战役节点**：`public/assets/战役-战斗.svg`、`战役-渡口.svg`、`战役-决策.svg`、`战役-目标.svg`，在步骤中按地名点落到地图上；鲁班场使用公开地名坐标补充。
- **地形**：1 个 2000×1540 的区域网格 + 6 个 300×260 的渡口/关隘局部网格（土城、元厚、太平、二郎、茅台、娄山关）。
- **专题图层**：12 类——红军/国民党军的行动、进攻、撤退、防御、集结，加歼灭地区、渡口与关隘、地名、赤水河。
- **全球底图与标注**：天地图 WMTS 的 `img_w`（全球影像）、`cva_w`（矢量中文注记，含行政区划和地名）、`ibo_w`（省级以上境界线）；token 与图层名在 `campaign.json` 的 `tianditu` 节点，需要外网。
- **本地影像**：`区域影像.jpg`、`战区影像.jpg`，按 `campaign.json` 中的经纬度范围贴到三维地球，覆盖战役区域且可离线使用；影像来自天地图长征专题。
- **高程**：来自既有演示的 Mapzen Terrain Tiles 栅格。

## 部署

1. 运行 `npm run build`，得到 `dist/`。
2. 将 `dist/` 内的全部文件复制到 IIS、Nginx 或静态站点目录（例如 `chishui/`）。
3. 确保以下扩展名可访问：`.js`（`text/javascript`）、`.css`、`.json`、`.geojson`（`application/geo+json`）、`.wasm`（`application/wasm`）、`.bin`（`application/octet-stream`）及图片。
4. 不要只复制 `index.html`：`static/`、`data/`、`assets/`、`terrain/`、`vendor/` 必须一起部署，并保持相对位置。
5. 页面通过 `index.html` 或带尾斜杠的目录地址访问（例如 `.../chishui/`），以兼容 `base: './'` 的相对路径。
6. 浏览器需要能访问 `t0..t7.tianditu.gov.cn` 才能显示天地图全球底图与标注；内网无外网时可在 `campaign.json` 中清空 token（只显示本地专题影像），或保留配置并关闭侧栏三个底图开关。

本地验证构建产物：

```bash
npm run preview        # Vite 预览
# 或
py -3 preview.py       # 零依赖 Python 预览，服务 dist/
```

## 嵌入已有球平台

`window.chishuiScene` 暴露 `viewer`、`battle`、`loadStage`、`goStep`、`basemap` 和响应式 `state`。如需在宿主已有的 Cesium Viewer 内渲染，可复用 `src/cesium/battle-scene.js` 的 `BattleScene`、`src/cesium/route-animation.js` 与 `src/cesium/data.js`，由宿主传入自己的 `viewer`、`elevation(经度, 纬度)`、箭头纹理和河流数据，再调用 `setStage(features)` 与 `setStep(activeDates)`。球平台若使用 SuperMap iClient 3D，需在宿主环境联调。

注意：`src/cesium/*` 依赖全局 `Cesium`。接入宿主时，确保在模块求值前已经加载 CesiumJS，或把 `const C = window.Cesium` 改为宿主注入。

## 开发约定

- 不要把 `viewer`、`battle`、Entity 等 Cesium 对象放进 `reactive()`；`shallowReactive` 只代理顶层字段。
- 数据加载、场景创建都集中在 `src/stores/battle-map.js`；组件不直接操作 Cesium。
- 推演步骤在 `public/data/operations.json`：步骤的 `dates` 必须与 GeoJSON 要素的 `日期` 字段一致；`categories` 控制本步显示的路线类别，`type`、`intent`、`maneuver`、`red`、`blue` 用于步骤卡和侧栏分层展示。新增或调整路线日期后要同步步骤，否则该路线不会出现在推演中。
- `npm run build` 会先清空 `dist/`（`prebuild`），避免残留旧哈希文件。
- 项目当前没有单元测试；UI 变更后请至少运行 `npm run build`，并在浏览器中检查封面、进入专题、切阶段、逐步播放、倍速/键盘、点选要素、图层开关和移动端面板。

## 史实依据

推演文本、日期、地点、部队番号和战果主要参考以下公开史料：

- [中国军网：四渡赤水 神来之笔](http://www.81.cn/zt/2026nzt/czsl90zn/sdcs/wz_253173/16483378.html)
- [中国军网：四渡赤水战役（1935年）](http://www.81.mil.cn/2018byzt/2018-07/31/content_9238267.htm)
- [人民网：第八章 四渡赤水（上）](http://dangshi.people.com.cn/n1/2016/0814/c406330-28634764.html)
- [人民网：第九章 四渡赤水（下）](http://dangshi.people.com.cn/gb/n1/2016/0814/c406330-28634785.html)
- [人民网：娄山关大捷](http://dangshi.people.com.cn/BIG5/n1/2019/0712/c85037-31230667.html)

边界说明：本工程的路线几何沿用原有 GeoJSON 数据，只按史料日期做分步显示和相机组织，没有重新测绘或虚构行军路线；步骤中的具体日期与战果以史料为准。若需要进一步把路线坐标校正到某一版权威战役图，应在现有数据基础上逐段核对后替换，而不是凭示意重绘。

## 许可与来源

CesiumJS 以 Apache 2.0 许可分发，许可与第三方声明见 `public/vendor/Cesium-LICENSE.md`、`public/vendor/ThirdParty.json`。本地影像与专题数据来自天地图长征专题；全球影像、行政区划注记和省级境界来自天地图 WMTS，需遵守天地图服务条款与配额；高程来自 Mapzen Terrain Tiles。使用与再分发请遵循各自来源的要求。
