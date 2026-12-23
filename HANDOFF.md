# HANDOFF.md · 当前状态交接

> 用途：会话/上下文压缩、换设备、换 agent 时，先读本文件，再读 `AGENTS.md`、`PROJECT_STATUS.md`、`README.md`，最后核对 `git status` / `git log` 和线上站点。
> 更新时间：2026-12-23（场景氛围 dawn/night 调色）
> 线上站点：<https://sidu-chishui-cesium.netlify.app>
> 主仓库：<https://gitee.com/li-longzhou/sidu-chishui-cesium>
> 自动部署镜像：<https://github.com/Ll1z/sidu-chishui-cesium>

## 1. 当前做到哪了

- 双模式：23 步战役推演 + 15 场景演示，均保留；改动集中在场景演示与底图，不改变 23 步数据和历史路线。
- 定版观影界面（2026-12-18）：
  - 封面新增「观看演示 03:34」（进入 S01）与「自由推演」两个入口。
  - `SceneIntro.vue` 改为 `.film-overlay`：`chapter / place / heading` 片头、数据条、`cues[].text` 时间码字幕；`ScenePlayer.vue` 显示已播/总时间码和按场景时长加权的 15 段进度。
  - `src/cesium/director.js` 按 `sceneElapsed` 直接求值镜头：一般场景取 `cues[].camera`，S07 优先取 `shots[]`。镜头在 `at` 前 `min(3600, at*0.7)` ms 内缓动。切场不再长飞行/不盖黑幕。
  - 用户拖拽/滚轮/缩放会设置 `manualCamera`，暂停导演镜头；「返回导演镜头」或 ⌖ 恢复当前时点机位。旁白、暂停、倍速、跳场仍按 `sceneElapsed` 对齐。
- S07 二郎滩：`src/cesium/river-table.js` 的 `S07Stage`（挂 `battle.table`，配 `boats.js`、`public/assets/naval/*.glb`、`soldier-1935.glb` 与 `m2.glb`）搭建微缩渡河沙盘：载货木船（fishboat-1..4）、SF-40 浮桥舟体（4 段）、8 名带 March 骨骼动画的行军士兵、码头物资、村落、松林、木台与地形；仅 S07 显示，切场/退出/销毁时隐藏或释放。低模及程序化几何示意，不是精确历史建筑、装备或阵位。原 12-17 的 `s07-stage.js` POC 已被该实现替代并删除。
- 底图：默认本地军事地形图（区域/战役地形 + `chishui-relief.webp` + FABDEM 晕渲）；天地图卫星 `img_w`、注记 `cva_w`、省界 `ibo_w` 默认关闭。
- FABDEM（2026-12-18 扩展）：核心区 1 角秒约 105.85–106.97°E、27.50–28.50°N；外围 13 块 3 角秒 `extent-N*E*` 网格覆盖约 102–108°E、26–30°N。高程为 gzip 逐行差分 Int16，浏览器需 `DecompressionStream`；服务器把 `.bin` 当普通二进制提供，不要加 `Content-Encoding: gzip`。重建脚本 `scripts/build_fabdem.py`（调用 `build_extent.py`、`fabdem_style.py`），原始 TIFF 本地放 `public/terrain/` 并被 `.gitignore` 排除。
- 行军箭头：`march-overlay.js` 屏幕空间覆盖层按原始路线方向绘制；路线生长期间隐藏箭头，生长完成后出现（`route-animation.js` 同步调整）。
- 行军部队插画（2026-12-21 晚）：新增 `src/cesium/unit-art.js` 与 `public/assets/insignia/` 50 张 PNG。`unitIds()` 把原始要素别名映射为红军一/三/五/九军团、军委纵队和国民党军川/湘/黔/滇/中央军；`placeUnits()` 绘制行进队列、番号徽章和旗标，`march.pickBadge()` 可点击定位对应要素，`march.clock` 随推演/场景时钟同步。`?pieces=0` 可关闭行进插画。徽章与队列均为画面示意，不改原始 GeoJSON 属性。
- 立体战术特写（2026-12-23）：新增 `src/cesium/tactical-overlay.js`（`TacticalOverlay`，挂 `battle.tactical`），为 S03/S04 青杠坡、S09 娄山关、S13 鸭溪—白腊坎叠加 DEM 等高线、山脊/谷地约束、伏击/交火扇区、封锁线/突破缺口与立体棋子（复用 `soldier-1935.glb`）。`show/update/hide` 由 store 接入，只有这 4 场显示；阵地/射界/动作均为示意。
- 行军与镜头升级：`unit-art.js` 新增通用棋子、多路纵队、图标/隐蔽/佯攻状态与更多避让；`march-overlay.js` 新增 `unit-art` 集成、路线残影（`snapshotRedRoutes`/`setGhosts`）、战术状态与 `marchDelay`。`director.js` 改为 65% span 过渡（最长 3.2s）并支持 `orbit`、`sceneBridge` 从上一场镜头接续；`loadScene` 会对连续重点场景携带 ghosts。场景新增 `routes`、`dates`、`hidePieces`、`marchDelay`、`orbit` 字段；`operations.json` 仅调整若干 steps 的观察镜头（未改路线/日期/部队/战果）。
- 本轮验证：2026-12-23 修改后 `npm run build` 通过；最新战术特写与转场尚未在浏览器逐场回归。
- 场景氛围（2026-12-23 晚）：`scenes.json` 新增 `mood`（S05=`dawn`，S09/S12=`night`，其余默认 day）。`viewer.js` 新增 `setSceneMood()`（850ms 平滑插值影像层亮度/对比/饱和/色相/底图与背景色，并写 `.maparea[data-mood]` 的 CSS 渐晕）；`applyScene` 调用，退出场景恢复 day；`unit-art.js` 根据 `battle.currentMood` 给夜间/晨昏行军小队换色。仅氛围示意，不改史料。
- 构建：已采用 Gitee `master` 的 Node 25 兼容修复——`vite.config.js` 显式递归复制 `public/`、跳过 `_FABDEM_*.tif(f)`，不再用会崩溃的 `fs.cpSync`；`public/terrain/catalog.json` 仍是运行时清单。
- 已整合 Gitee 远端 2026-12-17/18 的 5 个提交（fabdem 核心、Node 25 修复、部署验证、SSH 迁移文档）；`SERVER_MIGRATION.md` 保留在仓库，README 顶部有链接。
- 自动部署：Gitee `master` → GitHub 镜像 `Ll1z/sidu-chishui-cesium` → GitHub Actions → Netlify，每 5 分钟检查；push 后约 5–10 分钟上线。
- 场景旁白：当前运行版为 2026-12-23 按现有 45 条字幕与 214 秒节奏重配的 AI 纪录片男声（`narration-3m34s-deep.mp3`，云健声线，近似《伟大的卫国战争》解说风格，**非谢猛原声**）；原 FILE 定版 3:34 录音保留作回退。默认开启；`M` 或底部按钮开关。自动连播保持旁白连续，手动切场按该场起点对齐；自动播放被拦截时置 `narrationBlocked`，点「开旁白」重试。详见 `NARRATION.md`。
- 本轮验证：2026-12-21 更新后 `npm run build` 通过（Vite 7，39 modules），`dist/` 含 `terrain/fabdem-core.bin`、`terrain/extent-*.bin`、`assets/m2.glb`、`assets/soldier-1935.glb`、`assets/naval/*.glb`，不含原始 FABDEM TIFF。较早版本做过 15 场景/23 步本机浏览器回归；最新模型改动后尚未重新做完整浏览器回归。

详细逐项清单见 `PROJECT_STATUS.md`；不要只看本摘要。

## 2. 还差什么 / 下一步

- 发后先在浏览器走查：封面两按钮 → S07 沙盘 → 字幕/镜头 → 手动拖拽 →「返回导演镜头」→ 自动连播旁白 → 退出回推演；再跑 23 步、图层开关、移动端 390×844。
- 场景内镜头/字幕/道具为示意；S07 沙盘未做写实化，尚未推广到其它场景。
- 旧 `PROJECT_STATUS.md` 中 P1/旧 POC 记录可能滞后，以本文件、`AGENTS.md`、README 与代码为准。
- S14 总览只含 54 条红军路线，不含国民党军路线。
- 浮桥/盐船仍是 canvas 徽记示意，S05/S10 不逐桥点亮；部分场景标注仍统一出现，不逐字跟随线条。
- `terrain-study/`、`stationary_browning_m2.zip` 是仅供本地重建的源数据/源包，已加入 `.gitignore`，不入库；原始 FABDEM TIFF 同样不入库。
- 尚无独立音量条、SRT 文件、素材卡、4:04 成片；FILE 后期交付流程不在交互系统内。
- 可选：自定义域名、缓存/压缩策略、首屏耗时记录；Netlify 正式站点仍用 CLI 部署，SSH 静态迁移指引见 `SERVER_MIGRATION.md`。

## 3. 关键位置

| 内容 | 位置 |
|---|---|
| 场景数据 | `public/data/scenes.json`（`chapter/place/heading/cues/shots`） |
| 步骤数据 | `public/data/operations.json` |
| 场景状态/时钟 | `src/stores/battle-map.js`（`loadScene` / `applyScene` / `sceneTick` / `manualCamera`） |
| 导演镜头 | `src/cesium/director.js`（`shotAt` / `directShot`） |
| 场景 UI | `src/components/SceneIntro.vue`、`ScenePlayer.vue`、`CoverView.vue`、`styles/film.css` |
| S07 渡河沙盘 | `src/cesium/river-table.js`（`S07Stage`）、`src/cesium/boats.js`、`public/assets/naval/*.glb`、`public/assets/soldier-1935.glb`、`public/assets/m2.glb` |
| 重点战斗战术特写 | `src/cesium/tactical-overlay.js`（`battle.tactical`，S03/S04/S09/S13） |
| 行军箭头 | `src/cesium/march-overlay.js`、`src/cesium/route-animation.js` |
| 场景符号/路线/总览 | `src/cesium/battle-scene.js` |
| FABDEM 地形 | `src/cesium/terrain.js`、`public/terrain/catalog.json`、`scripts/build_fabdem.py`、`scripts/build_extent.py`、`scripts/fabdem_style.py` |
| 构建资源复制 | `vite.config.js`（显式递归复制，跳过原始 TIFF） |
| 场景旁白 | 当前 `public/assets/audio/narration-3m34s-deep.mp3`（旧版 `narration-3m34s.mp3` 保留）、`scenes.json` 的 `narration`、`battle-map.js` 旁白函数；说明见 `NARRATION.md` |
| 服务器迁移/验收/回滚 | `SERVER_MIGRATION.md` |
| 自动部署 | `.github/workflows/sync-and-deploy.yml` |

## 4. 验证命令

```bash
npm run build
py -3 preview.py --port 4199 --no-browser
# 浏览器打开 http://127.0.0.1:4199/
```

- 15 场景逐场：字幕、镜头、符号、路线生长、S07 沙盘、退出恢复。
- 23 步逐条：标记、路线、侧栏、相机。
- 控制台 0 错误；`.cesium-viewer-bottom` / `.map-credit` / `.scene-fade` 不可见；`manualCamera` 手自动切换正常。
- 自动部署验证：`git push origin master`，或 GitHub Actions 手动 `workflow_dispatch`。

## 5. 上下文压缩风险与规避

**原则：仓库文档和 git 是持久真相源，对话摘要不是。**

1. 每次阶段性完成后更新 `PROJECT_STATUS.md` / `HANDOFF.md`；当前部分旧条目可能待同步。
2. 新会话先读 `AGENTS.md` → `HANDOFF.md` → `README.md`，再 `git log --oneline -10`、`git status`、`git remote -v`。
3. 实际运行 `npm run build` 并打开页面验证，不凭摘要判断完成。
4. token 只在 GitHub Secrets / 本机凭据；不要写进仓库或聊天摘要。
5. `.tmp/` 是本机临时产物（截图、回归脚本、日志），不随仓库分发。
6. 史实优先：新增视觉/镜头仅作示意，必须标注；不改历史日期/部队/路线/战果。

## 6. 最近关键提交

```text
（当前）定版观影、FABDEM 外围瓦片、S07 渡河沙盘、行军箭头
（合并）origin/master: 93a5986 docs: 增加 SSH 静态站点迁移、验收与回滚指南
23631ff feat: 接入 FABDEM 核心区高程与平滑军事地形图
7d3a82d feat: add S07 miniature sand-table POC（已由 river-table.js 定版替代）
425265a fix: harden FABDEM asset copy on Node 25 and sync docs
5faecc4 feat: 场景演示接入定版旁白并支持随时开关
```

最新提交以 `git log --oneline -8` 为准。
