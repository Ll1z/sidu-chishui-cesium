# HANDOFF.md · 当前状态交接

> 用途：会话/上下文压缩、换设备、换 agent 时，先读本文件，再读 `AGENTS.md`、`PROJECT_STATUS.md`、`README.md`，最后核对 `git status` / `git log` 和线上站点。
> 更新时间：2026-12-18（同步 FABDEM 核心区地形更新）
> 线上站点：<https://sidu-chishui-cesium.netlify.app>
> 主仓库：<https://gitee.com/li-longzhou/sidu-chishui-cesium>
> 自动部署镜像：<https://github.com/Ll1z/sidu-chishui-cesium>

## 1. 当前做到哪了

- 双模式：23 步战役推演 + 15 场景演示，均可用。
- 场景转场：无黑屏，相机 2.8s 飞行 + 约 650ms 后换内容；场景内镜头 2.0–2.8s、`QUINTIC_IN_OUT` 缓动。
- 水印：Cesium 水印条、右下角版权行已从界面移除；署名和第三方许可保留在 `README.md`“许可与来源”。
- 底图：默认显示本地**军事地形图**（区域/战役地形 + `chishui-relief.webp` + FABDEM 核心区 `fabdem-core.webp`）；天地图现代卫星影像（`img`）、现代注记 `cva` 与省界 `ibo` 均默认关闭，可在侧栏按需开启。FABDEM 核心区高程为 gzip 差分 Int16（`public/terrain/fabdem-core.bin`），由 `scripts/build_fabdem.py` 离线生成；现代地形只作地貌示意，不是 1935 年历史影像。
- P1 场景增强已完成第一批并继续收尾：
  - 渡口脉冲环、黄色隘口三角、浮桥桥体徽记、盐船/昼徽记、S14 路线编号；
  - S07 三镜头、S09 三镜头（含遵义方向）；
  - 所有红军行动/进攻路线进入金色预览生长；路线箭头生长期间隐藏；
  - S03 口袋标签随收紧更新；S14 铺入 54 条红军路线并逐阶段高亮；
  - S05/S10 浮桥桥体徽记、S10 盐船船体线。
- 自动部署：Gitee → GitHub Actions → Netlify 已实跑成功；Gitee push 后 cron 约 5–10 分钟自动上线，或手动 `workflow_dispatch`。
- 场景旁白：已接入 FILE 定版 3:34 录音（`public/assets/audio/narration-3m34s.mp3`），默认开启；底部“旁白”按钮或 `M` 键随时开关；随播放/暂停、切场、倍速、页面可见性同步；切换场景暂停约 0.65s。详见 `NARRATION.md`。
- **S07 POC（2026-12-17）**：新增 `src/cesium/s07-stage.js`，在二郎滩上空搭程序化微缩沙盘（木台、地形、河面、浮桥/木船/桥板、码头、村落、松林、红旗、8 人队伍、背水箭头），5 段镜头 + 动作时间轴；进入 S07 隐藏普通图层/步骤节点/场景标注与旧河 layer，离开恢复。当前为低模示意，未写实化，仅 S07 使用；GLB 模型试验未接入，已清理。
- **FABDEM 核心区地形（2026-12-18，`23631ff`）**：新增 FABDEM 核心区高程与两张晕渲/等高线贴图，默认底图改为本地军事地形图；卫星影像默认关闭。浏览需支持 `DecompressionStream`；构建脚本使用 `vite.config.js` 的运行时资源复制插件。
- **构建兼容修复（2026-12-18）**：Node 25（本机 v25.2.1）下 `fs.cpSync` 复制 `public` 会原生崩溃；`vite.config.js` 改为显式递归复制（仍跳过 `_FABDEM_*.tif(f)`），`npm run build` 恢复正常。
- 最新验证：15 场景、23 步回归均无控制台错误（2026-12-18，本机 Chrome/CDP，FABDEM 与卫星开关均已实跑）；S07→S08 交接与退出恢复已检查；S07 移动端 390×844 无溢出。

详细逐项清单见 `PROJECT_STATUS.md`；不要只看本摘要。

## 2. 还差什么 / 下一步

### 马上可做（P1 剩余打磨）

- S07 POC 已可看：先请用户确认“微缩沙盘”方向与镜头/动作节奏；若保留，再决定写实化 S07（贴图/模型/人物动作）还是推广到 S09/S06/S14。
- S07 POC 目前所有道具是 Cesium 原生几何 + 程序化贴图，非写实模型；镜头/建筑/队伍均为示意，不应当作精确历史位置。
- 场景标注与路线标签“逐字跟随”仍不完整：场景卡中的文字标签仍是场景切换时统一出现；路线箭头/步骤标签已延后。
- S14 只铺红军路线，未铺国民党军路线；如需“全部交战路线”要另做图层。
- 浮桥/盐船仍是 canvas 徽记，不是写实素材；S05/S10 不是逐桥点亮。
- FABDEM 地形只覆盖约 105.85–106.97°E、27.50–28.50°N 核心区；外围仍是原区域/战役地形。FABDEM 源许可独立于代码，发布/商用前需核对；当前未新增移动端 FABDEM 专项性能/内存测试。
- 加载体验：首屏先显示启动页；封面显示“正在加载 x%”与阶段进度条，核心就绪后按钮变为“进入专题”；地图影像未就绪时封面和地图遮罩继续显示进度。封面右下角为“AGRS四渡赤水专题”。
- 首屏地图未加载完时仍会显示“地图影像加载中”遮罩（带进度条）；地图就绪后场景切换无黑屏。
- 旁白目前只有开关，没有独立音量条；采用 FILE 定版 3:34 录音，没有重写台词；尚未做 SRT 字幕、素材卡、4:04 成片。
- 可选：自定义域名、缓存/压缩策略、首屏/底图耗时记录。

### 下一阶段（P2/P3）

- P2：23 步逐条复核史料；统一“意图/示意”图例；补来源链接。
- P3：如果要 FILE 的 4:04 成片，基于已接入的 3:34 旁白做 SRT 对轴、素材卡片、录屏剪辑；不要在交互页面里硬编码视频。

## 3. 关键位置

| 内容 | 位置 |
|---|---|
| 场景数据 | `public/data/scenes.json` |
| 步骤数据 | `public/data/operations.json` |
| 场景转场/状态 | `src/stores/battle-map.js`（`loadScene` / `applyScene` / `skipCamera` / `applySceneFov`） |
| S07 微缩沙盘 POC | `src/cesium/s07-stage.js`（仅 S07；`show/hide/update`，`scenes.json` 的 `camera.height` + `effects` + `fov`） |
| 相机与缓动 | `src/cesium/viewer.js`（`frameStep`，`QUINTIC_IN_OUT`，支持 `camera.height`） |
| 地形与 FABDEM | `src/cesium/terrain.js`（gzip-delta 解码、`fabdem-core`、晕渲范围）；`scripts/build_fabdem.py`；`public/terrain/catalog.json`、`public/data/campaign.json` |
| 构建资源复制 | `vite.config.js`（`copy-runtime-assets`，显式递归复制并跳过原始 FABDEM TIFF） |
| 场景符号/路线/总览 | `src/cesium/battle-scene.js`（`addSceneSymbol` / `addSceneLine` / `setOverview` / `showPreview`） |
| 场景图标纹理 | `src/cesium/marker-icons.js`（`sceneIcons()`） |
| 场景旁白 | `public/assets/audio/narration-3m34s.mp3`、`scenes.json` 的 `narration`、`BattleScene` 所在 store 的旁白函数；说明见 `NARRATION.md` |
| 自动部署 | `.github/workflows/sync-and-deploy.yml` |

## 4. 验证命令

```bash
npm run build
py -3 preview.py --port 4199 --no-browser
# 浏览器打开 http://127.0.0.1:4199/
```

浏览器检查：

- 15 场景逐场：镜头、卡片、符号、路线生长、退出恢复；
- 23 步逐条：标记、路线、侧栏、相机；
- 公网：https://sidu-chishui-cesium.netlify.app
- 无控制台错误；页面无 `.cesium-viewer-bottom` / `.map-credit` / `.scene-fade` 可见元素。

自动部署验证：

```bash
git push origin master
# 或 GitHub Actions 手动 workflow_dispatch
```

- Gitee：`origin https://gitee.com/li-longzhou/sidu-chishui-cesium.git`
- GitHub：`github https://github.com/Ll1z/sidu-chishui-cesium.git`
- 两个 Actions Secret：`NETLIFY_AUTH_TOKEN`、`SYNC_TOKEN`（后者需 `repo` + `workflow` 权限）。

## 5. 上下文压缩风险与规避

**原则：仓库文档和 git 是持久真相源，对话摘要不是。**

1. 每次阶段性完成后更新 `PROJECT_STATUS.md`；跨天/换设备前更新本 `HANDOFF.md`。本会话已完成 P1 收尾并写入本文件。
2. 若上下文被压缩或换新会话：
   - 先读 `AGENTS.md` → `PROJECT_STATUS.md` → 本文件 → `README.md`；
   - 再执行 `git log --oneline -10`、`git status`、`git remote -v`，核对当前 HEAD 与线上 Netlify message 是否一致；
   - 实际运行 `npm run build` 并打开页面验证，不凭摘要判断“已经完成”。
3. 不把 token/密码写进仓库或聊天摘要：现有 token 只在 GitHub Secrets / 本机 Netlify CLI 凭据里；需要新建时由用户提供临时 PAT，用完撤销。
4. 本机 `.tmp/` 有截图和浏览器回归脚本（如 `p1-test.mjs`、`scene-all.mjs`、`allsteps.mjs`、`u1-test.mjs`），属于本机临时产物，不随仓库分发；其他设备可按 `PROJECT_STATUS.md` 的验证清单重新检查。
5. 任何新改动若涉及史实（日期、地点、部队、路线），先查公开史料再改；新增视觉/镜头仅作示意，UI 与文档必须明确标注。

## 6. 最近关键提交

```text
0d809bd feat: 完成 P1 场景增强剩余项
be30584 feat: 无黑屏相机跟随转场、镜头缓动与水印移除
1e789cb feat: P1 场景增强——符号系统、多镜头与生长同步
51cb466 docs: 记录 P1 场景增强与部署验证
9dac643 docs: 完善自动部署与 SYNC_TOKEN 说明
```

最新提交以 `git log --oneline -5` 为准。
