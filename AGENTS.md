# AGENTS.md · 四渡赤水 Cesium/Vue 交互专题

> 仓库：<https://gitee.com/li-longzhou/sidu-chishui-cesium>
> 当前已完成/未完成与后续路线图：见 [PROJECT_STATUS.md](PROJECT_STATUS.md)。
> 上下文压缩/换设备交接：先读 [HANDOFF.md](HANDOFF.md)。
> 场景旁白与台词时间码：见 [NARRATION.md](NARRATION.md)。
>
> 给后续 agent / 开发者：先读本文件，再读 `README.md`。本项目是**历史战役交互地图**，不是普通 Web 页面；历史准确性、双模式交互和已有视觉规范优先于重构。

## 1. 项目一句话

用 Vue 3 + CesiumJS 在浏览器中还原 1935 年中央红军四渡赤水的行军与战斗过程，提供两套共享同一张地图的模式：

- **战役推演**：4 个阶段、23 个可自由浏览的步骤，是系统的基本盘。
- **场景演示**：15 个 FILE 镜头场景的可交互版本，有镜头、高程夸张、场景说明、数据条、时间轴特效，并接入 FILE 定版 3 分 34 秒旁白（可随时开关），可在顶部切换。

不能把项目改成固定视频，也不能为了场景演示破坏 23 步推演。

## 2. 快速开始

要求 Node.js `^20.19.0 || >=22.12.0`。

```bash
npm install
npm run dev        # Vite 开发服务器，默认 5173
npm run build      # 生成 dist/
npm run preview    # Vite 预览 dist（默认 4173）
```

无 Node 的演示环境可用已构建的 `dist/`：

```bash
py -3 preview.py --port 4199 --no-browser
# 或 python preview.py --port 4199 --no-browser
```

当前本地演示服务：`http://127.0.0.1:4199/`（仅本机）。

公网演示：<https://sidu-chishui-cesium.netlify.app>（Netlify，站点名 `sidu-chishui-cesium`）。

自动部署链路：Gitee `master` → GitHub 镜像 `Ll1z/sidu-chishui-cesium` → GitHub Actions（`.github/workflows/sync-and-deploy.yml`，每 5 分钟检查一次 + 手动 `workflow_dispatch`）→ `npm ci && npm run build` → Netlify CLI 部署 `dist/`。

GitHub Actions 需要两个仓库 Secret：

- `NETLIFY_AUTH_TOKEN`：Netlify 部署令牌。
- `SYNC_TOKEN`：GitHub 令牌，需带 `repo` + `workflow` 权限；用于 checkout 和推送镜像，因为默认 `GITHUB_TOKEN` 不能更新 workflow 文件。

不要提交任何 token；站点 ID 直接写在 workflow 中（非敏感）。当前实测：Gitee push/手动 dispatch 后约 1 分钟内完成同步、构建和部署（GitHub Actions cron 触发时最多再等约 5 分钟）。

### 首次验收清单

1. `npm run build` 无报错。
2. 打开页面 → 点封面“进入战役地图”。
3. 检查 23 个步骤可切换、镜头/路线/侧栏/时间轴正常。
4. 点右上“场景演示”，逐场检查 15 个场景，再退出回推演。
5. 键盘：`空格` 播放/暂停、`←`/`→` 前后、`M` 开关旁白、`Esc` 退出场景。
6. 缩放/旋转地图，确认场景模式仍可交互。

## 3. 技术栈与关键约束

- Vue 3.5 `<script setup>` + Vite 7，原生 CSS。
- 无 Vue Router、无 Pinia、无 TypeScript、无测试框架。
- CesiumJS **1.130.1 以 vendored 形式**放在 `public/vendor/Cesium/`，通过 `index.html` 全局加载，不要改成 npm import。
- 单模块级 `shallowReactive` store：`src/stores/battle-map.js`。
- Cesium 对象不放进深层响应式；大数组/实体用普通对象和 `WeakMap`。
- 数据都是 UTF-8 中文 JSON/GeoJSON；Windows 终端显示乱码不代表文件损坏，编辑时保持 UTF-8。
- 底图默认显示本地**军事地形图**（区域历史底图 + 战役地形图 + `chishui-relief.webp` + 核心区 `fabdem-core.webp`）；天地图现代卫星影像（`img_w`，可选开启）、行政注记 `cva_w` 与省界 `ibo_w` 默认关闭。现代影像是参考底图，不是 1935 年历史影像。

## 4. 目录速查

```text
index.html                 Cesium 全局脚本 + /src/main.js 入口
src/main.js                createApp(App)
src/App.vue                封面/主界面切换；场景模式隐藏侧栏与时间轴
src/components/            地图舞台、步骤卡、场景卡、双播放器、侧栏、章节、封面
src/stores/battle-map.js   唯一 store：加载、阶段、步骤、场景、镜头、自动播放、键盘...
src/cesium/
  viewer.js                 viewer 初始化、底图、相机 frameStep/frameStage
  battle-scene.js          战斗场景核心：路线/面/标记/场景覆盖层/行军线预览
  s07-stage.js             S07 二郎滩微缩沙盘 POC（仅 S07；程序化几何+贴图+动作时间轴）
  route-animation.js       路线箭头动画
  data.js                  campaign 清单与数据加载
  loader.js / terrain.js   资源与地形
  layers.js                图层定义、类别、路线样式
  area-patterns.js         集结地域斜线/交叉线材质
  marker-icons.js          SVG 图标 → canvas 纹理
  tianditu.js              天地图（现代卫星影像默认关闭，注记/界线可选）
public/data/               campaign.json / operations.json / scenes.json / GeoJSON
public/assets/             底图、地形晕渲（chishui-relief/fabdem-core）、图标、旁白音频（audio/）等
public/terrain/            Cesium 地形/瓦片资源；fabdem-core.bin 为 gzip 差分 Int16 核心区高程
public/vendor/Cesium/      1.130.1 运行库
scripts/build_fabdem.py    本地重建 FABDEM 核心区高程与晕渲（需要原始 TIFF，仓库只保留产物）
FILE/                      用户提供的 15 镜脚本/配音/素材说明；不是运行时依赖
README.md                  详细功能与视觉说明
```

`FILE/` 是用户提供的需求/镜头脚本/配音素材源，已按用户要求纳入仓库；运行时仍不读取该目录。修改场景内容时可对照它，但不要把它当成系统运行时依赖。

## 5. 数据模型

### 5.1 `public/data/campaign.json`

总清单：

- `stages[]`：4 个阶段（一渡/二渡/三渡/四渡），指向 `stage-1..4.geojson`。
- `raster[]`：区域底图、战役地形图及其经纬度范围。
- `tianditu`：天地图配置（现代卫星影像/注记/界线默认关闭，按需开启）。
- `operations`：`operations.json`。
- `scenes`：`scenes.json`。
- `shared`：`places.geojson`。
- `river`：`river.geojson`。

### 5.2 `public/data/operations.json`

- 4 个阶段，共 **23 步**（6/5/5/7）。
- 每步字段包括：`id/title/date/type/summary/intent/maneuver/red/blue/outcome/sources`、
  `dates`（匹配 GeoJSON 的 `日期`）、`categories`（本步显示图层）、`camera`、`markers`、
  `phases`、可选 `intentArrow`、`battleArea`、`annotations`、`detailBase`。
- `balance` 是兵力对比；`sources` 是公开史料来源。
- 步骤/日期/部队/战果修改前必须查证公开史料；不要为了画面好看臆造。

### 5.3 `public/data/scenes.json`

15 个场景，每场主要字段：

```json
{
  "id": "S03",
  "title": "青杠坡：葫芦形谷地",
  "stage": 0,
  "step": 2,
  "duration": 13000,
  "camera": { "lon": 106.04, "lat": 28.27, "range": 46000, "pitch": -56, "heading": 0 },
  "exaggeration": 1.3,
  "caption": "...",
  "data": [{ "label": "赤水河", "value": "523 km" }],
  "labels": [{ "text": "青杠坡", "lon": 106.0367, "lat": 28.2623, "color": "#f0b34f", "size": 16 }],
  "lines": [{ "points": [[lon, lat], [lon, lat]], "color": "#e0b14f", "dash": false, "label": "浮桥" }],
  "areas": [{ "lon": 106.04, "lat": 28.262, "radius": 4500, "color": "#e0b14f", "label": "葫芦形谷地" }],
  "categories": ["红军行动方向"],
  "hideRoutes": false,
  "hideMarkers": false,
  "hideAssembly": false,
  "detailBase": true,
  "overview": false,
  "effects": [
    { "at": 3500, "resizeArea": { "id": "pocket", "radius": 3200 } },
    { "at": 5500, "line": { "points": [[...], [...]], "color": "#e08c3f", "dash": true } }
  ]
}
```

- `labels`：`{ text, lon, lat, color, size, offsetX, offsetY, id }`。
- `labels` 之外还有 `symbols`：`{ type: "ferry" | "pass" | "salt" | "day" | "battle" | "crossing", lon, lat, icon?, pulse?, offsetX?, offsetY?, label?, labelOffsetY? }`。
- `lines`：`{ points, color, width, dash, label }`；`areas`：`{ lon, lat, radius, color, label }`。
- 场景图标（渡口脉冲环、黄色隘口三角、浮桥桥体、盐船/昼渡徽记）在 `src/cesium/marker-icons.js` 用 canvas 绘制；渡口脉冲由 billboard 的 `scale`/`color` 回调实现，测试帧率时注意不要无限增加脉冲数量。
- 支持效果：`camera`、`setLabel`、`resizeArea`、`overviewStage`、`label`、`line`、`area`。
- 可选字段：`fov`（场景视场角，默认 60°）、`camera.height`（镜头目标高度，默认 0；S07 沙盘为 1000）、`hidePointLayers`（隐藏地名/渡口图层）。
- S07 POC：`src/cesium/s07-stage.js` 在二郎滩上空搭微缩沙盘（木台/地形/河面/浮桥/木船/码头/村落/松林/红旗/行军队伍/背水箭头）。进入 S07 时 `hideRoutes/hideMarkers/hideAssembly/hidePointLayers` 为 true 且 stage 再隐藏全部普通图层/节点/场景标注/旧河；离开时由下一场的 `applyScene` 或 `exitSceneMode` 恢复。沙盘道具与镜头均为**示意**，不是精确历史建筑/坐标；当前为低模程序化贴图，尚无写实素材。
- `overview:true` 用四阶段全部红军行动/进攻路线做总览（当前 54 条，按阶段分色并逐阶段高亮；未包含国民党军路线，见 `BattleScene.setOverview`）。
- 场景标注会抑制普通地名/路线标签；`setSceneMode(true)` 负责这一点。
- `scenes.json` 顶层 `narration`：`src`、`title`、`source`、`duration`、`enabledByDefault`、`volume`；当前旁白为 `assets/audio/narration-3m34s.mp3`（源 `FILE/配音_3分34秒.mp3`，214.07s）。15 场 `duration` 之和 214s，与音频逐镜对齐；详见 `NARRATION.md`。

### 5.4 历史数据

- `places.geojson`：共享地名/要点，坐标已按公开资料修正。
- `stage-*.geojson`：各阶段路线、区域、战斗要素；`日期` 字段被步骤 `dates` 精确匹配。
- `river.geojson`：赤水河。
- 关键点坐标（已修正，勿随意改）：遵义 `[106.927,27.696]`、青杠坡 `[106.0367,28.2623]`、土城 `[106.0043,28.2667]`、元厚 `[105.9367,28.3674]`、太平渡 `[106.0365,28.142]`、二郎滩 `[106.18,28.15]`、茅台 `[106.3738,27.8604]`、娄山关 `[106.854,28.026]`。

## 6. 运行时架构

### 6.1 Store

`src/stores/battle-map.js` 是唯一状态入口。关键状态：

- 基础：`ready/entered/loadingMap/mapReady/loadProgress/loadPhase/selected/panelOpen/tilted/motion`
- 阶段步骤：`activeIndex/stepIndex/stepPlaying/stepElapsed/stepDuration/stepSpeed`
- 场景：`scenes/sceneMode/sceneFading/sceneIndex/scenePlaying/sceneElapsed/sceneSpeed`、`narrationEnabled/narrationPlaying/narrationAvailable/narrationBlocked`
- 加载数据：`operationStages/sources/balance/features/...`

关键流程：

- `init()`：初始化 viewer、BattleScene、数据、事件、时钟；同步维护 `loadProgress`（0–100）与 `loadPhase`。`loadAssets` 分阶段上报数据/地形/图标进度；`createViewer` 后 78%，瓦片 `tileLoadProgressEvent` 推进到 96%，到 0 或 12s 兜底时 100%。
- `loadStage(index)`：加载阶段要素，按名称/类别/类型去重共享点和阶段点。
- `goStep(index, animated, options)`：按 `dates/categories` 重建路线、节点、相机。
- `loadScene(index, animated, options)`：**无黑屏转场**；先启动 2.8s 相机飞行，约 650ms 后 `applyScene(..., { skipCamera: true })` 换内容。
- `enterSceneMode/exitSceneMode/nextScene/prevScene/seekScene/toggleScenePlay/cycleSceneSpeed`
- `sceneTick`：按 `sceneElapsed` 推进场景，到时长自动下一场；旁白开启时按 `sceneStartMs + sceneElapsed` 对齐音频，偏差超过约 0.35s 自动校准，并同步 `playbackRate`。
- 旁白流程：`setupNarration` 在 `doInit` 创建 `Audio`；`loadScene` 暂停、`applyScene` 从当前场景起点开始；`toggleScenePlay`、`cycleSceneSpeed`、`exitSceneMode`、`back`、`visibilitychange` 都会暂停/恢复/同步；`toggleNarration` 支持按钮与 `M` 键。自动播放被拦截时置 `narrationBlocked=true`、关闭旁白，用户点“开旁白”后在手势内重试。
- 进入场景时保存 `sceneReturn`，退出恢复原来的阶段/步骤。

### 6.2 场景模式 UI

- `App.vue`：`InfoRail` 和 `StageTimeline` 在场景模式隐藏。
- `MapStage.vue`：场景模式显示 `SceneIntro` + `ScenePlayer`，隐藏 `StepIntro` + `OperationPlayer`；没有黑屏遮罩，转场由相机飞行完成。加载遮罩显示 `loadPhase`、进度条和百分比。
- `CoverView.vue`：封面标题/按钮/右下角“AGRS四渡赤水专题”；核心就绪前按钮禁用并显示百分比，封面进度条显示阶段；地图影像未就绪时提示可先进入。
- `SceneIntro.vue`：场景标题/副标题/说明/数据条。
- `ScenePlayer.vue`：上一场/播放/下一场、15 段进度、倍速、旁白开关、退出；支持空格、左右方向键、`M` 开关旁白、Esc。
- `AppHeader.vue`：模式切换、返回封面、全屏。

### 6.3 `BattleScene`

`src/cesium/battle-scene.js` 负责：

- 按类别/日期构建路线、防区带、面、点、标签。
- 路线端点吸附 + Chaikin 平滑 + 法线箭头动画。
- 场景覆盖层 `setSceneOverlays(scene)`：标签/线/面。
- 场景模式 `setSceneMode(true)`：隐藏普通标签。
- 场景总览 `setOverview(stages)`：四阶段全部红军行动/进攻路线（当前 54 条），分阶段颜色 + 逐阶段高亮。
- 场景时间轴效果对应方法：`updateSceneLabel`、`resizeArea`、`focusOverviewStage`。
- 场景符号：`addSceneSymbol` 支持渡口脉冲环、黄色隘口三角、盐船/昼渡徽记等；浮桥桥体通过 `lines[].icon === "bridge"` 在 `addSceneLine` 中生成；纹理见 `marker-icons.js` 的 `sceneIcons()`。
- 行军线逐段生长：
  - `setStep()` 调用 `scheduleReveal()`；两帧后再开始，避免首帧编译/瓦片加载吃掉动画。
  - 最多 **全部红军行动/进攻路线**（不再限 3 条）进入 `previewLines`，用 `PolylineCollection` + `PolylineGlow` 在约 2.4s 内从起点延伸；重点 3 条带前端光点。
  - 场景标注线用 `progressiveCoordinates` 以约 1.2s 生长。
  - 生长期间隐藏路线箭头；步骤模式还会隐藏路线标签，结束后统一恢复。场景模式下普通标签本来就被 `setSceneMode` 隐藏，只保留场景标注。
  - `revealPaused` 由 store 在 `loadingMap`/`sceneFading` 时暂停。
- S07/S09 用 `effects[].camera` 做场景内多镜头；S07 POC 的沙盘由 `s07-stage.js` 在 `applyScene` 显示、`sceneTick` 随 `sceneElapsed` 更新、离开时隐藏；`frameStep` 支持 `camera.height`。不要恢复“所有路线每帧用 Entity CallbackProperty 重建”的旧方案：实测会严重卡顿。

### 6.4 场景转场与镜头

- `frameStep` 支持第 5 个 `duration` 参数；使用 `QUINTIC_IN_OUT` 缓动。场景切换 2.8s，场景内 camera effect 默认 2.2s（数据可覆盖，S07/S09 为 2.0–2.8s），步骤默认 0.9s。
- 切换场景**不盖黑幕**：`loadScene` 先启动相机飞行，约 650ms 后调用 `applyScene(..., { skipCamera: true })` 换内容；`loadStage`/`goStep` 用 `skipCamera` 防止把相机拉回步骤机位。转场期间 `sceneTick` 暂停。
- 场景卡有入场动画；`.scene-fade` 已移除，不要恢复黑屏遮罩。
- 界面隐藏 Cesium 水印条和右下角版权行；署名与第三方许可见 README“许可与来源”。

## 7. 修改规则（重要）

1. **先读 `README.md` 相关章节和本文件**，再动代码。
2. 历史数据优先级最高。日期、地点、部队、战果、路线坐标必须能追溯到公开史料；不确定就不加。
3. 保留双模式：23 步推演 + 15 场景演示。不要为了场景动画重写掉步骤模式。
4. 场景特效可以加，但必须：
   - 不破坏 15 场景的镜头/时长；
   - 不把意图箭头/示意路线写成实际路线；
   - 不在每帧重建整张路网；
   - 动画可在 `loadingMap`/转场/后台时暂停。
5. 新增/修改场景字段时同步更新 `scenes.json`、README 和本文件的字段说明。
6. 修改相机/底图时检查局部地形图范围（100–109°E、23.5–30°N）和区域底图，避免出现矩形边。
7. 修改 `operations.json` 后至少跑一遍 23 步浏览器回归；修改 `scenes.json` 后逐场检查 15 场景。
8. 不要无授权 force push、重写历史或提交 `dist/`、`.tmp/`、`node_modules/`。`FILE/` 是需求源头，已按要求纳入仓库；不要删除或改写，除非用户明确要求。
9. 用户使用中文交流；回复用中文。

## 8. 验证方式

最低要求：

```bash
npm run build
```

浏览器手动/自动化检查：

- 15 场景逐场：标题、镜头、说明、数据条、覆盖层、特效时间点。
- 23 步：每步标记、日期路线、侧栏、相机、播放。
- 退出场景：侧栏/时间轴恢复，阶段/步骤回到进入前。
- 移动端 390×844：场景卡、15 段播放器、头部按钮不溢出。
- 控制台无异常；MapStage 无残留遮罩。

历史数据修改时额外核对：

- 日期与 GeoJSON `日期` 字段一致；
- 路线端点在地名/渡口坐标上；
- 战斗/会议/渡口位置与公开资料一致。

## 9. 已知边界

- 场景旁白已接入 FILE 定版 3 分 34 秒录音，可随时开关；尚未做 SRT 字幕文件、素材卡片、录屏/4:04 成片导出，这些属于 FILE 的后期交付流程，不在交互系统内。
- S14 总览已铺入 54 条红军路线（行动+进攻），未包含国民党军路线；不是全部交战路线全集。
- 所有红军行动/进攻路线都会逐段生长；国民党军、防御阵地等其余路线随相机切换统一更新，以保证性能。
- 路线箭头在行军线生长期间隐藏、生长完成后出现；路线标签在步骤模式同样延后出现；场景标注仍是场景切换时统一出现，不逐字跟随线条。
- 场景标注线（浮桥/佯动/封锁）已做 1.2s 生长；浮桥桥体、盐船/昼渡是 canvas 徽记示意，不是写实素材。渡口脉冲、隘口三角、浮桥/盐船/昼徽记与镜头运动都属于示意表现，不得写成精确历史位置、时间或路线。
- 界面不显示 Cesium 水印条与右下角版权行；MIT/第三方许可与地图数据署名保留在 README“许可与来源”。
- 默认底图是本地**军事地形图**：核心区使用 FABDEM V1-2 生成的高程/晕渲（`public/terrain/fabdem-core.bin` gzip 差分 Int16、`public/assets/fabdem-core.webp`、`public/assets/chishui-relief.webp`），外围沿用原区域/战役地形图；现代卫星影像为可选参考层（天地图，默认关闭）。FABDEM 数据许可独立于代码，发布/商用前核对源许可；浏览器需支持 `DecompressionStream`，服务器按普通二进制提供 `.bin`（不要设置 `Content-Encoding: gzip`）。地形/晕渲只作现代地貌示意，不是 1935 年历史影像。
- S07 POC 已接入（2026-12-17）：`src/cesium/s07-stage.js`，木台/地形/河面/浮桥/木船/码头/村落/松林/红旗/队伍/背水箭头 + 5 段镜头 + 动作时间轴；仅 S07，低模示意、未写实化；进入时隐藏普通图层/步骤节点/场景标注/旧河，离开自动恢复。GLB 模型实验未接入（当前环境模型渲染不可靠），测试资产已清理。
- 场景旁白与场景时长、倍速、暂停、切换、页面可见性联动；自动播放受浏览器策略限制时需用户点一次“开旁白”。旁白文本与分镜以 `FILE/` 为准，详见 `NARRATION.md`；当前没有独立音量条，只有开关。
- 场景效果是“场景内时间轴”，不是视频剪辑时间轴。
- 无自动化测试套件；`.tmp` 下的浏览器测试脚本是本机临时产物，不随仓库分发。
- Gitee 远程仓库：<https://gitee.com/li-longzhou/sidu-chishui-cesium>（`origin`）。
- GitHub 镜像：<https://github.com/Ll1z/sidu-chishui-cesium>（自动部署链路，不手工修改；以 Gitee 为准）。
- Netlify 站点：<https://sidu-chishui-cesium.netlify.app>（CLI 部署，未连接 Netlify Git 集成）。
- 本项目代码采用 MIT License，完整文本见根目录 `LICENSE`；CesiumJS/底图/专题数据的第三方许可见 `README.md`“许可与来源”。

## 10. 当前 Git 基线

- 远程：`origin https://gitee.com/li-longzhou/sidu-chishui-cesium.git`
- 分支：`master`（跟踪 `origin/master`）
- 最近提交：
  - 当前 HEAD：FABDEM 核心区地形接入 + Node 25 构建兼容修复（`git log -1`）
  - `23631ff` 接入 FABDEM 核心区高程与平滑军事地形图
  - `7d3a82d` S07 二郎滩微缩沙盘 POC
  - `5faecc4` 场景演示接入定版旁白并支持随时开关
  - `67131a9` 增加加载进度反馈并更新封面署名
  - `2665c89` 平滑场景转场与行军线逐段生长
- 工作树：应保持干净；`FILE/` 已纳入仓库，不再作为未跟踪目录。
- 推送前先 `git status`，确认不包含 `dist/`、`.tmp/`、`node_modules/`。

## 11. 推荐阅读顺序

1. `AGENTS.md`（本文件）
2. `README.md`：功能、视觉、数据、场景模式
3. `PROJECT_STATUS.md`：当前完成项、已知边界、下一阶段计划
4. `HANDOFF.md`：会话压缩/换设备时的当前状态交接
5. `NARRATION.md`：场景旁白、台词与时间码对齐
6. `src/stores/battle-map.js`：状态与交互主流程
7. `src/cesium/battle-scene.js`：地图表现核心
8. `public/data/operations.json` + `public/data/scenes.json`：内容数据
9. `src/components/ScenePlayer.vue` / `SceneIntro.vue` / `MapStage.vue`：场景 UI
10. `src/cesium/viewer.js`：底图与相机
