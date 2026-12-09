import { computed, shallowReactive } from "vue";
import { loadCampaign } from "../cesium/data.js";
import { loadTerrain } from "../cesium/terrain.js";
import { createViewer, frameStage } from "../cesium/viewer.js";
import { BattleScene } from "../cesium/battle-scene.js";
import { loadArrowIcons } from "../cesium/route-animation.js";
import {
  featureCategory,
  layerLegend,
  routeStyles,
} from "../cesium/layers.js";

/**
 * 单页应用只维护一个 Cesium 场景，因此用模块级 state 作为轻量 store。
 * Cesium 对象放在 shallowReactive 顶层，避免 Vue 深度代理原生对象。
 */
const state = shallowReactive({
  viewer: null,
  battle: null,
  stages: [],
  activeIndex: 0,
  ready: false,
  entered: false,
  tilted: false,
  motion: true,
  selected: null,
  panelOpen: false,
  northRotation: 0,
  error: "",
  layerVisibility: {},
  basemapAvailable: false,
  basemap: { imagery: true, labels: true, boundaries: true },
});

let campaign = null;
let assetsPromise = null;
let initPromise = null;
let cleanups = [];
let basemapLayers = null;

const activeStage = computed(() => state.stages[state.activeIndex] ?? null);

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
    { id: "imagery", name: "天地图影像", chip: "卫" },
    { id: "labels", name: "行政区划标注", chip: "界" },
    { id: "boundaries", name: "省级界线", chip: "线" },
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
    assetsPromise = Promise.all([
      loadCampaign(),
      loadTerrain(),
      loadArrowIcons(routeStyles),
    ])
      .then(([campaignData, terrain, icons]) => ({
        campaign: campaignData,
        terrain,
        icons,
      }))
      .catch((error) => {
        assetsPromise = null;
        throw error;
      });
  }
  return assetsPromise;
}

function wire(viewer, battle) {
  viewer.screenSpaceEventHandler.setInputAction(
    ({ position }) => {
      const picked = viewer.scene.pick(position);
      selectFeature(battle.featureForEntity.get(picked?.id) ?? null);
    },
    window.Cesium.ScreenSpaceEventType.LEFT_CLICK,
  );

  const tick = () => {
    if (
      battle.animation.open &&
      battle.animation.moving &&
      !document.hidden
    )
      viewer.scene.requestRender();
  };
  viewer.clock.onTick.addEventListener(tick);

  const visibilityChange = () => battle.animation.refresh();
  document.addEventListener("visibilitychange", visibilityChange);

  // 指北针随相机航向旋转；只在角度变化时写响应式状态。
  const north = () => {
    const heading = -viewer.camera.heading;
    if (Math.abs(heading - state.northRotation) > 0.0005)
      state.northRotation = heading;
  };
  viewer.scene.preRender.addEventListener(north);

  cleanups = [
    () => viewer.clock.onTick.removeEventListener(tick),
    () => document.removeEventListener("visibilitychange", visibilityChange),
    () => viewer.scene.preRender.removeEventListener(north),
  ];
}

async function doInit(container) {
  if (!container) throw new Error("缺少地图容器");
  state.error = "";
  const assets = await loadAssets();
  campaign = assets.campaign;
  state.stages = campaign.stages;
  state.layerVisibility = Object.fromEntries(
    layerLegend.map(([name]) => [name, true]),
  );

  const created = await createViewer(
    container,
    campaign.raster,
    assets.terrain,
    campaign.tianditu,
  );
  const viewer = created.viewer;
  basemapLayers = created.basemap;
  const battle = new BattleScene(
    viewer,
    assets.terrain,
    assets.icons,
    campaign.river,
  );
  state.viewer = viewer;
  state.battle = battle;
  state.basemapAvailable = Boolean(
    basemapLayers.imagery ||
      basemapLayers.labels ||
      basemapLayers.boundaries,
  );
  state.basemap = {
    imagery: Boolean(basemapLayers.imagery),
    labels: Boolean(basemapLayers.labels),
    boundaries: Boolean(basemapLayers.boundaries),
  };
  wire(viewer, battle);
  state.ready = true;

  // 保留宿主平台可调用的场景和选章入口。
  window.chishuiScene = {
    viewer,
    battle,
    loadStage,
    state,
    basemap: basemapLayers,
  };
}

function init(container) {
  if (initPromise) return initPromise;
  if (state.viewer && !state.viewer.isDestroyed())
    return Promise.resolve(state.viewer);
  initPromise = doInit(container)
    .catch((error) => {
      console.error(error);
      state.error =
        "无法打开地图，请检查资源路径。详细信息：" + error.message;
    })
    .finally(() => {
      initPromise = null;
    });
  return initPromise;
}

function loadStage(index, animated = true) {
  const battle = state.battle;
  const viewer = state.viewer;
  if (!campaign || !battle || !viewer) return;
  const stage = campaign.stages[index];
  if (!stage) return;

  // 各阶段文件保留了共享地名的副本；同名同类型同坐标时显示阶段版本。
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
      feature.geometry.coordinates,
      feature.properties?.name,
      featureCategory(feature),
      feature.properties?.type,
    ]);
    locations.set(key, feature);
  }

  battle.setStage([...locations.values(), ...shapes]);
  state.activeIndex = index;
  selectFeature(null);
  frameStage(viewer, battle.features, battle.tilted, animated);
  viewer.scene.requestRender();
}

function enter() {
  const viewer = state.viewer;
  const battle = state.battle;
  if (!state.ready || !viewer || !battle) return;
  state.entered = true;
  battle.animation.open = true;
  viewer.resize();
  loadStage(0, false);
}

function back() {
  state.entered = false;
  state.panelOpen = false;
  if (!state.battle) return;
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
  frameStage(state.viewer, state.battle.features, state.tilted, true);
}

function resetView() {
  if (!state.battle || !state.viewer) return;
  frameStage(
    state.viewer,
    state.battle.features,
    state.battle.tilted,
    true,
  );
}

function zoomIn() {
  if (!state.viewer) return;
  state.viewer.camera.zoomIn(
    state.viewer.camera.positionCartographic.height * 0.32,
  );
}

function zoomOut() {
  if (!state.viewer) return;
  state.viewer.camera.zoomOut(
    state.viewer.camera.positionCartographic.height * 0.45,
  );
}

function togglePanel() {
  state.panelOpen = !state.panelOpen;
}

function destroy() {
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
  basemapLayers = null;
  state.basemapAvailable = false;
  delete window.chishuiScene;
}

export function useBattleMap() {
  return {
    state,
    activeStage,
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
