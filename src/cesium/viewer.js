import { assetUrl } from "./assets.js";
import { createTiandituProviders } from "./tianditu.js";

const C = window.Cesium;

export async function createViewer(
  container,
  rasters,
  terrain,
  tiandituConfig,
) {
  const viewer = new C.Viewer(container, {
    terrainProvider: terrain.provider,
    baseLayer: false,
    baseLayerPicker: false,
    animation: false,
    timeline: false,
    geocoder: false,
    fullscreenButton: false,
    sceneModePicker: false,
    navigationHelpButton: false,
    homeButton: false,
    infoBox: false,
    selectionIndicator: false,
    scene3DOnly: true,
    skyBox: false,
    skyAtmosphere: false,
    requestRenderMode: true,
    maximumRenderTimeChange: Infinity,
    // 高分屏按设备像素比渲染（上限 2x），避免底图和注记被浏览器缩放糊掉。
    useBrowserRecommendedResolution: false,
    resolutionScale: Math.min(1, 2 / (window.devicePixelRatio || 1)),
  });
  const { scene } = viewer;
  // 界面不显示 Cesium 默认水印/版权条；来源与第三方许可见 README。
  if (viewer.cesiumWidget?.creditContainer)
    viewer.cesiumWidget.creditContainer.style.display = "none";
  scene.globe.showGroundAtmosphere = false;
  scene.globe.enableLighting = false;
  scene.globe.depthTestAgainstTerrain = false;
  scene.globe.baseColor = C.Color.fromCssColorString("#81765b");
  scene.backgroundColor = C.Color.fromCssColorString("#0b120e");
  scene.fog.enabled = false;
  if (scene.sun) scene.sun.show = false;
  if (scene.moon) scene.moon.show = false;
  scene.screenSpaceCameraController.minimumZoomDistance = 250;
  scene.screenSpaceCameraController.maximumZoomDistance = 9000000;
  viewer.screenSpaceEventHandler.removeInputAction(
    C.ScreenSpaceEventType.LEFT_DOUBLE_CLICK,
  );

  // 显式恢复 Cesium 默认相机操作，避免后续调整影响默认手感：
  // 左键旋转、右键/滚轮缩放、中键倾斜、Ctrl+左/右键倾斜、Shift+左键环视。
  const controller = scene.screenSpaceCameraController;
  controller.rotateEventTypes = C.CameraEventType.LEFT_DRAG;
  controller.zoomEventTypes = [
    C.CameraEventType.RIGHT_DRAG,
    C.CameraEventType.WHEEL,
    C.CameraEventType.PINCH,
  ];
  controller.tiltEventTypes = [
    C.CameraEventType.MIDDLE_DRAG,
    C.CameraEventType.PINCH,
    {
      eventType: C.CameraEventType.LEFT_DRAG,
      modifier: C.KeyboardEventModifier.CTRL,
    },
    {
      eventType: C.CameraEventType.RIGHT_DRAG,
      modifier: C.KeyboardEventModifier.CTRL,
    },
  ];
  controller.lookEventTypes = {
    eventType: C.CameraEventType.LEFT_DRAG,
    modifier: C.KeyboardEventModifier.SHIFT,
  };
  // Cesium 会扩展最底层的边缘像素。在区域影像下面放置一张纯色全球底图。
  const solid = document.createElement("canvas");
  solid.width = solid.height = 2;
  const context = solid.getContext("2d");
  context.fillStyle = "#81765b";
  context.fillRect(0, 0, 2, 2);
  viewer.imageryLayers.addImageryProvider(
    await C.SingleTileImageryProvider.fromUrl(solid.toDataURL()),
  );

  // 按清单从外围地貌到核心区军事地形逐层叠加。
  const localLayers = [];
  for (const raster of [...rasters, ...terrain.relief]) {
    const [[south, west], [north, east]] = raster.bounds;
    const provider = await C.SingleTileImageryProvider.fromUrl(
      assetUrl("assets/" + raster.src),
      {
        rectangle: C.Rectangle.fromDegrees(west, south, east, north),
      },
    );
    localLayers.push(viewer.imageryLayers.addImageryProvider(provider));
  }

  // 总览隐藏战役地形图时，抬亮外围地貌，使其与核心区渐隐带衔接。
  if (localLayers[0]) {
    localLayers[0].gamma = 1.9;
    localLayers[0].brightness = 1.12;
  }

  // 天地图全球影像覆盖本地影像；离线时瓦片加载失败，下层本地影像仍可见。
  const tianditu = createTiandituProviders(tiandituConfig);
  const basemap = {
    imagery: tianditu.imagery
      ? viewer.imageryLayers.addImageryProvider(tianditu.imagery)
      : null,
    boundaries: null,
    labels: null,
  };

  // 行政界线与注记最后添加，确保盖在本地影像之上。
  if (tianditu.boundaries)
    basemap.boundaries = viewer.imageryLayers.addImageryProvider(
      tianditu.boundaries,
    );
  if (tianditu.labels)
    basemap.labels = viewer.imageryLayers.addImageryProvider(tianditu.labels);
  if (basemap.labels) basemap.labels.alpha = 0.78;

  // 历史地貌底图本身已做旧处理，不再二次压暗；只对现代卫星影像做色彩分级。
  const grade = (layer) => {
    if (!layer) return;
    layer.saturation = 0.62;
    layer.brightness = 0.9;
    layer.contrast = 1.06;
    layer.gamma = 1;
  };
  grade(basemap.imagery);

  return { viewer, basemap, detailLayer: localLayers[1] || null };
}

/**
 * 按推演步骤的相机参数飞行。camera.range 是相机到目标点的距离，
 * tilted 为 false 时强制回到近正俯视。
 */
export function frameStep(viewer, step, tilted, animate = true, duration = 0.9) {
  let options = step?.camera;
  const aspect = viewer.canvas.clientWidth / Math.max(1, viewer.canvas.clientHeight);
  const fit = Math.max(1, aspect / 2.05, Math.min(1.55, 0.86 / aspect));
  // 推演的局部战斗用已核对的交战区取景，同时兼顾外围进军路线与原定航向。
  if (options && step.battleArea?.radius) {
    const { lon, lat, radius } = step.battleArea;
    const range = Math.max(radius * 5.2, (options.range || 0) * 0.58) * fit;
    options = { ...options, lon, lat, range, pitch: options.pitch ?? -48 };
  }
  if (!options) return false;
  const target = C.Cartesian3.fromDegrees(options.lon, options.lat, step.targetHeight ?? 0);
  const bounds = new C.BoundingSphere(target, 1);
  const pitch = tilted ? (options.pitch ?? -52) : -89.9;
  const heading = options.heading ?? 0;
  const range = (options.range ?? 120000) * (step.battleArea?.radius ? 1 : fit);
  viewer.camera.cancelFlight();
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
  viewer.camera.flyToBoundingSphere(bounds, {
    duration: animate && !reducedMotion ? duration : 0,
    easingFunction: reducedMotion
      ? undefined
      : C.EasingFunction.QUINTIC_IN_OUT,
    offset: new C.HeadingPitchRange(
      C.Math.toRadians(heading),
      C.Math.toRadians(pitch),
      range,
    ),
  });
  viewer.scene.requestRender();
  return true;
}

export function frameStage(viewer, features, tilted, animate) {
  const positions = [];
  for (const { geometry } of features) {
    if (!geometry.type.endsWith("LineString")) continue;
    const lines =
      geometry.type === "LineString"
        ? [geometry.coordinates]
        : geometry.coordinates;
    for (const line of lines)
      for (const [lon, lat] of line)
        positions.push(C.Cartesian3.fromDegrees(lon, lat));
  }
  if (!positions.length) return;
  const rectangle = C.Rectangle.fromCartesianArray(positions);
  const middle = C.Rectangle.center(rectangle);
  const radius = C.Ellipsoid.WGS84.maximumRadius;
  const width = rectangle.width * radius * Math.cos(middle.latitude);
  const height = rectangle.height * radius;
  const bounds = new C.BoundingSphere(
    C.Cartesian3.fromRadians(middle.longitude, middle.latitude),
    1,
  );
  const { camera, canvas } = viewer.scene;
  const vertical = camera.frustum.fovy / 2;
  const horizontal = Math.atan(
    (Math.tan(vertical) * canvas.clientWidth) /
      Math.max(1, canvas.clientHeight),
  );
  // 俯视时按视口宽高分别留边；倾斜时给近侧地面留出透视空间。
  const range =
    Math.max(
      1500,
      width / (2 * Math.tan(horizontal)),
      height / (2 * Math.tan(vertical)),
    ) * (tilted ? 1.4 : 1.17);
  camera.cancelFlight();
  camera.flyToBoundingSphere(bounds, {
    duration:
      animate && !matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0.8
        : 0,
    offset: new C.HeadingPitchRange(
      0,
      C.Math.toRadians(tilted ? -46 : -89.9),
      range,
    ),
  });
  viewer.scene.requestRender();
}
