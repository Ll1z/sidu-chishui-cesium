export async function createViewer(rasters, terrain) {
  const C = Cesium;
  const viewer = new C.Viewer("map", {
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
  });
  const { scene } = viewer;
  scene.globe.showGroundAtmosphere = false;
  scene.globe.enableLighting = false;
  scene.globe.depthTestAgainstTerrain = false;
  scene.globe.baseColor = C.Color.fromCssColorString("#46584d");
  scene.backgroundColor = C.Color.fromCssColorString("#202d30");
  scene.fog.enabled = false;
  if (scene.sun) scene.sun.show = false;
  if (scene.moon) scene.moon.show = false;
  scene.screenSpaceCameraController.minimumZoomDistance = 250;
  scene.screenSpaceCameraController.maximumZoomDistance = 9000000;
  viewer.screenSpaceEventHandler.removeInputAction(
    C.ScreenSpaceEventType.LEFT_DOUBLE_CLICK,
  );
  // Cesium 会扩展最底层的边缘像素。在区域影像下面放置一张纯色全球底图。
  const solid = document.createElement("canvas");
  solid.width = solid.height = 2;
  const context = solid.getContext("2d");
  context.fillStyle = "#46584d";
  context.fillRect(0, 0, 2, 2);
  viewer.imageryLayers.addImageryProvider(
    await C.SingleTileImageryProvider.fromUrl(solid.toDataURL()),
  );
  for (const raster of rasters) {
    const [[south, west], [north, east]] = raster.bounds;
    const provider = await C.SingleTileImageryProvider.fromUrl(
      "assets/" + raster.src,
      {
        rectangle: C.Rectangle.fromDegrees(west, south, east, north),
      },
    );
    viewer.imageryLayers.addImageryProvider(provider);
  }
  const north = document.querySelector(".north");
  scene.preRender.addEventListener(() => {
    north.style.transform = "rotate(" + -viewer.camera.heading + "rad)";
  });
  return viewer;
}

export function frameStage(viewer, features, tilted, animate) {
  const C = Cesium;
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
