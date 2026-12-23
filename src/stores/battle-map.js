import { S07Stage } from "../cesium/river-table.js";
import { TacticalOverlay } from "../cesium/tactical-overlay.js";
import { directShot, shotAt } from "../cesium/director.js";
import { computed, shallowReactive } from "vue";
import { loadCampaign } from "../cesium/data.js";
import { loadTerrain } from "../cesium/terrain.js";
import { createViewer, frameStage, frameStep, setSceneMood } from "../cesium/viewer.js";
import { BattleScene } from "../cesium/battle-scene.js";
import { loadArrowIcons } from "../cesium/route-animation.js";
import { loadMarkerIcons } from "../cesium/marker-icons.js";
import {
  featureCategory,
  layerLegend,
  routeStyles,
} from "../cesium/layers.js";
import { assetUrl } from "../cesium/assets.js";

/**
 * 单页应用只维护一个 Cesium 场景，因此用模块级 state 作为轻量 store。
 * Cesium 对象放在 shallowReactive 顶层，避免 Vue 深度代理原生对象。
 */
const state = shallowReactive({
  viewer: null,
  battle: null,
  stages: [],
  operationStages: [],
  sources: [],
  balance: null,
  activeIndex: 0,
  ready: false,
  entered: false,
  tilted: true,
  motion: true,
  selected: null,
  panelOpen: false,
  northRotation: 0,
  error: "",
  loadingMap: true,
  mapReady: false,
  loadProgress: 0,
  loadPhase: "正在准备加载",
  layerVisibility: {},
  basemapAvailable: false,
  basemap: { imagery: false, labels: false, boundaries: false },
  stepIndex: 0,
  stepPlaying: false,
  stepElapsed: 0,
  stepDuration: 9000,
  stepSpeed: 1,
  scenes: [],
  sceneMode: false,
  manualCamera: false,
  sceneIndex: 0,
  scenePlaying: false,
  sceneElapsed: 0,
  sceneSpeed: 1,
  narrationEnabled: true,
  narrationPlaying: false,
  narrationAvailable: false,
  narrationBlocked: false,
});

let campaign = null;
let assetsPromise = null;
let initPromise = null;
let cleanups = [];
let basemapLayers = null;
let detailLayer = null;
let markerIndex = new Map();
let stepLastTick = 0;
let sceneLastTick = 0;
let sceneEffectIndex = 0;
let sceneReturn = null;
let sceneBridge = null;
let lastPoseTime = -1;
let loadFallbackTimer = null;
const GHOST_SCENES = new Set([
  "S03",
  "S04",
  "S05",
  "S06",
  "S08",
  "S09",
  "S10",
  "S11",
  "S12",
  "S13",
]);
let tileMaxRemaining = 0;
let narrationAudio = null;
let narrationVolume = 0.9;

function sceneStartMs(index = state.sceneIndex) {
  let total = 0;
  for (let i = 0; i < index; i += 1) total += state.scenes[i]?.duration || 0;
  return total;
}

function narrationTarget() {
  return (sceneStartMs() + state.sceneElapsed) / 1000;
}

function syncNarrationTime() {
  if (!narrationAudio) return;
  const target = narrationTarget();
  const duration = Number.isFinite(narrationAudio.duration)
    ? narrationAudio.duration
    : null;
  const safeTarget = duration
    ? Math.min(target, Math.max(0, duration - 0.08))
    : target;
  try {
    if (Math.abs(narrationAudio.currentTime - safeTarget) > 0.06)
      narrationAudio.currentTime = safeTarget;
  } catch {
    // 元数据尚未就绪时跳过定位，loadedmetadata 后会自动补齐。
  }
  narrationAudio.playbackRate = state.sceneSpeed;
}

function stopNarration() {
  if (!narrationAudio) return;
  narrationAudio.pause();
  state.narrationPlaying = false;
}

function handleNarrationFailure(error) {
  state.narrationPlaying = false;
  // 浏览器自动播放限制：先关闭旁白，用户点“旁白”按钮时可在手势内重新开启。
  if (error?.name === "NotAllowedError") {
    state.narrationEnabled = false;
    state.narrationBlocked = true;
  }
}

function attemptNarration() {
  if (
    !narrationAudio ||
    !state.narrationEnabled ||
    !state.narrationAvailable
  )
    return;
  syncNarrationTime();
  const promise = narrationAudio.play();
  if (promise?.then)
    promise
      .then(() => {
        if (!state.sceneMode || !state.scenePlaying || !state.narrationEnabled)
          stopNarration();
      })
      .catch(handleNarrationFailure);
}

function startNarrationAtScene() {
  if (!narrationAudio) return;
  if (
    !state.narrationEnabled ||
    !state.scenePlaying ||
    !state.narrationAvailable
  ) {
    stopNarration();
    return;
  }
  attemptNarration();
}

function playNarrationIfPlaying() {
  if (
    !state.sceneMode ||
    !state.scenePlaying ||
    state.loadingMap
  ) {
    stopNarration();
    return;
  }
  attemptNarration();
}

function toggleNarration(force) {
  if (!state.narrationAvailable) return;
  const next = typeof force === "boolean" ? force : !state.narrationEnabled;
  state.narrationEnabled = next;
  state.narrationBlocked = false;
  if (!next) {
    stopNarration();
    return;
  }
  playNarrationIfPlaying();
}

function setupNarration(config = null) {
  stopNarration();
  narrationAudio = null;
  state.narrationAvailable = false;
  state.narrationPlaying = false;
  state.narrationBlocked = false;
  state.narrationEnabled = config?.enabledByDefault !== false;
  if (!config?.src) return;
  narrationVolume = config.volume ?? 0.9;
  narrationAudio = new Audio(assetUrl(config.src));
  narrationAudio.preload = "auto";
  narrationAudio.volume = narrationVolume;
  narrationAudio.addEventListener("play", () => {
    state.narrationPlaying = true;
  });
  narrationAudio.addEventListener("pause", () => {
    state.narrationPlaying = false;
  });
  narrationAudio.addEventListener("ended", () => {
    state.narrationPlaying = false;
  });
  narrationAudio.addEventListener("loadedmetadata", () => {
    state.narrationAvailable = true;
    if (state.sceneMode && state.scenePlaying && state.narrationEnabled)
      startNarrationAtScene();
  });
  narrationAudio.addEventListener("error", () => {
    state.narrationAvailable = false;
    state.narrationEnabled = false;
    state.narrationPlaying = false;
  });
  state.narrationAvailable = true;
}

function setLoadProgress(value, phase) {
  const next = Math.max(
    state.loadProgress,
    Math.min(100, Math.round(value)),
  );
  state.loadProgress = next;
  if (phase) state.loadPhase = phase;
}

const activeStage = computed(() => state.stages[state.activeIndex] ?? null);

const stageOperation = computed(
  () => state.operationStages[state.activeIndex] ?? null,
);

const stageSteps = computed(() => stageOperation.value?.steps ?? []);

const activeStep = computed(
  () => stageSteps.value[state.stepIndex] ?? null,
);

const stepCount = computed(() => stageSteps.value.length);

const stepLabel = computed(() => {
  if (!stepCount.value) return "";
  const pad = (value) => String(value).padStart(2, "0");
  return pad(state.stepIndex + 1) + " / " + pad(stepCount.value);
});

const stepProgress = computed(() =>
  activeStep.value
    ? Math.min(1, state.stepElapsed / state.stepDuration)
    : 0,
);

const activeScene = computed(
  () => state.scenes[state.sceneIndex] ?? null,
);

const sceneCount = computed(() => state.scenes.length);

const sceneProgress = computed(() => {
  if (!activeScene.value) return 0;
  return Math.min(1, state.sceneElapsed / (activeScene.value.duration || 1));
});

const sceneLabel = computed(() => {
  if (!sceneCount.value) return "";
  const pad = (value) => String(value).padStart(2, "0");
  return pad(state.sceneIndex + 1) + " / " + pad(sceneCount.value);
});

const summaryParts = computed(() => {
  if (!activeStage.value) return [];
  return activeStage.value.description
    .split("==")
    .map((text, index) => ({ text, bold: index % 2 === 1 }));
});

const layers = computed(() =>
  layerLegend.map(([name, icon]) => ({
    name,
    icon,
    visible: state.layerVisibility[name] !== false,
  })),
);

const basemapItems = computed(() => {
  if (!state.basemapAvailable || !basemapLayers) return [];
  return [
    { id: "imagery", name: "现代卫星影像", chip: "卫" },
    { id: "labels", name: "现代行政注记", chip: "注" },
    { id: "boundaries", name: "现代省级界线", chip: "界" },
  ]
    .filter((item) => Boolean(basemapLayers[item.id]))
    .map((item) => ({ ...item, visible: state.basemap[item.id] }));
});

const selectedInfo = computed(() => {
  const feature = state.selected;
  if (!feature) return null;
  const attributes = feature.properties ?? {};
  const title =
    attributes.name || attributes.事件 || attributes.type || "战役标记";
  const fields = [
    attributes.type,
    attributes.日期,
    attributes.事件,
    attributes.说明,
  ];
  return {
    title,
    text: [...new Set(fields.filter(Boolean))].join(" · "),
  };
});

const rangeText = computed(() =>
  activeStage.value ? "1935 年 " + activeStage.value.date : "",
);

const stepText = computed(() => {
  if (!state.stages.length) return "";
  const pad = (value) => String(value).padStart(2, "0");
  return pad(state.activeIndex + 1) + " / " + pad(state.stages.length);
});

function loadAssets() {
  if (!assetsPromise) {
    assetsPromise = (async () => {
      setLoadProgress(6, "正在读取战役数据");
      const campaignData = await loadCampaign();
      setLoadProgress(30, "正在加载地形与图标");
      const terrainPromise = loadTerrain().then((terrain) => {
        setLoadProgress(44, "地形数据已就绪");
        return terrain;
      });
      const iconsPromise = loadArrowIcons(routeStyles).then((icons) => {
        setLoadProgress(50, "路线图标已就绪");
        return icons;
      });
      const markerPromise = loadMarkerIcons().then((markerIcons) => {
        setLoadProgress(54, "场景图标已就绪");
        return markerIcons;
      });
      const [terrain, icons, markerIcons] = await Promise.all([
        terrainPromise,
        iconsPromise,
        markerPromise,
      ]);
      setLoadProgress(58, "资源已就绪，正在初始化三维地图");
      return {
        campaign: campaignData,
        terrain,
        icons,
        markerIcons,
      };
    })().catch((error) => {
      assetsPromise = null;
      throw error;
    });
  }
  return assetsPromise;
}

function resolveMarkers(markers = []) {
  return markers
    .map((marker) => {
      const coordinates =
        marker.lon !== undefined && marker.lat !== undefined
          ? [marker.lon, marker.lat]
          : markerIndex.get(marker.name);
      return coordinates ? { ...marker, coordinates } : null;
    })
    .filter(Boolean);
}

function wire(viewer, battle) {
  if (battle.march) battle.march.clock = () => {
    if (!state.sceneMode) {
      const manual = !state.stepPlaying && !state.stepElapsed;
      return [manual ? performance.now() - battle.march.started : state.stepElapsed,
        state.stepDuration, manual || state.stepPlaying];
    }
    const delay = activeScene.value?.marchDelay ?? 0;
    const dur = activeScene.value?.duration ?? 9000;
    return [Math.max(0, state.sceneElapsed - delay), Math.max(2000, dur - delay), state.scenePlaying];
  };
  viewer.screenSpaceEventHandler.setInputAction(
    ({ position }) => {
      const picked = viewer.scene.pick(position);
      selectFeature(battle.march?.pickBadge(position) ?? battle.featureForEntity.get(picked?.id) ?? battle.march?.pick(position) ?? null);
    },
    window.Cesium.ScreenSpaceEventType.LEFT_CLICK,
  );

  const takeControl = () => {
    if (state.sceneMode) {
      state.manualCamera = true;
      sceneBridge = null;
    }
  };
  for (const event of ["pointerdown", "wheel"]) {
    viewer.canvas.addEventListener(event, takeControl, { passive: true });
    cleanups.push(() => viewer.canvas.removeEventListener(event, takeControl));
  }
  const tick = () => {
    battle.revealPaused = state.loadingMap || document.hidden || (state.sceneMode && !state.scenePlaying);
    battle.animation.paused = battle.revealPaused;
    if (
      battle.animation.open &&
      battle.animation.moving &&
      !document.hidden
    )
      viewer.scene.requestRender();
  };
  viewer.clock.onTick.addEventListener(tick);

  const stepTick = () => {
    if (
      !state.stepPlaying ||
      !state.entered ||
      document.hidden ||
      !activeStep.value
    ) {
      stepLastTick = 0;
      return;
    }
    const now = performance.now();
    if (!stepLastTick) stepLastTick = now;
    const delta = Math.min(0.25, (now - stepLastTick) / 1000);
    stepLastTick = now;
    state.stepElapsed += delta * 1000 * state.stepSpeed;
    if (state.stepElapsed >= state.stepDuration) {
      if (state.stepIndex < stageSteps.value.length - 1) {
        goStep(state.stepIndex + 1, true, { keepPlaying: true });
      } else {
        state.stepElapsed = state.stepDuration;
        state.stepPlaying = false;
        stepLastTick = 0;
      }
    }
    viewer.scene.requestRender();
  };
  viewer.clock.onTick.addEventListener(stepTick);

  const sceneTick = () => {
    if (
      !state.sceneMode ||
      !state.scenePlaying ||
        document.hidden ||
      state.loadingMap ||
      !activeScene.value
    ) {
      sceneLastTick = 0;
      return;
    }
    const now = performance.now();
    if (!sceneLastTick) sceneLastTick = now;
    const delta = Math.min(0.25, (now - sceneLastTick) / 1000);
    sceneLastTick = now;
    state.sceneElapsed += delta * 1000 * state.sceneSpeed;
    applyDueSceneEffects();
    if (!state.manualCamera && state.sceneElapsed !== lastPoseTime) {
      directShot(viewer, battle, activeScene.value, state.sceneElapsed, sceneBridge);
      lastPoseTime = state.sceneElapsed;
    }
    if (state.narrationEnabled && narrationAudio && !narrationAudio.paused) {
      const target = narrationTarget();
      if (Math.abs(narrationAudio.currentTime - target) > 0.35) {
        try {
          narrationAudio.currentTime = target;
        } catch {
          // 忽略元数据切换时的瞬时定位失败。
        }
      }
      if (narrationAudio.playbackRate !== state.sceneSpeed)
        narrationAudio.playbackRate = state.sceneSpeed;
    }
    if (state.sceneElapsed >= activeScene.value.duration) {
      if (state.sceneIndex < state.scenes.length - 1) {
        loadScene(state.sceneIndex + 1, true, { keepPlaying: true, continuous: true });
      } else {
        stopNarration();
        state.sceneElapsed = activeScene.value.duration;
        state.scenePlaying = false;
        sceneLastTick = 0;
      }
    }
    viewer.scene.requestRender();
  };
  viewer.clock.onTick.addEventListener(sceneTick);

  const visibilityChange = () => {
    battle.animation.refresh();
    if (document.hidden) stopNarration();
    else playNarrationIfPlaying();
  };
  document.addEventListener("visibilitychange", visibilityChange);

  const tileProgress = (remaining) => {
    if (state.mapReady) return;
    if (remaining > 0) {
      tileMaxRemaining = Math.max(tileMaxRemaining, remaining);
      const ratio = 1 - remaining / tileMaxRemaining;
      setLoadProgress(78 + Math.round(ratio * 18), "正在加载地图影像");
      return;
    }
    state.mapReady = true;
    state.loadingMap = false;
    setLoadProgress(100, "地图已就绪");
    if (loadFallbackTimer) {
      clearTimeout(loadFallbackTimer);
      loadFallbackTimer = null;
    }
  };
  viewer.scene.globe.tileLoadProgressEvent.addEventListener(tileProgress);

  // 指北针随相机航向旋转；只在角度变化时写响应式状态。
  const north = () => {
    const heading = -viewer.camera.heading;
    if (Math.abs(heading - state.northRotation) > 0.0005)
      state.northRotation = heading;
  };
  viewer.scene.preRender.addEventListener(north);

  cleanups = [
    () => viewer.clock.onTick.removeEventListener(tick),
    () => viewer.clock.onTick.removeEventListener(stepTick),
    () => viewer.clock.onTick.removeEventListener(sceneTick),
    () => document.removeEventListener("visibilitychange", visibilityChange),
    () => viewer.scene.preRender.removeEventListener(north),
    () => viewer.scene.globe.tileLoadProgressEvent.removeEventListener(tileProgress),
  ];
}

async function doInit(container) {
  if (!container) throw new Error("缺少地图容器");
  state.error = "";
  state.loadingMap = true;
  state.mapReady = false;
  state.loadProgress = 0;
  state.loadPhase = "正在准备加载";
  tileMaxRemaining = 0;
  if (loadFallbackTimer) clearTimeout(loadFallbackTimer);
  loadFallbackTimer = null;
  const assets = await loadAssets();
  campaign = assets.campaign;
  state.stages = campaign.stages;
  state.operationStages = campaign.operations?.stages ?? [];
  state.sources = campaign.operations?.sources ?? [];
  state.balance = campaign.operations?.balance ?? null;
  state.scenes = campaign.scenes?.scenes ?? [];
  setupNarration(campaign.scenes?.narration ?? null);
  state.sceneMode = false;
  state.sceneIndex = 0;
  state.scenePlaying = false;
  state.sceneElapsed = 0;
  markerIndex = new Map();
  for (const feature of [
    ...campaign.shared.features,
    ...campaign.stages.flatMap((stage) => stage.collection.features),
  ]) {
    if (
      feature.geometry?.type === "Point" &&
      feature.properties?.name &&
      !markerIndex.has(feature.properties.name)
    )
      markerIndex.set(
        feature.properties.name,
        feature.geometry.coordinates,
      );
  }
  state.layerVisibility = Object.fromEntries(
    layerLegend.map(([name]) => [name, true]),
  );

  setLoadProgress(62, "正在初始化三维地图");
  const created = await createViewer(
    container,
    campaign.raster,
    assets.terrain,
    campaign.tianditu,
  );
  setLoadProgress(74, "正在准备地图影像");
  const viewer = created.viewer;
  basemapLayers = created.basemap;
  detailLayer = created.detailLayer;
  const battle = new BattleScene(
    viewer,
    assets.terrain,
    assets.icons,
    campaign.river,
    assets.markerIcons,
  );
  state.viewer = viewer;
  state.battle = battle;
  battle.tilted = state.tilted;
  state.stepIndex = 0;
  state.stepPlaying = false;
  state.stepElapsed = 0;
  state.basemapAvailable = Boolean(
    basemapLayers.imagery ||
      basemapLayers.labels ||
      basemapLayers.boundaries,
  );
  // 默认使用本地军事地形图，现代图层按需开启。
  // 离线或天地图不可用时，下层本地历史地貌底图自动兜底显示。
  const defaultBasemap = {
    imagery: false,
    labels: false,
    boundaries: false,
  };
  for (const id of ["imagery", "labels", "boundaries"]) {
    const layer = basemapLayers[id];
    if (layer) layer.show = defaultBasemap[id];
  }
  state.basemap = defaultBasemap;
  wire(viewer, battle);
  setLoadProgress(78, "正在加载地图影像");
  state.ready = true;
  loadFallbackTimer = setTimeout(() => {
    state.loadingMap = false;
    state.mapReady = true;
    setLoadProgress(100, "地图已就绪");
    loadFallbackTimer = null;
  }, 12000);

  // 保留宿主平台可调用的场景和选章入口。
  window.chishuiScene = {
    viewer,
    battle,
    loadStage,
    goStep,
    goScene: loadScene,
    enterSceneMode,
    exitSceneMode,
    state,
    basemap: basemapLayers,
    narration: () => narrationAudio,
  };
}

function init(container) {
  if (initPromise) return initPromise;
  if (state.viewer && !state.viewer.isDestroyed())
    return Promise.resolve(state.viewer);
  initPromise = doInit(container)
    .catch((error) => {
      console.error(error);
      state.loadPhase = "加载失败";
      state.error =
        "无法打开地图，请检查资源路径。详细信息：" + error.message;
    })
    .finally(() => {
      initPromise = null;
    });
  return initPromise;
}

function loadStage(index, animated = true, options = {}) {
  const battle = state.battle;
  const viewer = state.viewer;
  if (!campaign || !battle || !viewer) return;
  const stage = campaign.stages[index];
  if (!stage) return;

  // 共享地名是校正后的权威坐标；阶段文件里的同名点多为旧副本，
  // 按“名称 + 类别 + 类型”去重，避免同一地名出现两份错位标签。
  const locations = new Map();
  const shapes = [];
  for (const feature of [
    ...campaign.shared.features,
    ...stage.collection.features,
  ]) {
    if (!feature.geometry) continue;
    if (feature.geometry.type !== "Point") {
      shapes.push(feature);
      continue;
    }
    const key = JSON.stringify([
      feature.properties?.name,
      featureCategory(feature),
      feature.properties?.type,
    ]);
    if (!locations.has(key)) locations.set(key, feature);
  }

  battle.setStage([...locations.values(), ...shapes]);
  state.activeIndex = index;
  state.stepIndex = 0;
  state.stepPlaying = false;
  state.stepElapsed = 0;
  stepLastTick = 0;
  selectFeature(null);
  goStep(0, animated, options);
  viewer.scene.requestRender();
}

/**
 * 进入某一推演步骤：过滤路线、更新战役节点、按史实步骤的相机参数定位。
 */
function operationFrame(step) {
  const area = step?.battleArea;
  if (!area?.radius) return step;
  return { ...step, targetHeight: state.battle.elevation(area.lon, area.lat) };
}

function goStep(index, animated = true, options = {}) {
  const battle = state.battle;
  const viewer = state.viewer;
  if (!battle || !viewer) return;
  const steps = stageSteps.value;
  if (!steps.length) {
    battle.clearStep();
    battle.setStepMarkers([]);
    if (!options.skipCamera)
      frameStage(viewer, battle.features, state.tilted, animated);
    return;
  }
  const next = Math.max(0, Math.min(index, steps.length - 1));
  if (battle.march) battle.march.started = performance.now();
  state.stepIndex = next;
  state.stepElapsed = 0;
  state.stepPlaying = Boolean(options.keepPlaying);
  stepLastTick = 0;
  const step = steps[next];
  const activeDates = new Set(step.dates || []);
  const categories = Array.isArray(step.categories)
    ? new Set(step.categories)
    : null;
  if (detailLayer) detailLayer.show = step.detailBase !== false;
  battle.setStep(activeDates, categories);
  battle.setStepMarkers(resolveMarkers(step.markers), step);
  if (!options.skipCamera) {
    if (!frameStep(viewer, operationFrame(step), state.tilted, animated))
      frameStage(viewer, battle.features, state.tilted, animated);
  }
  selectFeature(null);
  viewer.scene.requestRender();
}

function toggleStepPlay() {
  if (!state.ready || !stageSteps.value.length) return;
  if (state.stepPlaying) {
    state.stepPlaying = false;
    stepLastTick = 0;
    return;
  }
  if (
    state.stepIndex === stageSteps.value.length - 1 &&
    state.stepElapsed >= state.stepDuration
  )
    goStep(0, true, { keepPlaying: true });
  state.stepPlaying = true;
  stepLastTick = 0;
  state.viewer?.scene.requestRender();
}

function applyDueSceneEffects() {
  const scene = activeScene.value;
  const battle = state.battle;
  if (!scene || !battle) return;
  battle.table?.update(state.sceneElapsed, scene);
  battle.tactical?.update(state.sceneElapsed, scene);
  const effects = scene.effects || [];
  while (
    sceneEffectIndex < effects.length &&
    state.sceneElapsed >= (effects[sceneEffectIndex].at || 0)
  ) {
    const effect = effects[sceneEffectIndex];
    sceneEffectIndex += 1;
    if (effect.setLabel) {
      battle.updateSceneLabel(effect.setLabel.id, effect.setLabel);
    }
    if (effect.resizeArea) {
      battle.resizeSceneArea(
        effect.resizeArea.id,
        effect.resizeArea.radius,
      );
    }
    if ("overviewStage" in effect) {
      battle.focusOverviewStage(effect.overviewStage);
    }
    if (effect.label) {
      battle.addSceneLabel(effect.label);
    }
    if (effect.line) {
      battle.addSceneLine(effect.line);
    }
    if (effect.route) {
      battle.addSceneRoute(effect.route);
    }
    if (effect.area) {
      battle.addSceneArea(effect.area);
    }
  }
}

/**
 * 场景演示：按 FILE 的 15 个镜头播放。
 * 与步骤推演共用同一张地图，但关闭步骤 UI，使用场景镜头、场景标注和可选高程夸张。
 */
function loadScene(index, animated = true, options = {}) {
  if (!state.ready || !state.scenes.length || !state.viewer) return;
  const next = Math.max(0, Math.min(index, state.scenes.length - 1));
  const prevScene = state.sceneMode ? activeScene.value : null;
  const prevIndex = state.sceneIndex;
  const prevElapsed = state.sceneElapsed;
  const nextSceneObj = state.scenes[next];
  if (animated && prevScene && nextSceneObj && prevScene.id !== nextSceneObj.id && state.battle) {
    const rawFrom = shotAt(prevScene, prevElapsed);
    const fromHeight =
      prevScene.camera.height != null
        ? rawFrom.height
        : state.battle.elevation(rawFrom.lon, rawFrom.lat) * (prevScene.exaggeration ?? 1);
    sceneBridge = {
      fromId: prevScene.id,
      fromPose: { ...rawFrom, height: fromHeight },
      duration: prevScene.id === "S07" || nextSceneObj.id === "S07" ? 750 : 1200,
    };
  } else {
    sceneBridge = null;
  }
  const carryGhosts =
    prevScene &&
    nextSceneObj &&
    next === prevIndex + 1 &&
    GHOST_SCENES.has(prevScene.id) &&
    GHOST_SCENES.has(nextSceneObj.id)
      ? (state.battle?.march?.snapshotRedRoutes() ?? [])
      : [];
  state.viewer.camera.cancelFlight();
  state.manualCamera = false;
  lastPoseTime = -1;
  if (!options.continuous) stopNarration();
  applyScene(next, { ...options, ghosts: carryGhosts });
}

function applyScene(index, options) {
  const battle = state.battle;
  const viewer = state.viewer;
  if (!battle || !viewer || !state.scenes.length) return;
  const scene = state.scenes[index];
  if ("verticalExaggeration" in viewer.scene)
    viewer.scene.verticalExaggeration = scene.exaggeration ?? 1;
  if (scene.stage !== state.activeIndex || !battle.features.length)
    loadStage(scene.stage, false, { skipCamera: true });
  if (state.stepIndex !== scene.step) goStep(scene.step, false, { skipCamera: true });
  state.sceneMode = true;
  state.sceneIndex = index;
  state.sceneElapsed = 0;
  state.scenePlaying = Boolean(options.keepPlaying ?? true);
  state.stepPlaying = false;
  stepLastTick = 0;
  sceneLastTick = 0;
  state.panelOpen = false;
  battle.setSceneMode(true);
  if (detailLayer) detailLayer.show = scene.detailBase !== false;
  if (scene.categories || scene.dates) {
    const step = state.operationStages[scene.stage]?.steps?.[scene.step];
    const dates = scene.dates || step?.dates || [];
    const cats = scene.categories || step?.categories;
    battle.setStep(new Set(dates), cats ? new Set(cats) : null);
  }
  const hiddenLayers = scene.hideAllLayers
    ? layerLegend.map(([name]) => name)
    : scene.hidePointLayers
      ? ["地名", "渡口与关隘"]
      : [];
  if (scene.hideAssembly)
    hiddenLayers.push("红军集结地域", "国民党军集结地域");
  battle.setSceneLayerMask(hiddenLayers);
  if (scene.hideRoutes) battle.setStep(new Set(), new Set());
  if (scene.hideMarkers) {
    battle.setStepMarkers([]);
  } else {
    const step = state.operationStages[scene.stage]?.steps?.[scene.step];
    if (step)
      battle.setStepMarkers(resolveMarkers(step.markers), {
        ...step,
        battleArea: null,
        annotations: [],
        intentArrow: null,
      });
  }
  battle.setOverview(
    scene.overview
      ? campaign.stages.map((item) => item.collection.features)
      : null,
  );
  battle.setSceneOverlays(scene);
  setSceneMood(viewer, scene.mood || "day");
  battle.march?.setGhosts(options.ghosts || []);
  if (scene.id === "S07") {
    battle.table ??= new S07Stage(viewer, battle);
    battle.table.show(scene);
  } else battle.table?.hide();
  battle.tactical ??= new TacticalOverlay(viewer, battle);
  battle.tactical.show(scene);
  sceneEffectIndex = 0;
  applyDueSceneEffects();
  directShot(viewer, battle, scene, 0, sceneBridge);
  selectFeature(null);
  if (!options.continuous || narrationAudio?.paused) startNarrationAtScene();
}

function enterSceneMode(index = 0) {
  if (!state.ready || !state.scenes.length) return;
  if (!state.sceneMode) {
    sceneReturn = {
      stage: state.activeIndex,
      step: state.stepIndex,
    };
  }
  state.sceneMode = true;
  state.stepPlaying = false;
  stepLastTick = 0;
  loadScene(index, true, { keepPlaying: true });
}

function exitSceneMode() {
  if (!state.battle || !state.viewer) return;
  state.manualCamera = false;
  sceneBridge = null;
  stopNarration();
  state.sceneMode = false;
  state.scenePlaying = false;
  sceneLastTick = 0;
  state.battle.table?.hide();
  state.battle.tactical?.hide();
  state.battle.march?.setGhosts([]);
  state.battle.setSceneMode(false);
  state.battle.setSceneLayerMask([]);
  if (detailLayer) detailLayer.show = true;
  state.battle.setSceneOverlays(null);
  setSceneMood(state.viewer, "day", 500);
  state.battle.setOverview(null);
  if ("verticalExaggeration" in state.viewer.scene)
    state.viewer.scene.verticalExaggeration = 1;
  const target = sceneReturn || {
    stage: state.activeIndex,
    step: state.stepIndex,
  };
  sceneReturn = null;
  loadStage(target.stage, false);
  goStep(target.step, false);
}

function nextScene() {
  if (!state.sceneMode) return;
  if (state.sceneIndex < state.scenes.length - 1)
    loadScene(state.sceneIndex + 1, true, { keepPlaying: true });
  else {
    state.scenePlaying = false;
    sceneLastTick = 0;
    stopNarration();
  }
}

function prevScene() {
  if (!state.sceneMode || state.sceneIndex <= 0) return;
  loadScene(state.sceneIndex - 1, true, { keepPlaying: state.scenePlaying });
}

function seekScene(index) {
  if (!state.sceneMode) return;
  loadScene(index, true, { keepPlaying: state.scenePlaying });
}

function toggleScenePlay() {
  if (!state.sceneMode || !state.scenes.length) return;
  if (state.scenePlaying) {
    state.scenePlaying = false;
    sceneLastTick = 0;
    stopNarration();
    return;
  }
  const duration = state.scenes[state.sceneIndex]?.duration || 0;
  if (
    state.sceneIndex === state.scenes.length - 1 &&
    state.sceneElapsed >= duration
  )
    loadScene(0, true, { keepPlaying: true });
  state.scenePlaying = true;
  sceneLastTick = 0;
  playNarrationIfPlaying();
  state.viewer?.scene.requestRender();
}

function cycleSceneSpeed() {
  state.sceneSpeed =
    state.sceneSpeed === 1 ? 1.5 : state.sceneSpeed === 1.5 ? 2 : 1;
  if (narrationAudio) narrationAudio.playbackRate = state.sceneSpeed;
}

function nextStep() {
  if (state.stepIndex < stageSteps.value.length - 1)
    goStep(state.stepIndex + 1, true);
}

function prevStep() {
  if (state.stepIndex > 0) goStep(state.stepIndex - 1, true);
}

function seekStep(index) {
  goStep(index, true);
}

function cycleStepSpeed() {
  state.stepSpeed = state.stepSpeed === 1 ? 1.5 : state.stepSpeed === 1.5 ? 2 : 1;
}

function enter() {
  const viewer = state.viewer;
  const battle = state.battle;
  if (!state.ready || !viewer || !battle) return;
  state.entered = true;
  state.stepPlaying = false;
  state.sceneMode = false;
  state.scenePlaying = false;
  battle.animation.open = true;
  if ("verticalExaggeration" in viewer.scene)
    viewer.scene.verticalExaggeration = 1;
  viewer.resize();
  loadStage(0, false);
}

function back() {
  state.manualCamera = false;
  stopNarration();
  state.entered = false;
  state.panelOpen = false;
  state.stepPlaying = false;
  state.sceneMode = false;
  state.scenePlaying = false;
  sceneLastTick = 0;
  stepLastTick = 0;
  if (!state.battle) return;
  state.battle.table?.hide();
  state.battle.setSceneMode(false);
  state.battle.setSceneLayerMask([]);
  if (detailLayer) detailLayer.show = true;
  state.battle.setSceneOverlays(null);
  state.battle.setOverview(null);
  if ("verticalExaggeration" in state.viewer.scene)
    state.viewer.scene.verticalExaggeration = 1;
  state.battle.animation.open = false;
  state.battle.animation.refresh();
}

function goStage(index) {
  loadStage(index);
}

function selectFeature(feature) {
  const battle = state.battle;
  if (!battle) return;
  battle.highlight(feature);
  state.selected = feature;
  if (feature && window.innerWidth <= 640) state.panelOpen = true;
  state.viewer.scene.requestRender();
}

function toggleLayer(category, visible) {
  const battle = state.battle;
  if (!battle) return;
  battle.toggle(category, visible);
  state.layerVisibility = { ...state.layerVisibility, [category]: visible };
  if (state.selected && featureCategory(state.selected) === category)
    selectFeature(null);
  state.viewer.scene.requestRender();
}

function toggleBasemap(id, visible) {
  const layer = basemapLayers?.[id];
  if (layer) layer.show = visible;
  state.basemap = { ...state.basemap, [id]: visible };
  state.viewer?.scene.requestRender();
}

function setMotion(value) {
  state.motion = value;
  if (!state.battle) return;
  state.battle.animation.moving = value;
  state.battle.animation.refresh();
  state.viewer.scene.requestRender();
}

function toggleTilt() {
  if (!state.battle || !state.viewer) return;
  state.tilted = !state.tilted;
  state.battle.tilted = state.tilted;
  if (activeStep.value)
    frameStep(state.viewer, operationFrame(activeStep.value), state.tilted, true);
  else
    frameStage(state.viewer, state.battle.features, state.tilted, true);
}

function resetView() {
  if (state.sceneMode && activeScene.value) {
    state.manualCamera = false;
    directShot(state.viewer, state.battle, activeScene.value, state.sceneElapsed);
    return;
  }
  if (!state.battle || !state.viewer) return;
  if (activeStep.value)
    frameStep(state.viewer, operationFrame(activeStep.value), state.tilted, true);
  else
    frameStage(
      state.viewer,
      state.battle.features,
      state.tilted,
      true,
    );
}

function zoomIn() {
  if (state.sceneMode) state.manualCamera = true;
  if (!state.viewer) return;
  state.viewer.camera.zoomIn(
    state.viewer.camera.positionCartographic.height * 0.32,
  );
}

function zoomOut() {
  if (state.sceneMode) state.manualCamera = true;
  if (!state.viewer) return;
  state.viewer.camera.zoomOut(
    state.viewer.camera.positionCartographic.height * 0.45,
  );
}

function togglePanel() {
  state.panelOpen = !state.panelOpen;
}

function destroy() {
  state.battle?.table?.dispose();
  stopNarration();
  narrationAudio = null;
  state.narrationPlaying = false;
  state.narrationAvailable = false;
  state.narrationBlocked = false;
  if (loadFallbackTimer) {
    clearTimeout(loadFallbackTimer);
    loadFallbackTimer = null;
  }
  state.manualCamera = false;
  for (const off of cleanups.splice(0)) {
    try {
      off();
    } catch {
      // 场景销毁阶段忽略已失效的监听器。
    }
  }
  const viewer = state.viewer;
  if (viewer && !viewer.isDestroyed()) viewer.destroy();
  state.viewer = null;
  state.battle = null;
  state.ready = false;
  state.entered = false;
  state.selected = null;
  state.panelOpen = false;
  state.stepPlaying = false;
  state.operationStages = [];
  state.sources = [];
  state.balance = null;
  state.scenes = [];
  state.sceneMode = false;
  state.scenePlaying = false;
  state.stepIndex = 0;
  stepLastTick = 0;
  sceneLastTick = 0;
  markerIndex = new Map();
  basemapLayers = null;
  detailLayer = null;
  state.basemapAvailable = false;
  delete window.chishuiScene;
}

export function useBattleMap() {
  return {
    state,
    activeStage,
    stageOperation,
    stageSteps,
    activeStep,
    stepCount,
    stepLabel,
    stepProgress,
    activeScene,
    sceneCount,
    sceneProgress,
    sceneLabel,
    summaryParts,
    layers,
    basemapItems,
    selectedInfo,
    rangeText,
    stepText,
    init,
    destroy,
    enter,
    back,
    goStage,
    loadStage,
    goStep,
    toggleStepPlay,
    nextStep,
    prevStep,
    seekStep,
    cycleStepSpeed,
    loadScene,
    enterSceneMode,
    exitSceneMode,
    nextScene,
    prevScene,
    seekScene,
    toggleScenePlay,
    cycleSceneSpeed,
    toggleNarration,
    selectFeature,
    toggleLayer,
    toggleBasemap,
    setMotion,
    toggleTilt,
    resetView,
    zoomIn,
    zoomOut,
    togglePanel,
  };
}
