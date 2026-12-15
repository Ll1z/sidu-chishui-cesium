# 项目现状与后续计划

> 文档基线：`master` @ `47231a2`
> 更新时间：2026-12-15
> 仓库：<https://gitee.com/li-longzhou/sidu-chishui-cesium>
> 在线演示：<https://sidu-chishui-cesium.netlify.app>
> 项目记忆/agent 上手：见 [AGENTS.md](AGENTS.md)

## 1. 一句话现状

项目已经形成**可运行、可交互、已推送 Gitee、已有正式公网演示与自动部署**的双模式版本：

- **战役推演**：4 个阶段、23 个可自由浏览的步骤，是内容基本盘。
- **场景演示**：15 个 FILE 镜头场景的可交互版本，具备场景镜头、高程夸张、说明卡、数据条、时间轴特效、平滑转场和行军线逐段生长。
- **历史表达**：路线按 GeoJSON 日期分步显示，关键地名/渡口坐标已校正；意图箭头、总览路线等明确标注为“示意/非实际路线”。
- **工程状态**：`npm run build` 通过；浏览器回归过 15 场景和 23 步；移动端 390×844 场景布局可用。
- **在线演示**：站点已改名为 `sidu-chishui-cesium`，用户已认领：<https://sidu-chishui-cesium.netlify.app>。
- **自动部署**：Gitee `master` → GitHub 镜像 `Ll1z/sidu-chishui-cesium` → GitHub Actions（每 5 分钟同步检查）→ Netlify；Gitee push 后通常约 5–10 分钟自动上线。

本地开发/演示服务仍可使用 `http://127.0.0.1:4199/`。

---

## 2. 当前已经完成的内容

### 2.1 基础工程与地图

- Vue 3.5 `<script setup>` + Vite 7 + 原生 CSS。
- CesiumJS 1.130.1 以 vendored 方式放入 `public/vendor/Cesium`，不依赖 npm 包。
- 单模块 `shallowReactive` store：`src/stores/battle-map.js`，没有 Pinia/Router。
- 历史地貌底图 + 区域底图 + 地形数据；天地图现代影像作为可选图层，默认关闭。
- 路线端点吸附到校正后的城镇/渡口，Chaikin 平滑，深色描边 + 宽幅光晕 + 法线箭头。
- 面状集结地域使用斜线/交叉线填充，防御线使用虚线核心 + 防御带。
- 地名标签去重、路线单位标签去重、标记节点不再重复地名。
- 修复过贴地折线切换 show 导致 Cesium GroundPolyline 批次异常的问题；当前通过按步骤重建路线规避。

### 2.2 23 步战役推演

`public/data/operations.json`：

- 4 个阶段：一渡、二渡、三渡、四渡。
- 23 个步骤（6 / 5 / 5 / 7）。
- 每步包含：日期、类型、摘要、战略意图、战术动作、红军/国民党军参战部队、战果、公开史料来源。
- 每步通过 `dates` 精确匹配 GeoJSON 的 `日期` 字段，避免把整阶段路线一次性铺满。
- 每步可配置 `categories`，只显示相关图层。
- 独立 `camera`、`markers`、`phases`；部分步骤有 `intentArrow`、`battleArea`、`annotations`。
- 底部播放器：上一步/播放/下一步/分段跳转/倍速；键盘空格、左右方向键。
- 右侧栏：阶段说明、当前步骤详情、战斗阶段、参战部队、兵力对比、史料依据。
- 底部阶段时间轴：可切换四个阶段和步骤。
- 地图工具：复位当前步骤、缩放、俯视/倾斜切换、图例与详情。

### 2.3 15 场景演示

`public/data/scenes.json`：

- 15 个场景对应 FILE 的 S01–S15。
- 每场包含：`camera`、`duration`、`exaggeration`、`caption`、`data`、`labels`、`lines`、`areas`、`categories`、`hideRoutes`、`hideMarkers`、`detailBase`、`overview`、`effects`。
- 场景模式隐藏右侧栏和阶段时间轴，只保留场景卡、场景控制台和地图；地图仍可缩放/旋转。
- 顶部模式切换：场景演示 / 战役推演；退出场景恢复进入前的阶段和步骤。
- `SceneIntro.vue`：场景标题、副标题、说明、数据条。
- `ScenePlayer.vue`：上一场/播放/下一场、15 段进度、倍速、退出；支持空格、左右方向键、Esc。
- 场景卡入场动画、转场遮罩、相机飞行。
- 场景总览 S14：按阶段选取代表路线并用分阶段颜色区分，其他路线降透明度。
- 场景标注会抑制普通地名/路线标签，避免画面文字打架。
- 远景场景隐藏局部地形图层，避免地形图矩形边界露出。

### 2.4 场景时间轴与动画

已实现的时间轴特效：

- S03 青杠坡口袋面按时间收紧（6000 → 3200 → 2400）。
- S04 敌军标签从“4 个团”跳到“8 个团（增援）”。
- S05 / S10 浮桥线逐次出现。
- S11 隐蔽集结区、佯动古蔺线按时间出现。
- S13 鸭溪—白腊坎封锁线按时间出现。
- S14 一渡 → 二渡 → 三渡 → 四渡逐阶段高亮。
- S07 / S09 按时间触发相机推近/俯视。

平滑转场：

- 场景切换：**0.38s 淡入遮罩 + 1.9s 相机飞行 + 淡出**，转场期间暂停场景计时。
- 行军线：每一步/每场选取最多 **3 条红军主行动路线**，用 `PolylineCollection` + `PolylineGlow` 做约 **2.4s** 从起点逐段延伸，前端带光点。
- 场景标注线（浮桥/佯动/封锁）：约 **1.2s** 从起点生长。
- 动画在地图瓦片加载、转场遮罩、页面隐藏时暂停，避免用户没看到画面动画就播完。
- 没有采用“每条路线每帧重建 Entity”的方案，因为实测会严重卡顿；主路线用轻量 primitive。

### 2.5 史实与坐标校正

已按公开史料修正/校验过的内容：

- 皎平渡、树桔渡坐标；红九军团单独渡江，不混入中央红军主力。
- 遵义、青杠坡、土城、元厚、太平渡、二郎滩、茅台、娄山关等关键点坐标。
- 四渡阶段若干日期和部队调动（如 4 月 1–5 日行动、孙渡东援时间、清水江佯动、西进云南路线）。
- 部分战斗/会议地点移到公开位置，并在 UI 中区分“实际路线”和“意图/示意方向”。
- 详细来源写在 `README.md` 末尾“史实依据”和 `operations.json.sources`。

### 2.6 文档、仓库与素材

- `README.md`：功能、视觉、数据、运行方式、场景模式、底图、史实依据。
- `AGENTS.md`：给后续 agent 的快速上手/约束/验证清单。
- `PROJECT_STATUS.md`：本文件。
- `FILE/`：用户提供的 15 镜脚本、字幕、素材说明、3:34 配音，已按要求纳入仓库。
- 开源许可：**MIT License**，见根目录 [LICENSE](LICENSE)。
- Gitee 仓库已推送：`master` 跟踪 `origin/master`。
- GitHub 镜像：<https://github.com/Ll1z/sidu-chishui-cesium>（由 Actions 从 Gitee 同步）。
- 在线演示：<https://sidu-chishui-cesium.netlify.app>（Netlify 正式站点名，`dist/` 约 40.9 MB）。
- 自动部署：`.github/workflows/sync-and-deploy.yml`，已实跑成功；`NETLIFY_AUTH_TOKEN`（Netlify 部署）和 `SYNC_TOKEN`（GitHub repo+workflow 权限，用于镜像推送）存于 GitHub Actions Secret。
- 当前工作树干净。

### 2.7 已做过的验证

- `npm run build` 通过。
- 15 个场景逐场运行，0 控制台错误。
- 23 个推演步骤全量回归，0 控制台错误。
- 场景切换、退出场景恢复推演、键盘控制验证。
- 移动端 390×844 场景模式布局验证。
- 行军线逐段生长实测：点序列从 2 → 4 → 9 → 25 → 28 逐步推进。
- Gitee 仓库页面 HTTP 200，远端 `master` 指向当前提交。
- Netlify 正式站点、GitHub 镜像、Gitee 仓库三个地址均 HTTP 200。
- 2026-12-15 自动部署实跑成功：
  - 首次实跑（run `49449801676`）：同步 → Node 22 → `npm ci` → build → Netlify deploy，全部成功。
  - 同步验证（run `49450070812`）：Gitee 新提交 `bc7cbde` 被 Actions 同步到 GitHub 镜像并重新构建部署；GitHub `master` 与 Gitee 一致。
  - 权限修复（run `49450266297` 失败后）：默认 `GITHUB_TOKEN` 无 `workflow` 权限，无法回写 workflow 文件；改用带 `repo` + `workflow` 权限的 `SYNC_TOKEN` 后，run `49450411819` 全流程成功。
  - 最新实跑（run `49450411819`）：三个仓库指向 `47231a2`；Netlify 于 2026-12-15T02:53:09Z 发布，message 为 `Auto deploy from Gitee (47231a2...)`。

---

## 3. 当前没有做 / 明确边界

### 3.1 在线部署

- 正式站点：<https://sidu-chishui-cesium.netlify.app>，Netlify 项目名 `sidu-chishui-cesium`，已认领。
- 自动部署：Gitee `master` → GitHub 镜像 `Ll1z/sidu-chishui-cesium` → GitHub Actions（每 5 分钟检查一次）→ `npm ci && npm run build` → Netlify CLI 部署；也支持 GitHub Actions 手动 `workflow_dispatch`。
- 已验证：手动 dispatch 全流程成功，Gitee 新提交可同步到 GitHub 并重新构建、部署；最新产物 message 与 Gitee SHA 一致（`47231a2`）。
- 需要的 Secret：`NETLIFY_AUTH_TOKEN`、`SYNC_TOKEN`（GitHub 令牌，`repo` + `workflow` 权限；默认 `GITHUB_TOKEN` 不能更新 workflow）。
- Netlify 不能直接连接 Gitee，所以采用 GitHub 镜像 + Actions；Gitee 仍是主仓库/内容源头。
- 待做：自定义域名、缓存与压缩策略、首屏/底图耗时记录；移动端公网复测。

### 3.2 场景表现尚未完全对齐 FILE

FILE 是 4:04 成片/3:34 配音的后期规范，交互版刻意没有做完整视频化。尚未完成：

- 渡口脉冲环、隘口黄色三角、盐船图标等 FILE 符号系统。
- 路线上的标签/箭头在生长时的同步延迟（目前主路线延伸，标签和箭头已有但未逐帧延迟）。
- S07/S09 场景内的多段镜头切分（目前是相机效果，不是严格多镜头）。
- S10 盐船、枯水、昼渡等素材化表现。
- S05/S10 浮桥的“逐桥点亮”目前是线生长，不是完整桥体/船体素材。
- S14 总览是每阶段代表路线，不是全部路线同时铺开。
- 其余路线没有逐条生长，只在转场遮罩下统一淡入，这是性能取舍。

### 3.3 后期音视频

- 没有配音播放、SRT 字幕、素材收集卡、录屏、4:04 成片导出。
- FILE 的配音文件已在仓库里，但没有接入播放器。
- 如果做录屏/剪辑，应该作为独立后期流程，不要在交互页面里硬编码成视频。

### 3.4 工程质量

- 没有自动化测试套件、没有 CI、没有 lint/format/typecheck。
- 浏览器回归脚本目前在本地 `.tmp` 下，未随仓库分发。
- 没有错误监控、没有加载性能埋点。
- 没有 Gitee Pages 自动构建。

### 3.5 历史内容

- 现有 23 步以公开资料校验为主，但不是学术定本；日期/部队/路线仍建议继续做来源复核。
- 路线坐标沿用工程原有 GeoJSON，只做了关键端点校正；不代表每一段都经过测绘级校验。
- 场景 S14 的总览是简化表达，不能当作“完整路线全集”。

---

## 4. 接下来建议做什么

### P0：部署正式化与稳定化

1. **在线部署与自动部署（已完成基础版）**
   - 正式站点：<https://sidu-chishui-cesium.netlify.app>（已改名、已认领）。
   - 自动链路：Gitee → GitHub 镜像 → GitHub Actions → Netlify，约 5–10 分钟自动上线。
   - 待做：绑定自定义域名、缓存策略、增加部署后自动冒烟检查。

2. **部署回归（已完成主体）**
   - 已对旧/新公网地址验证：15 场景 + 23 步 + 退出场景，0 控制台错误。
   - 待做：移动端在公网环境再跑一遍，记录首屏/底图加载耗时。

3. **仓库工程化**
   - 已有 GitHub Actions 自动部署 workflow；待补构建/数据检查。
   - 考虑把本地 `.tmp` 的 15 场景/23 步浏览器回归脚本整理进 `tests/e2e`（需要先决定是否引入 Playwright）。
   - 添加 `.editorconfig` / 格式化脚本（可选）。

### P1：把场景表现再拉近 FILE

按“视觉收益 / 成本”排序：

1. **FILE 符号系统**
   - 渡口脉冲环（需要可复用的脉冲 primitive，而不是每帧重建）。
   - 隘口黄色三角标记。
   - 盐船/昼渡图标、关键点位小图标。
   - 路线编号 1/2/3/4 与“上一场路线降透明度”。

2. **同步生长细节**
   - 让路线标签、箭头在路线生长到附近后再出现。
   - 对 S05/S10 浮桥做“桥体/船体”素材，而不是单根金线。
   - S03 口袋收紧时同步更新标签/说明。

3. **多镜头场景**
   - S07：河谷 → 二郎滩窄岸 → 背水方向。
   - S09：关前仰视 → 小尖山俯视 → 关南沟谷。
   - 用 `scenes.json` 的 `effects[].camera` 做镜头切分，避免拆成多个场景。

4. **S14 总览**
   - 从“每阶段最多 2 条代表路线”升级为“完整路线分层 + 逐阶段高亮”。
   - 注意性能：先做 primitive 批量绘制，不要直接恢复 Entity 全量生长。

### P2：内容与史料深化

1. 对 23 步逐条做一次来源复核，重点是日期、部队番号、战斗地点和战果。
2. 对 `intentArrow`、`annex/示意的路线` 做统一图例，避免误读。
3. 增补关键战斗的公开史料来源链接（目前已有来源，但可继续补齐）。
4. 如需扩展到 4 月以后/更完整的战略转移，需要单独立项，不要偷偷塞进当前 23 步。

### P3：后期视频化（可选，不属于交互页面）

如果最终还要 FILE 的 4:04 成片：

1. 配音 + SRT 字幕对齐。
2. 素材卡片、地形特写、战斗示意素材。
3. 录屏/合成/剪辑流程。
4. 成片与交互版共用 `scenes.json`/路线数据，避免两套内容漂移。

---

## 5. 下一阶段的验收标准（建议）

### 在线部署完成

- [x] 公网 URL 可打开：<https://sidu-chishui-cesium.netlify.app>。
- [ ] `npm ci && npm run build` 在干净环境成功（本地 `npm run build` 已验证）。
- [x] 15 场景逐场无控制台错误（公网地址已回归）。
- [x] 23 步逐条无控制台错误（公网地址已回归）。
- [ ] 手机 390×844 可完成一次场景播放和退出（本地已测；公网待复测）。
- [ ] 首屏/底图/地形加载时间有记录，且可接受。
- [x] Gitee push 后能自动同步、构建并部署（GitHub Actions 手动 dispatch 已实跑并验证 Gitee→GitHub 同步；定时 cron 使用同一 workflow）。

### 场景表现增强

- [ ] 渡口/隘口/盐船等 FILE 符号有统一实现，不是临时文字。
- [ ] 场景标注线与路线标签出现时机同步。
- [ ] S07/S09 至少各有一个场景内镜头变化。
- [ ] S14 总览不会因为路线过多明显掉帧。

### 工程化

- [ ] CI 至少包含 build。
- [ ] 浏览器回归脚本/说明进入仓库。
- [ ] 关键数据文件修改有验证清单。

---

## 6. 需要用户确认的决策

1. **自定义域名**：是否需要绑定自己的域名（如 `sidu-chishui.example`）？不绑定则继续用 `sidu-chishui-cesium.netlify.app`。
2. **自动部署频率**：当前每 5 分钟检查一次；若需要 Gitee push 后秒级上线，可改用 Gitee Go 直接触发 Netlify 部署。
3. **下一步优先级**：先补场景符号/多镜头，还是先做史料逐条复核？
4. **视频化范围**：是否还要做 FILE 的 4:04 成片和 3:34 配音版？如果做，交付格式是什么？
5. **史料深度**：是否需要逐条来源附录，还是保持当前公开史料概述即可？

---

## 7. 相关文档

- [README.md](README.md)：完整功能、视觉、底图、史实依据。
- [AGENTS.md](AGENTS.md)：其他设备/agent 的快速上手与修改约束。
- [public/data/operations.json](public/data/operations.json)：23 步推演数据。
- [public/data/scenes.json](public/data/scenes.json)：15 场景数据。
- [FILE/](FILE/)：用户提供的 15 镜脚本、字幕、素材说明、配音。

---

## 8. 本轮相关提交

```text
47231a2 ci: 使用带 workflow 权限的 SYNC_TOKEN 同步镜像
c765afd ci: 自动部署消息使用 Gitee SHA 并记录验证结果
bc7cbde docs: 记录自动部署实跑与正式站点状态
594a03d ci: 清理 workflow 注释，避免非 ASCII 影响解析
0dddd4b ci: 接入 Gitee→GitHub→Netlify 自动部署
6bc8196 chore: 忽略 Netlify 本地部署状态
eac5db5 docs: 添加 MIT 开源许可证
1d58f93 docs: 增加项目现状与后续计划
bc0c513 docs: 补充 Gitee 仓库地址与远程说明
adf1b4f docs: 收录 FILE 创作素材与项目记忆
52e9ff6 docs: 添加项目记忆与 agent 上手说明
2665c89 feat: 平滑场景转场与行军线逐段生长
0f7a464 feat: 增加场景时间轴特效与逐阶段总览
```
