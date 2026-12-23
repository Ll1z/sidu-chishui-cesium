# 四渡赤水 · Cesium + Vue 3 三维专题

> [服务器迁移、验收与回滚](SERVER_MIGRATION.md)
> Gitee 仓库：<https://gitee.com/li-longzhou/sidu-chishui-cesium>  
> 在线演示：<https://sidu-chishui-cesium.netlify.app>  
> 新设备/新 agent 上手先读 [AGENTS.md](AGENTS.md)。  
> 当前进度与后续计划见 [PROJECT_STATUS.md](PROJECT_STATUS.md)；会话压缩/换设备交接见 [HANDOFF.md](HANDOFF.md)；场景旁白与台词说明见 [NARRATION.md](NARRATION.md)。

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

## 场景演示（15 场景）

> 新设备/新 agent 上手：先读仓库根目录的 [AGENTS.md](AGENTS.md)，里面有双模式架构、数据字段、修改规则和验证清单。

FILE 文件夹里的 15 镜脚本被改造成**可交互的场景演示**，不是视频播放器：

- 封面「观看演示 03:34」直接进入 S01 开始放映；「自由推演」进入 23 步战役推演。
- 顶部“场景演示”进入，退出后回到 23 步推演。
- 15 个场景共 3 分 34 秒，支持播放/暂停、上一场/下一场、点击分段跳转、1×/1.5×/2× 倍速。
- **旁白**：默认开启。当前为 2026-12-23 按现有 45 条字幕与 214 秒节奏重配的 AI 纪录片男声（`public/assets/audio/narration-3m34s-deep.mp3`；云健声线，近似《伟大的卫国战争》解说风格，**非谢猛原声、非原片录音**；原 `FILE/配音_3分34秒.mp3` 定版录音保留作回退）。底部“旁白”按钮或 `M` 键可随时开关，开关状态跨场景保持。旁白跟随播放/暂停、倍速与页面可见性；自动连播到下一场时保持连续，手动切场时按该场起点重新对齐。若浏览器拦截自动播放，按钮会显示“开旁白”，点一次即可开启。详见 [NARRATION.md](NARRATION.md)。
- 键盘：`空格` 播放/暂停，`←` / `→` 上一场/下一场，`M` 开关旁白，`Esc` 退出场景。

### 定版观影界面与导演镜头

- 场景模式使用电影化覆盖层：`chapter / place / heading` 显示在左上，时间码字幕取自 `cues[].text`，底部显示总时间码和按场景时长加权的 15 段进度条；地图仍可拖拽、缩放。
- 镜头由 `src/cesium/director.js` 按 `sceneElapsed` 直接求值：一般场景用 `cues[].camera`，S07 用 `shots[]`（优先于 cues）做多镜头。镜头会在目标时间点前按与上一 cue 的间隔过渡（间隔的 65%，最长 3.2 秒），随暂停、倍速与跳场保持对齐；部分场景可用 `orbit`（`degrees / pitchDelta / rangeScale`）做缓慢环绕。
- 场景氛围：`mood` 可选 `dawn` / `night`（默认 `day`）。`setSceneMood` 会平滑调整本地地形图层的亮度、对比度、色相与背景/地球底色，并配合地图边角的晨昏渐变；当前 S05 为黎明，S09、S12 为夜间。退出场景后恢复日间；只作氛围示意，不改变地形或史料信息。
- 拖拽或滚轮会切到手动镜头；此时点「返回导演镜头」或地图的 ⌖ 按钮，可回到当前时点的导演机位。

### 事件取景与方向标记

- 推演中配置了交战区域的步骤，以区域中心和地面高程取景，默认视距为半径的 4.2 倍，窄屏和超宽屏适当退远。场景演示沿用独立镜头和旁白时间码。完整路线可通过缩小地图查看。
- 红色金边箭头表示红军行动，带浅金内箭头的粗线表示进攻。蓝色箭头表示国民党军行动，撤退使用虚线。箭头沿原始数据方向显示，间距和流速仅为屏幕示意，不代表行军速度、人数或各路先后顺序。
- 路线上的部队标记来自 `src/cesium/unit-art.js` 与 `public/assets/insignia/` 的本地插画（红军一/三/五/九军团及军委纵队，国民党军川/湘/黔/滇/中央军）。`unitIds` 只做画面番号别名，不修改原始 GeoJSON；行军队列、徽章与旗标为示意，可点击定位对应要素，`?pieces=0` 可关闭行进插画。

### 平滑转场与线条生长

- 场景切换**不使用黑屏遮罩，也不启动长距离相机飞行**：`loadScene` 立即应用新场景，导演机位从上一场当前 pose 平滑接续到新场镜头（通常 1.2 秒，涉及 S07 时 0.75 秒），字幕和场景卡淡入；连续相邻重点场景之间可保留上一段红军路线的残影；推演步骤仍使用 `frameStep` 的平滑飞行。
- 场景内镜头变化来自 `cues[].camera` / `shots[]` 时间码（见上）；镜头变化属于示意表现，不代表精确路线或时间。
- **主行军路线**用一条金色发光预览线从起点逐段延伸（约 2.4 秒），重点路线前端带随行军方向旋转的箭头；其他路线和作战要素随相机切换完成更新。
- 行军线生长期间暂时隐藏路线箭头；生长完成后箭头恢复。步骤模式下路线标签同样等生长结束后再出现，避免标签先于线条到达。
- **场景标注线**（浮桥、佯动线、封锁线等）在出现时也按 1.2 秒从起点向终点生长，不再整段闪现。
- 线条生长使用轻量的 Cesium primitive，不在每帧重建整张路网；地图瓦片仍在加载或页面不可见时，生长动画会暂停，避免用户看到“动画已经走完”。
- 如需继续增强“千军万马”效果，可把这条主路线扩展成多条并行路线；当前优先保证流畅度。

### 场景界面与数据
- 场景模式隐藏侧栏和阶段时间轴，只保留场景卡、场景控制台和地图；用户仍可自由缩放/旋转。
- 数据在 `public/data/scenes.json`，每个场景包含：`camera`、`duration`、`exaggeration`、`caption`、`data`、`labels`、`symbols`、`lines`、`areas`、`categories`、`hideRoutes`、`hideMarkers`、`effects` 等字段；`effects` 可按时间追加标签、线、面以及 `route`。定版观影另有 `chapter`、`place`、`heading`、`cues`（`{ at, text, camera? }`，旁白字幕与镜头时间码）以及可选的 `shots`（`[{ at, camera }]`，镜头轨迹，S07 使用）。新版还可选 `routes`（本场专用的示意路线）、`dates`（覆盖步骤日期过滤）、`marchDelay`（延迟行军插画入场）、`hidePieces`（隐藏通用行军棋子）、`orbit`（缓慢环绕镜头）、`mood`（`dawn` / `night` 场景氛围）。
- `symbols` 用于场景图标：渡口脉冲环、黄色隘口三角、浮桥桥体、盐船/昼渡徽记等；纹理由 `src/cesium/marker-icons.js` 的 canvas 绘制生成。
- `scenes.json` 顶层 `narration` 配置旁白：`src`（当前 `assets/audio/narration-3m34s-deep.mp3`；旧版为 `narration-3m34s.mp3`）、`title`、`source`（当前为 AI 重配说明；旧源为 `FILE/配音_3分34秒.mp3`）、`duration`、`enabledByDefault`、`volume`。场景总时长 214 秒与音频长度一致；详见 [NARRATION.md](NARRATION.md)。

场景内容对应 FILE 的 15 镜：

| 镜号 | 场景 | 对应现有内容 |
|---|---|---|
| S01 | 山河为证：全球→川黔滇→赤水河 | 地形/水系总览 |
| S02 | 渡口是这条河的结 | 523 km / 1550 m 数据条、三个代表渡口 |
| S03–S04 | 青杠坡葫芦谷地、4→8 个团 | 土城青杠坡步骤 |
| S05 | 一渡：土城、元厚 | 一渡赤水步骤 |
| S06–S08 | 二渡三渡口、二郎滩背水、三路东渡 | 二渡步骤 |
| S09 | 娄山关：一线隘口 | 娄山关步骤 |
| S10 | 茅台三座浮桥 | 茅台三渡步骤 |
| S11 | 古蔺隐蔽、佯动 | 诱敌西进步骤 |
| S12 | 四渡旧渡口 | 四渡赤水步骤 |
| S13 | 鸭溪—白腊坎谷地通道 | 南下乌江步骤 |
| S14 | 四次路线总览 | 各阶段红军主路线汇总 |
| S15 | 读懂山河 | 总结与平台收束 |

当前场景模式的第一版重点是：场景镜头、高程夸张、场景说明、数据条、关键点位/路线/区域标注、15 段进度控制，以及按时间触发的场景特效：青杠坡口袋面收紧（S03）、敌军 4→8 个团标签跳变（S04）、一渡/茅台浮桥逐次出现（S05/S10）、古蔺隐蔽区与佯动线出现（S11）、鸭溪—白腊坎封锁线出现（S13）、四次路线逐阶段高亮（S14），以及 S07/S09 的相机推近/俯视。

P1 场景增强已补入：渡口脉冲环（S02/S05/S06/S12）、黄色隘口三角（S08/S09）、浮桥桥体徽记（S05/S10）、盐船与“昼”字徽记（S10）、S14 路线编号、S07 微缩渡河沙盘多镜头、S09 多镜头（关前→小尖山→遵义方向）、S11 川南方向提示、S12 旧渡口再次点亮提示；S03 口袋标签随收紧更新；S14 铺入 54 条红军路线并逐阶段高亮；全部红军行动/进攻路线都会进入金色预览生长。**场景旁白**：当前为按现有字幕与节奏重配的 AI 纪录片男声（近似《伟大的卫国战争》解说风格，非谢猛原声；原 FILE 定版 3 分 34 秒录音保留为回退），可随时开关；台词与时间码见 [NARRATION.md](NARRATION.md)。SRT 字幕文件、素材卡片和 4:04 成片仍属于 FILE 的后期交付流程，不在交互系统内实现。

S07「二郎滩：窄岸背水」使用 `src/cesium/river-table.js` 的 `S07Stage`（配合 `boats.js`、`public/assets/naval/*.glb`、`public/assets/soldier-1935.glb` 与 `public/assets/m2.glb`）在二郎滩上空搭微缩渡河沙盘：地形、浮桥桥板与索具、村落等为程序化几何/贴图，载货木船、四段浮桥舟体和八名行军士兵为本地 GLB 模型，并按旁白时间码过桥、行军。全部道具与动作均为示意，不是精确历史建筑、装备或阵位；其余 14 场不启用该沙盘。

### 重点场景的立体战术特写

`src/cesium/tactical-overlay.js` 的 `TacticalOverlay` 为 S03/S04（青杠坡）、S09（娄山关）、S13（鸭溪—白腊坎）叠加贴合本地 DEM 高程的战术特写：等高线、山脊/谷地约束、伏击与交火扇区、封锁线与突破缺口、立体兵棋棋子及随旁白推进的动作。它们由 `sceneElapsed` 驱动，切到不支持的场景即隐藏；这些阵地、射界、动作与棋子均为示意化表现，不是实测阵位或精确交战边界。

场景镜头和高程按 `scenes.json` 调整，例如 `detailBase:false` 的远景场景切换到区域底图，`hideAssembly` 隐藏普通集结地域，`overview:true` 铺入四阶段 54 条红军路线做四次路线总览。

## 视觉与资源呈现

第二轮升级重点解决“资源朴素、效果一般”：

- **现代卫星影像**：天地图全球影像，**默认关闭**；关闭后自动回退本地历史地貌底图，便于对照现代地形。注意：影像为现代地表，不是 1935 年历史影像，史实判断仍以路线、日期、部队与来源为准。
- **面状要素**：红军/国民党军集结地域改为**斜线/交叉线填充 + 双色描边**，不再使用模糊圆点；面要素按当前步骤日期过滤，只显示本步相关地域。
- **路线显示**：行动线端点吸附到校正后的城镇/渡口，并用 Chaikin 细分平滑折角；增加深色描边、宽幅光晕和更大的箭头，单位标签按本步去重并加深色底，减少交叉线路上的文字打架。
- **战斗表现**：交战步骤显示半透明交战地域环、战斗阶段注记和“正面突击 / 迂回包抄 / 阻援”等战术标注；侧栏增加按时间排列的战斗进程。
- **战略意图**：决策类和收尾步骤用金色虚线箭头标出“意图 / 示意方向”，与实际红蓝行军线明确区分，避免把战略意图误读成精确路线。
- **标注去重**：同名地名只显示一次，路线单位标签按本步去重；标记节点不再重复地名，减少中心战场的文字堆叠。
- **事件位置**：遵义会议会址、青杠坡战斗遗址、太平渡、二郎滩、茅台渡口、娄山关等关键点按公开坐标修正，并和地名、路线端点统一对齐。
- **战役节点**：战斗、渡口、决策、目标四类 SVG 图标预渲染为 canvas 纹理，节点下方显示当前步骤专属的日期/行动短注。
- **防御线**：虚线核心 + 半透明防御带 + 描边，避免防线退化成难以辨认的单根细线。
- **兵力对比**：侧栏用红色/蓝色比例条展示约 3 万余人对约 40 万人，数字为公开史料中的约数。
- **加载优化**：`index.html` 对天地图 `t0..t7` 做 preconnect/dns-prefetch；首屏先显示启动页，避免白屏。
- **加载反馈**：`index.html` 先显示启动页（三维引擎加载中）；Vue 挂载后封面显示真实进度：读取战役数据 → 地形与图标 → 初始化三维地图 → 地图影像。按钮在核心资源就绪前禁用并显示“正在加载 x%”，就绪后变为“进入专题”；影像仍在加载时，封面和地图遮罩继续显示进度条与百分比。封面右下角署名为“AGRS四渡赤水专题”。
- **类型化 UI**：每一步标注“决策 / 机动 / 战斗 / 渡河 / 追击 / 谋略 / 结局”，步骤卡、进度分段和步骤列表用不同色系区分。
- **信息层次**：步骤卡显示标题、日期、地点、摘要和战略意图；侧栏用“战略意图 / 战术动作 / 参战部队 / 战果”分层展示。
- **地图边框**：地图内圈加细金线边框，配合暗角，形成作战图版式。

## 底图与图层

默认显示本地**军事地形图**，图层自下而上排列：

1. 纯色全球底图（避免 Cesium 边缘拉伸）
2. `区域历史底图.jpg`：外围区域影像做旧为同色系，覆盖远景
3. `战役地形图.jpg`：战役区域及周边（100–109°E、23.5–30°N），由 Mapzen 高程瓦片生成并重采样到经纬度网格，含晕渲和 300 m/1500 m 等高线；作为核心区外的地貌背景
4. `chishui-relief.webp`：由本地 region 高程栅格和 river.geojson 制成，地形晕渲、200 米等高线、1000 米加粗线，边缘渐隐。按 GeoTIFF 像元外边界配准，双模式常显。仅为现代高程示意，河流数据有缺段。
5. `extent-N*E*.webp`：13 块 3 角秒外围 FABDEM 地貌晕渲，覆盖约 102–108°E、26–30°N，边缘与区域底图融合
6. `fabdem-core.webp`：1 角秒 FABDEM 核心区晕渲（约 105.85–106.97°E、27.50–28.50°N）
7. 天地图全球影像 `img_w`（现代卫星影像，默认关闭）
8. 天地图省级以上境界 `ibo_w`（可选现代参考，默认关闭）
9. 天地图行政区划注记 `cva_w`（可选现代参考，默认关闭）

现代卫星影像覆盖在本地历史地貌底图之上；外围和瓦片未加载处由本地底图兜底。四渡最后一步仍在历史地形图覆盖范围内，不会出现局部图块边界。注意：影像是现代地表，不是 1935 年历史影像；历史判断仍以路线、日期、部队和来源为准。

开关位于侧栏“地图图层”：

- **现代卫星影像**：天地图全球影像，**默认关闭**，开启后覆盖军事地形图
- **现代行政注记**：天地图注记，默认关闭；打开后叠加现代地名（注意不是 1935 年地名）
- **现代省级界线**：天地图境界线，默认关闭

天地图这套 WMTS 影像、注记和境界的有效瓦片最高到 18 级，19 级会返回占位图或空白。内网无外网时，三个现代参考图层会加载失败，但历史地貌底图、地形和专题要素仍正常显示。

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
    SceneIntro.vue         场景标题/说明/数据条
    ScenePlayer.vue        15 场景播放、跳转、倍速、退出场景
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
    area-patterns.js       集结地域斜线/交叉线纹理与描边配色
    route-animation.js     行军箭头动画
    march-overlay.js       屏幕空间行军箭头覆盖层（沿原始路线方向绘制）
    director.js            导演镜头：cues/shots 时间码与 director 取景
    river-table.js         S07 二郎滩渡河微缩沙盘（S07Stage）
    boats.js               沙盘载货木船（assets/naval/fishboat-*.glb）、码头物资等
    tactical-overlay.js    S03/S04/S09/S13 重点战斗的貼地战术特写与立体棋子
    unit-art.js            行军部队番号徽章、行军插画与避让
    marker-icons.js        战役节点 SVG 预渲染为 canvas 纹理
    layers.js              图层分类、配色、图例
  styles/
    main.css               全局样式（沿用原设计）
    film.css               定版观影界面样式
  utils/
    step-types.js          步骤类型 → 颜色/样式映射
public/
  data/                    专题数据（campaign.json、operations.json、scenes.json、4 个阶段、地名、赤水河）
  terrain/                 本地高程栅格与 catalog.json
  assets/                  影像、图例、箭头、战役节点图标、封面、旁白音频（audio/）
  vendor/Cesium/           CesiumJS 发行版及许可
preview.py                 零依赖静态预览脚本（服务 dist）
启动演示.cmd               Windows 一键预览
```

`public/` 下的内容会原样复制到 `dist/` 根目录，因此运行时路径与旧版一致（`data/...`、`assets/...`、`vendor/...`）。

## 架构说明

1. **Cesium 先于 Vue**：`src/main.js` 先调用 `loadCesium()`（`src/cesium/loader.js`）注入 `Widgets/widgets.css` 与 `Cesium.js`，成功后再动态 `import('./App.vue')`。这样所有 `src/cesium/*` 模块在求值时都能拿到 `window.Cesium`，同时 Cesium 不进入 Vite 的模块图，Workers/Assets 仍按 `CESIUM_BASE_URL` 从 `public/vendor/Cesium/` 原样加载。
2. **状态与引擎分离**：`battle-map.js` 用 `shallowReactive` 保存 `viewer`、`battle`、阶段索引、图层可见性、选中要素等；Cesium 原生对象只放在顶层，避免被 Vue 深度代理。组件只读 `state` 并调用 `enter / goStage / toggleLayer / ...` 等动作。
3. **资源路径**：`assetUrl()` 以 `document.baseURI` 为基准；`vite.config.js` 的 `base: './'` 与 `build.assetsDir: 'static'` 保证构建产物可放在任意子目录，且不与 `public/assets` 重名。
4. **宿主入口**：初始化完成后保留 `window.chishuiScene = { viewer, battle, loadStage, goStep, goScene, enterSceneMode, exitSceneMode, state, basemap }`，方便在控制台检查或由宿主平台调用；`goStep(index)` 切换推演步骤，`goScene(index)` 切换场景镜头，`basemap` 中包含天地图影像、注记和界线图层对象。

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
| 15 场景镜头、字幕时间码、高程、场景标注 | `public/data/scenes.json`（`cues` / `shots`） |
| 导演镜头求值与手动接管 | `src/cesium/director.js`、`src/stores/battle-map.js`（`manualCamera`） |
| S07 渡河沙盘 | `src/cesium/river-table.js`、`src/cesium/boats.js`、`public/assets/naval/*.glb`、`public/assets/soldier-1935.glb`、`public/assets/m2.glb` |
| 场景卡/场景控制台 | `src/components/SceneIntro.vue`、`ScenePlayer.vue` |
| 场景模式状态、自动播放 | `src/stores/battle-map.js` |
| 场景标注/路线总览 | `src/cesium/battle-scene.js` 的 `setSceneOverlays`、`setOverview` |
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
- **场景演示**：`scenes.json` 定义 15 个场景的 `camera`、`duration`、`exaggeration`、`caption`、`data`、`labels`、`lines`、`areas`、`categories`、`hideRoutes`、`hideMarkers`、`overview` 等参数；场景镜头、标注与覆盖层由 store 和 `BattleScene` 共同驱动。
- **态势注记**：`phases` 是侧栏战斗进程；`intentArrow` 是金色虚线战略意图；`battleArea` 是交战地域环；`annotations` 是“正面突击 / 迂回包抄 / 阻援”等战术文字。意图箭头和交战地域均为示意性辅助标注，不是重新测绘的路线。
- **节点注记**：每个步骤的 `markers[].note` 为该步骤专属的时间/行动提示，避免跨步骤复用错误日期。
- **要素**：6 个 GeoJSON 共 539 个 Feature；阶段数据由 ArcGIS 导出，坐标系 `EPSG:4490`，坐标顺序为经度、纬度。
- **战役节点**：`public/assets/战役-战斗.svg`、`战役-渡口.svg`、`战役-决策.svg`、`战役-目标.svg`，在步骤中按地名点落到地图上；鲁班场使用公开地名坐标补充。
- **地形**：1 个 2000×1540 的区域网格 + 13 个 1201×1201 的 3 角秒外围网格（extent-N*E*）+ 6 个 300×260 的渡口/关隘局部网格（土城、元厚、太平、二郎、茅台、娄山关）+ 1 个 4032×3600 的 1 角秒 FABDEM 核心区网格（fabdem-core）。
- **专题图层**：12 类——红军/国民党军的行动、进攻、撤退、防御、集结，加歼灭地区、渡口与关隘、地名、赤水河。
- **全球底图与标注**：天地图 WMTS 的 `img_w`（全球影像）、`cva_w`（矢量中文注记，含行政区划和地名）、`ibo_w`（省级以上境界线）；token 与图层名在 `campaign.json` 的 `tianditu` 节点，需要外网。
- **历史地貌底图**：`战役地形图.jpg`（战役区域及周边，由 Mapzen 高程瓦片生成、Web Mercator 重采样为经纬度网格，含晕渲与等高线）、`区域历史底图.jpg`（外围，由区域影像做旧）；原始 `区域影像.jpg`、`战区影像.jpg` 保留作资料对照。`campaign.json` 的 `raster` 顺序即图层叠放顺序。本地地形默认显示，现代卫星影像可选。
- **坐标校正**：遵义会议会址约 106.927°E、27.696°N；青杠坡战斗遗址约 106.037°E、28.262°N；太平渡约 106.037°E、28.142°N；二郎滩约 106.18°E、28.15°N；茅台渡口约 106.374°E、27.860°N；娄山关约 106.854°E、28.026°N；鲁班场约 106.311°E、27.725°N；皎平渡约 102.389°E、26.294°N；树桔渡约 102.995°E、26.369°N。
- **金沙江渡口**：红一、三、五军团于 5 月 3—9 日从皎平渡渡江；红九军团于 5 月 6 日从东川以西的树桔渡单独渡江，地图上分设两个渡口节点。
- **核心区高程与地貌**使用 University of Bristol [FABDEM V1-2](https://doi.org/10.5523/bris.s5hqmjcdj8yo2ibzi9b4ew3sn)，加工包括裁切、边缘融合、整米量化、晕渲和等高线。数据授权独立于项目代码，发布或商用前请核对源许可。外围沿用 Mapzen Terrain Tiles。
- **重建方法**：将 `N*E*_FABDEM_V1-2.tif` 原始 TIFF 放在 `public/terrain` 下（已加入 `.gitignore`），安装 numpy、scipy、tifffile、opencv-python，运行 `python scripts/build_fabdem.py`；脚本通过 `build_extent.py` 生成外围 13 块 extent 瓦片，`fabdem_style.py` 统一配色。输出 `fabdem-core.bin`、`extent-N*E*.bin`（逐行差分、小端 Int16、gzip）及对应 webp 晕渲；纹理使用连续高程配色和柔化等高线。部署仅需生成文件与 `catalog.json`，浏览器需支持 `DecompressionStream`。服务器应按普通二进制文件提供 `.bin`，不要手动标为 `Content-Encoding: gzip`。原始 TIFF 仅供本地预处理，构建时自动排除。
- **覆盖范围**：核心区约 105.85–106.97°E、27.50–28.50°N，网格间距 1 角秒，边缘 120 个网格与区域高程融合；外围 13 个 1°×1° 网格间距 3 角秒，共同覆盖约 102–108°E、26–30°N。全部用于现代地貌示意，不是 1935 年历史影像。

## 部署

1. 运行 `npm run build`，得到 `dist/`。
2. 将 `dist/` 内的全部文件复制到 IIS、Nginx 或静态站点目录（例如 `chishui/`）。
3. 确保以下扩展名可访问：`.js`（`text/javascript`）、`.css`、`.json`、`.geojson`（`application/geo+json`）、`.wasm`（`application/wasm`）、`.bin`（`application/octet-stream`）及图片。
4. 不要只复制 `index.html`：`static/`、`data/`、`assets/`、`terrain/`、`vendor/` 必须一起部署，并保持相对位置。
5. 页面通过 `index.html` 或带尾斜杠的目录地址访问（例如 `.../chishui/`），以兼容 `base: './'` 的相对路径。
6. 浏览器需要能访问 `t0..t7.tianditu.gov.cn` 才能显示可选的现代卫星影像与可选注记；内网无外网时可在 `campaign.json` 中清空 token（只显示本地历史地貌底图），或保留配置并关闭侧栏三个底图开关。

本地验证构建产物：

```bash
npm run preview        # Vite 预览
# 或
py -3 preview.py       # 零依赖 Python 预览，服务 dist/
```

### 在线演示与自动部署

- 在线地址：<https://sidu-chishui-cesium.netlify.app>
- Netlify 不支持直接连接 Gitee，因此使用 **Gitee → GitHub 镜像 → GitHub Actions → Netlify** 的链路：
  - Gitee：<https://gitee.com/li-longzhou/sidu-chishui-cesium>（主仓库）
  - GitHub 镜像：<https://github.com/Ll1z/sidu-chishui-cesium>
  - Workflow：`.github/workflows/sync-and-deploy.yml`
- Workflow 每 5 分钟检查一次 Gitee `master`，有更新就同步到 GitHub 镜像、`npm ci && npm run build`，再用 Netlify CLI 部署 `dist/`。也可以在 GitHub Actions 页面手动 `workflow_dispatch`。
- 因为 GitHub Actions 调度间隔的限制，Gitee push 后通常约 **5–10 分钟**上线；如需秒级触发，可改用 Gitee Go 直接调用 Netlify 部署。
- 自动部署需要两个 GitHub Actions Secret：`NETLIFY_AUTH_TOKEN`、`SYNC_TOKEN`（GitHub 令牌，需 `repo` + `workflow` 权限；默认 `GITHUB_TOKEN` 不能回写 workflow 文件）。不要把任何 token 写进仓库。
- 已实测：手动 dispatch 可完成 Gitee 同步 → 构建 → Netlify 发布；最新部署 message 使用 Gitee SHA 便于核对。

> 手动部署仍可直接运行 `netlify deploy --prod --dir=dist --no-build`（需要已登录 Netlify CLI 或设置 `NETLIFY_AUTH_TOKEN`）。

## 嵌入已有球平台

`window.chishuiScene` 暴露 `viewer`、`battle`、`loadStage`、`goStep`、`goScene`、`enterSceneMode`、`exitSceneMode`、`basemap` 和响应式 `state`。如需在宿主已有的 Cesium Viewer 内渲染，可复用 `src/cesium/battle-scene.js` 的 `BattleScene`、`src/cesium/route-animation.js` 与 `src/cesium/data.js`，由宿主传入自己的 `viewer`、`elevation(经度, 纬度)`、箭头纹理和河流数据，再调用 `setStage(features)` 与 `setStep(activeDates)`。球平台若使用 SuperMap iClient 3D，需在宿主环境联调。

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
- [中共中央党史和文献研究院：中央红军巧渡金沙江](https://www.dswxyjy.org.cn/n1/2026/0723/c244516-40766567.html)
- [四渡赤水纪念馆：老鸦山战斗遗址](https://www.sdcs1935.com/html/yanjiu/sdcsyz/202010/b897dbbbfc885414.shtml)
- [经济日报：长征首胜之战](http://paper.ce.cn/pc/content/202102/05/content_200915.html)

边界说明：本工程的路线几何仍沿用原有 GeoJSON 数据，只按史料日期做分步显示，并对端点做吸附、折角做一次 Chaikin 平滑；平滑不改变整体走向，也没有重新测绘或虚构行军路线。关键事件坐标按公开点位校正（[青杠坡战斗遗址](http://www.bigemap.net/city-65701.html)、[太平渡](http://www.bigemap.net/city-49386.html)、[茅台渡口](https://mapcarta.com/N10289025386)、[鲁班场](https://zh.wikipedia.org/wiki/%E9%B2%81%E7%8F%AD%E5%9C%BA)）。金色意图箭头、交战地域环和“正面突击 / 迂回包抄 / 阻援”等文字是示意性辅助标注，用于表达战术关系，不表示精确路线或精确交战边界。步骤中的具体日期与战果以史料为准。若需要进一步把路线坐标校正到某一版权威战役图，应在现有数据基础上逐段核对后替换，而不是凭示意重绘。

## 许可与来源

> 界面不显示 Cesium 默认水印条和右下角版权文字行；相关署名、第三方许可与数据来源统一保留在本节及 `public/vendor/Cesium-LICENSE.md`、`public/vendor/ThirdParty.json` 中。

本项目代码采用 **MIT License**，Copyright (c) 2026 li-longzhou，完整文本见 [LICENSE](LICENSE)。

CesiumJS 以 Apache 2.0 许可分发，许可与第三方声明见 `public/vendor/Cesium-LICENSE.md`、`public/vendor/ThirdParty.json`。历史地貌底图由 Mapzen 高程瓦片与区域专题影像生成；专题数据与原始区域影像来自天地图长征专题；可选的全球影像、行政注记和省级境界来自天地图 WMTS，需遵守天地图服务条款与配额；外围高程来自 Mapzen Terrain Tiles，核心区使用 FABDEM V1-2。使用与再分发请遵循各自来源的要求。场景旁白：原定版录音来自 `FILE/配音_3分34秒.mp3`（保留为回退，运行时副本 `public/assets/audio/narration-3m34s.mp3`）；当前运行版为 2026-12-23 使用 Microsoft Edge TTS 云健声线重配的近似男声（`public/assets/audio/narration-3m34s-deep.mp3`，非谢猛原声、非原片录音），使用或再分发前请核对相关服务条款；用途与台词说明见 [NARRATION.md](NARRATION.md)。
