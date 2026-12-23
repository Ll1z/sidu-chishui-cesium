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
- **场景演示**：15 个 FILE 镜头场景的可交互版本，有镜头、高程夸张、场景说明、数据条、时间轴特效，并接入 3 分 34 秒旁白（可随时开关；当前为按现有字幕与节奏重配的 AI 纪录片男声，原 FILE 定版录音保留作回退），可在顶部切换。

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
- 默认使用本地军事地形图，可选天地图现代卫星影像（`img_w`）；行政注记 `cva_w` 与省界 `ibo_w` 默认关闭。关闭卫星后回退本地历史地貌栅格；现代影像是参考底图，不是 1935 年历史影像。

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
  route-animation.js       路线箭头动画
  march-overlay.js         屏幕空间行军箭头覆盖层（按原始路线方向绘制）
  unit-art.js              行军部队插画/番号徽章：unitIds()、UnitArt、placeUnits()
  tactical-overlay.js      S03/S04/S09/S13 贴地战术特写（TacticalOverlay：show/hide/update）
  director.js              导演镜头：cues/shots 时间码与 directShot 取景
  river-table.js           S07 二郎滩渡河微缩沙盘（S07Stage：show/hide/update/dispose）
  boats.js                 S07 沙盘载货木船（assets/naval/fishboat-*.glb）、码头物资等
  data.js                  campaign 清单与数据加载
  loader.js / terrain.js   资源与地形
  layers.js                图层定义、类别、路线样式
  area-patterns.js         集结地域斜线/交叉线材质
  marker-icons.js          SVG 图标 → canvas 纹理
  tianditu.js              天地图（现代卫星影像默认关闭，注记/界线可选）
public/data/               campaign.json / operations.json / scenes.json / GeoJSON
public/assets/             底图、FABDEM 晕渲、图标、m2.glb、soldier-1935.glb、naval/*.glb、insignia/*.png、旁白音频（audio/）等
public/terrain/            Cesium 地形/瓦片资源；fabdem-core.bin 与 extent-N*E*.bin 为 gzip 差分 Int16 高程
public/vendor/Cesium/      1.130.1 运行库
scripts/                   build_fabdem.py / build_extent.py / fabdem_style.py / build_m2.py（本地重建脚本）
FILE/                      用户提供的 15 镜脚本/配音/素材说明；不是运行时依赖
README.md                  详细功能与视觉说明
```

`FILE/` 是用户提供的需求/镜头脚本/配音素材源，已按用户要求纳入仓库；运行时仍不读取该目录。修改场景内容时可对照它，但不要把它当成系统运行时依赖。

## 5. 数据模型

### 5.1 `public/data/campaign.json`

总清单：

- `stages[]`：4 个阶段（一渡/二渡/三渡/四渡），指向 `stage-1..4.geojson`。
- `raster[]`：区域底图、战役地形图、`chishui-relief.webp` 及其经纬度范围。detailBase 只切换第二层，其余层始终保留；核心区与外围 FABDEM 晕渲由 `terrain.relief` 追加（`catalog.json` 中带 `relief` 的条目）。
- `tianditu`：天地图配置（现代卫星影像默认关闭，注记/界线默认关闭）。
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
- 定版观影字段：`chapter`、`place`、`heading` 用于左上角片头（SceneIntro）；`cues` 为 `[{ at, text, camera? }]`，`text` 是随 `sceneElapsed` 切换的时间码字幕，可选 `camera` 驱动导演镜头。`shots` 为 `[{ at, camera }]`，存在时优先于 `cues[].camera`（当前仅 S07）。当前 15 场的镜头全部来自 `cues`/`shots`，不再由 `effects[].camera` 驱动。
- `tactical-overlay.js` 为 S03/S04（青杠坡）、S09（娄山关）、S13（鸭溪—白腊坎）提供贴地战术特写：本地 DEM 等高线、山脊/谷地约束、伏击与交火扇区、封锁线/突破缺口、立体棋子与兵模。`TacticalOverlay.show(scene)` 按场景选择，`update(sceneElapsed, scene)` 推进，切到其它场景或退出时 `hide()`；全部为示意表现，不是实测阵位。
- 新版场景字段：`routes`（本场专用示意路线）、`dates`（覆盖步骤日期过滤）、`marchDelay`（延迟行军插画入场，ms）、`hidePieces`（隐藏通用行军棋子）、`orbit`（`degrees / pitchDelta / rangeScale` 的缓慢环绕镜头）、`mood`（`day` 默认 / `dawn` / `night` 场景氛围；当前 S05 dawn，S09/S12 night）。`effects[].route` 可追加本场路线。`director.js` 的逐帧镜头按与上一 cue 的间隔（65%，最长 3.2 秒）过渡；`loadScene` 通过 `sceneBridge` 从上一场当前 pose 接续（通常 1.2 秒，涉及 S07 时 0.75 秒），连续重点场景可携带 `ghosts` 路线残影。
- 支持效果：`setLabel`、`resizeArea`、`overviewStage`、`label`、`line`、`area`（`camera` 已从场景效果迁移到 cues/shots）。
- S07 沙盘：`src/cesium/river-table.js` 的 `S07Stage` 挂在 `battle.table`（仅 S07 显示，切场/退出/销毁时隐藏或释放）；`boats.js` 放入 4 艘 `assets/naval/fishboat-*.glb` 和码头物资；浮桥使用 4 段 `assets/naval/sf40-pontoon.glb`；`buildSoldiers` 异步加载 `assets/soldier-1935.glb` 的 8 名带 March 骨骼动画的行军士兵（`dispose` 时移除模型 primitive）；`public/assets/m2.glb` 为沙盘内的轻量模型。全部道具为示意，并非精确历史建筑/装备阵位。
- `overview:true` 用四阶段全部红军行动/进攻路线做总览（当前 54 条，按阶段分色并逐阶段高亮；未包含国民党军路线，见 `BattleScene.setOverview`）。
- 场景标注会抑制普通地名/路线标签；`setSceneMode(true)` 负责这一点。
- `scenes.json` 顶层 `narration`：`src`、`title`、`source`、`duration`、`enabledByDefault`、`volume`；当前运行旁白为 `assets/audio/narration-3m34s-deep.mp3`（2026-12-23 AI 重配，云健声线，近似《伟大的卫国战争》解说风格，**非谢猛原声**；214.07s）；旧版 `assets/audio/narration-3m34s.mp3`（源 `FILE/配音_3分34秒.mp3`）保留作回退。15 场 `duration` 之和 214s，与音频逐镜对齐；详见 `NARRATION.md`。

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
- 场景：`scenes/sceneMode/manualCamera/sceneIndex/scenePlaying/sceneElapsed/sceneSpeed`、`narrationEnabled/narrationPlaying/narrationAvailable/narrationBlocked`
- 加载数据：`operationStages/sources/balance/features/...`

关键流程：

- `init()`：初始化 viewer、BattleScene、数据、事件、时钟；同步维护 `loadProgress`（0–100）与 `loadPhase`。`loadAssets` 分阶段上报数据/地形/图标进度；`createViewer` 后 78%，瓦片 `tileLoadProgressEvent` 推进到 96%，到 0 或 12s 兜底时 100%。
- `loadStage(index)`：加载阶段要素，按名称/类别/类型去重共享点和阶段点。
- `goStep(index, animated, options)`：按 `dates/categories` 重建路线、节点、相机。
- `loadScene(index, animated, options)`：取消相机飞行、重置 `manualCamera`，立即 `applyScene(next, options)`，由导演镜头按 0ms 机位直接取景。连续自动连播时传 `{ keepPlaying: true, continuous: true }`，旁白不打断；手动切场会停止旁白后重新按场景起点对齐。
- `enterSceneMode/exitSceneMode/nextScene/prevScene/seekScene/toggleScenePlay/cycleSceneSpeed`
- `sceneTick`：按 `sceneElapsed` 推进场景，到时长自动下一场；非 `manualCamera` 时用 `directShot(viewer, battle, scene, sceneElapsed)` 更新导演镜头；旁白开启时按 `sceneStartMs + sceneElapsed` 对齐音频，偏差超过约 0.35s 自动校准，并同步 `playbackRate`。
- 旁白流程：`setupNarration` 在 `doInit` 创建 `Audio`；手动 `loadScene` 停止旁白，`applyScene` 从当前场景起点开始；`toggleScenePlay`、`cycleSceneSpeed`、`exitSceneMode`、`back`、`visibilitychange` 都会暂停/恢复/同步；`toggleNarration` 支持按钮与 `M` 键。自动播放被拦截时置 `narrationBlocked=true`、关闭旁白，用户点“开旁白”后在手势内重试。
- 进入场景时保存 `sceneReturn`，退出恢复原来的阶段/步骤。

### 6.2 场景模式 UI

- `App.vue`：`InfoRail` 和 `StageTimeline` 在场景模式隐藏。
- `MapStage.vue`：场景模式显示 `SceneIntro` + `ScenePlayer`，隐藏 `StepIntro` + `OperationPlayer`；⌖ 按钮在场景模式为“恢复导演镜头”，倾斜按钮仅在推演模式显示。加载遮罩显示 `loadPhase`、进度条和百分比。
- `CoverView.vue`：封面有「观看演示 03:34」（`watch` → `enter(); enterSceneMode(0)`）和「自由推演」两个按钮；核心就绪前禁用并显示百分比，底部保留加载进度条。
- `SceneIntro.vue`：定版观影覆盖层 `.film-overlay`——`chapter/place/heading` 片头、数据条、`cues` 字幕（按 `sceneElapsed` 取当前条）、S10 浮桥进度示意；`manualCamera` 时显示「返回导演镜头」按钮。
- `ScenePlayer.vue`：上一场/播放/下一场、按场景时长加权的 15 段进度、已播/总时间码、倍速、旁白开关、退出；支持空格、左右方向键、`M` 开关旁白、Esc。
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
  - 最多 **全部红军行动/进攻路线**（不再限 3 条）进入 `previewLines`，用 `PolylineCollection` + `PolylineGlow` 在约 2.4s 内从起点延伸；红军进攻线及长度前三的路线带前端方向箭头。生长结束后移除预览，按屏幕弧长布置正式箭头，镜头变化时更新投影缓存。
  - 场景标注线用 `progressiveCoordinates` 以约 1.2s 生长。
  - 生长期间隐藏路线箭头；步骤模式还会隐藏路线标签，结束后统一恢复。场景模式下普通标签本来就被 `setSceneMode` 隐藏，只保留场景标注。
  - `revealPaused` 由 store 在 `loadingMap`、页面隐藏或场景暂停时置位；`battle.animation.paused` 同步暂停。
- 场景内多镜头由 `director.js` 读取 `cues[].camera`（一般场景）或 `shots[]`（S07）；`effects` 仍负责标签、线、面与区域的时间轴变化。
- `march-overlay.js` 在屏幕空间绘制行军箭头（按原始路线方向、间隔与流速仅示意）；`battle.march.pick(position)` 参与场景点击选中。
- `unit-art.js` 为行军路线提供部队番号徽章与行进插画：`unitIds()` 将要素名称/类别映射为 `r1/r3/r5/r9/rHQ` 或 `bSC/bHN/bGZ/bYN/bC`；`UnitArt` 缓存 `assets/insignia/{A,B,C,T}-*.png`；`placeUnits()` 负责徽章、旗标与行军队列避让。`march.clock` 由 store 提供，与推演/场景时钟同步；`march.pickBadge(position)` 优先选中徽章对应要素。`?pieces=0` 可关闭行进插画。
- `tactical-overlay.js` 的 `TacticalOverlay` 挂在 `battle.tactical`：`show(scene)` 清空旧实体与模型，仅 S03/S04/S09/S13 构建；`update(elapsed, scene)` 由 `applyDueSceneEffects` 调用同步模型位置、动作和时间轴可见性；`hide()` 清空并关闭其 `CustomDataSource`。模型棋子复用 `public/assets/soldier-1935.glb` 的 March 动画，全部只作示意。
- 不要恢复“所有路线每帧用 Entity CallbackProperty 重建”的旧方案：实测会严重卡顿。

### 6.4 场景转场与镜头（定版观影）

- 场景镜头由 `src/cesium/director.js` 的 `shotAt(scene, ms)` / `directShot(viewer, battle, scene, elapsed, bridge)` 按 `sceneElapsed` 直接求值：`shots` 存在时优先，否则用 `cues[].camera`；每个带 `camera` 的 cue 会在 `at` 前按与上一 cue 的间隔（`max(800, at-prevAt)*0.65`，最长 3200ms）缓动（`prefers-reduced-motion` 时直接切换）。`scene.orbit`（`degrees/pitchDelta/rangeScale`）在整场叠加缓慢环绕。镜头高度优先 `scene.camera.height`，默认取 `battle.elevation(lon, lat) * exaggeration`；取景按画布宽高比自适应。
- 切场不做长飞行、不盖黑幕：`loadScene` 立即 `applyScene`，并把上一场当前 pose 作为 `sceneBridge.fromPose` 交给 `directShot`，在新场前 1.2s（涉及 S07 时 0.75s）内缓动接续；连续重点场景用 `march.snapshotRedRoutes()/setGhosts()` 携带上一段红军路线残影。**保留**用户手动镜头：场景模式 pointerdown/wheel 会把 `state.manualCamera=true` 并取消 bridge，滚轮/缩放按钮同样接管；`resetView` 或「返回导演镜头」回到当前时点的导演机位。推演步骤仍用 `frameStep`（含 `battleArea` 交战区中心和 `targetHeight`，`QUINTIC_IN_OUT` 缓动）。
- 场景氛围：`viewer.js` 的 `setSceneMood(viewer, mood, duration=850)` 在 `applyScene` 调用，退出场景时恢复 `day`。它按 `MOODS`（day/dawn/night）插值调整所有影像图层的 brightness/contrast/saturation/hue/gamma（以首次见到的日间值为基准 `_dayGrade`）、scene.backgroundColor 与 globe.baseColor，并同步 `.maparea[data-mood]` 的 CSS 渐晕；`prefers-reduced-motion` 时直接切换。`battle.currentMood` 供行军小队的夜间/晨昏配色。色调仅作氛围示意。
- `.scene-fade` 黑屏遮罩已移除，不要恢复；场景卡/字幕有淡入动画。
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

- 场景旁白已接入 3 分 34 秒版本，可随时开关；当前运行版为按现有 45 条字幕与 214 秒节奏重配的 AI 纪录片男声（`narration-3m34s-deep.mp3`，云健声线，近似《伟大的卫国战争》解说风格，**非谢猛原声、非原片录音**）；原 FILE 定版录音保留作回退。未授权/未克隆谢猛真人声线；如需原声或指定音色，需提供授权参考音频/声音模型/服务声音 ID。尚未做 SRT 字幕文件、素材卡片、录屏/4:04 成片导出，这些属于 FILE 的后期交付流程，不在交互系统内。
- S14 总览已铺入 54 条红军路线（行动+进攻），未包含国民党军路线；不是全部交战路线全集。
- 所有红军行动/进攻路线都会逐段生长；国民党军、防御阵地等其余路线随相机切换统一更新，以保证性能。
- 路线箭头在行军线生长期间隐藏、生长完成后出现；路线标签在步骤模式同样延后出现；场景标注仍是场景切换时统一出现，不逐字跟随线条。
- 场景标注线（浮桥/佯动/封锁）已做 1.2s 生长；浮桥桥体、盐船/昼渡是 canvas 徽记示意，不是写实素材。渡口脉冲、隘口三角、浮桥/盐船/昼徽记与镜头运动都属于示意表现，不得写成精确历史位置、时间或路线。
- 界面不显示 Cesium 水印条与右下角版权行；MIT/第三方许可与地图数据署名保留在 README“许可与来源”。
- 默认底图是基于现代高程的军事地形图，不是历史影像；历史准确性依赖路线/日期/部队/来源与历史地貌底图的对照，UI 已标注“现代卫星影像/现代行政注记”。
- FABDEM：核心区 1 角秒（约 105.85–106.97°E、27.50–28.50°N）+ 13 块 3 角秒外围网格（约 102–108°E、26–30°N）；高程 `.bin` 为 gzip 逐行差分 Int16，浏览器需 `DecompressionStream`，服务器按普通二进制提供 `.bin`（不要加 `Content-Encoding: gzip`）。`vite.config.js` 用显式递归复制 `public/` 并跳过 `_FABDEM_*.tif(f)`（规避 Node 25 Windows 的 `fs.cpSync` 崩溃）。原始 TIFF、`terrain-study/`、模型 zip 源包不入库。
- S07 渡河沙盘（`river-table.js`）为程序化几何与本地低模 GLB（木船、舟体、士兵）的示意，道具/镜头不是精确历史建筑或阵位；其它场景不使用该沙盘。场景镜头/字幕时间码属于示意，不改历史路线与旁白文本。
- 场景旁白与场景时长、倍速、暂停、切换、页面可见性联动；自动播放受浏览器策略限制时需用户点一次“开旁白”。台词文本与分镜以 `FILE/` 为准；当前人声为 AI 重配近似（非谢猛原声），详见 `NARRATION.md`；当前没有独立音量条，只有开关。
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
  - 以 `git log --oneline -5` 为准；当前为“定版观影 + FABDEM 外围瓦片 + S07 渡河沙盘”版本
  - 2026-12-18 已整合 Gitee `master` 的 FABDEM/Node 25 构建修复与 `SERVER_MIGRATION.md`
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
