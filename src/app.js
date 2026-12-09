import { loadCampaign } from "./data.js";
import { routeStyles, layerLegend, featureCategory } from "./layers.js";
import { loadTerrain } from "./terrain.js";
import { createViewer, frameStage } from "./viewer.js";
import { BattleScene } from "./battle-scene.js";
import { loadArrowIcons } from "./route-animation.js";

async function startCampaignPage() {
  const [campaign, terrain, icons] = await Promise.all([
    loadCampaign(),
    loadTerrain(),
    loadArrowIcons(routeStyles),
  ]);
  const viewer = await createViewer(campaign.raster, terrain);
  const battle = new BattleScene(viewer, terrain, icons, campaign.river);
  const element = (id) => document.getElementById(id);
  const buttons = [];

  function setMobilePanel(open) {
    document.body.classList.toggle("panel-open", open);
    element("mobilePanel").setAttribute("aria-expanded", String(open));
  }
  function selectFeature(feature) {
    battle.highlight(feature);
    element("picked").hidden = !feature;
    if (feature) {
      const attributes = feature.properties;
      element("pickedTitle").textContent =
        attributes.name || attributes.事件 || attributes.type || "战役标记";
      const fields = [
        attributes.type,
        attributes.日期,
        attributes.事件,
        attributes.说明,
      ];
      element("pickedText").textContent = [
        ...new Set(fields.filter(Boolean)),
      ].join(" · ");
      if (innerWidth <= 640) setMobilePanel(true);
    }
    viewer.scene.requestRender();
  }
  function loadStage(index, animated = true) {
    const stage = campaign.stages[index];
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
    selectFeature(null);
    element("chapter").textContent = stage.title;
    element("range").textContent = "1935 年 " + stage.date;
    const number = (value) => String(value).padStart(2, "0");
    element("step").textContent =
      number(index + 1) + " / " + number(campaign.stages.length);
    const summary = element("summary");
    summary.replaceChildren();
    stage.description.split("==").forEach((text, part) => {
      const node = document.createElement(part % 2 ? "strong" : "span");
      node.textContent = text;
      summary.append(node);
    });
    buttons.forEach((button, position) => {
      button.classList.toggle("active", position === index);
      button.setAttribute("aria-pressed", String(position === index));
    });
    frameStage(viewer, battle.features, battle.tilted, animated);
    viewer.scene.requestRender();
  }

  for (const [category, file] of layerLegend) {
    const label = document.createElement("label");
    if (file) {
      const icon = document.createElement("img");
      icon.alt = "";
      icon.src = "assets/" + file;
      label.append(icon);
    } else {
      const chip = document.createElement("span");
      chip.className = "chip";
      chip.textContent = category === "赤水河" ? "∿" : "•";
      label.append(chip);
    }
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = true;
    label.append(document.createTextNode(category), checkbox);
    checkbox.addEventListener("change", () => {
      battle.toggle(category, checkbox.checked);
      label.classList.toggle("off", !checkbox.checked);
      if (battle.selected && featureCategory(battle.selected) === category)
        selectFeature(null);
      viewer.scene.requestRender();
    });
    element("legend").append(label);
  }
  campaign.stages.forEach((stage, index) => {
    const button = document.createElement("button");
    button.className = "stagebtn";
    button.dataset.stage = index;
    const number = document.createElement("span");
    number.className = "num";
    number.textContent = String(index + 1).padStart(2, "0");
    const caption = document.createElement("span");
    const title = document.createElement("b");
    title.textContent = stage.title;
    const date = document.createElement("small");
    date.textContent = stage.date;
    caption.append(title, date);
    button.append(number, caption);
    button.addEventListener("click", () => loadStage(index));
    buttons.push(button);
    element("chapters").append(button);
  });

  function updateMotion() {
    const moving = element("motion").checked;
    battle.animation.moving = moving;
    element("animationState").textContent = moving
      ? "箭头沿路线移动"
      : "显示静态方向箭头";
    battle.animation.refresh();
    viewer.scene.requestRender();
  }
  function showCover(visible) {
    battle.animation.open = !visible;
    element("cover").hidden = !visible;
    element("app").inert = visible;
    setMobilePanel(false);
    if (visible) element("enter").focus({ preventScroll: true });
    else {
      viewer.resize();
      loadStage(0, false);
      element("reset").focus({ preventScroll: true });
    }
    battle.animation.refresh();
  }
  viewer.screenSpaceEventHandler.setInputAction(({ position }) => {
    const hit = viewer.scene.pick(position);
    selectFeature(battle.featureForEntity.get(hit?.id) || null);
  }, Cesium.ScreenSpaceEventType.LEFT_CLICK);
  viewer.clock.onTick.addEventListener(() => {
    if (battle.animation.open && battle.animation.moving && !document.hidden)
      viewer.scene.requestRender();
  });
  document.addEventListener("visibilitychange", () =>
    battle.animation.refresh(),
  );
  element("enter").onclick = () => showCover(false);
  element("back").onclick = () => showCover(true);
  element("clear").onclick = () => selectFeature(null);
  element("reset").onclick = () =>
    frameStage(viewer, battle.features, battle.tilted, true);
  element("zoomIn").onclick = () =>
    viewer.camera.zoomIn(viewer.camera.positionCartographic.height * 0.32);
  element("zoomOut").onclick = () =>
    viewer.camera.zoomOut(viewer.camera.positionCartographic.height * 0.45);
  element("tilt").onclick = () => {
    battle.tilted = !battle.tilted;
    element("tilt").setAttribute("aria-pressed", String(battle.tilted));
    frameStage(viewer, battle.features, battle.tilted, true);
  };
  element("motion").onchange = updateMotion;
  element("mobilePanel").onclick = () =>
    setMobilePanel(!document.body.classList.contains("panel-open"));
  element("screen").onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      element("screen").textContent = "请按 F11";
    }
  };
  document.addEventListener("fullscreenchange", () => {
    element("screen").textContent = document.fullscreenElement
      ? "退出全屏"
      : "全屏";
  });
  updateMotion();
  // 提供宿主平台可调用的场景和选章入口。相机、数据源和实体均为原生 Cesium 对象。
  window.chishuiScene = { viewer, battle, loadStage };
  element("enter").disabled = false;
}
startCampaignPage().catch((error) => {
  console.error(error);
  const warning = document.getElementById("error");
  warning.hidden = false;
  warning.textContent =
    "无法打开地图，请检查资源路径。详细信息：" + error.message;
});
