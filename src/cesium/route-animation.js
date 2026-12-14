import { assetUrl } from "./assets.js";

const C = window.Cesium;

export const movement = {
  metresPerSecond: 2600,
  spacingMetres: 10500,
  iconSize: 22,
};

function measureLine(coordinates) {
  const vertices = [];
  let length = 0;
  for (const [longitude, latitude] of coordinates) {
    const position = C.Cartesian3.fromDegrees(longitude, latitude);
    const previous = vertices.at(-1);
    if (previous) {
      const distance = C.Cartesian3.distance(previous.position, position);
      if (distance < 0.1) continue;
      length += distance;
    }
    vertices.push({ longitude, latitude, position, length });
  }
  return { vertices, length };
}

function sample(line, offset, elevation) {
  const { vertices } = line;
  let low = 1,
    high = vertices.length - 1;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (vertices[middle].length < offset) low = middle + 1;
    else high = middle;
  }
  const start = vertices[low - 1],
    end = vertices[low];
  const fraction = (offset - start.length) / (end.length - start.length);
  const lon = C.Math.lerp(start.longitude, end.longitude, fraction);
  const lat = C.Math.lerp(start.latitude, end.latitude, fraction);
  return C.Cartesian3.fromDegrees(lon, lat, elevation(lon, lat) + 30);
}

// 每一类路线拥有各自的 BillboardCollection，图层开关同时控制箭头和原生线实体。
export class RouteAnimation {
  constructor(viewer, elevation, icons) {
    this.scene = viewer.scene;
    this.elevation = elevation;
    this.icons = icons;
    this.groups = new Map();
    this.routes = [];
    this.elapsed = 0;
    this.lastTime = null;
    this.moving = true;
    this.open = false;
    this.scene.preRender.addEventListener(() => this.update());
  }

  add(line, category, style, entity, date = null) {
    const route = measureLine(line);
    if (route.length < 1) return;
    if (!this.groups.has(category))
      this.groups.set(
        category,
        this.scene.primitives.add(
          new C.BillboardCollection({ scene: this.scene }),
        ),
      );
    const group = this.groups.get(category);
    const count = Math.max(
      1,
      Math.round(route.length / movement.spacingMetres),
    );
    const image = this.icons.get("长箭头-" + style.arrow + ".svg");
    const arrows = Array.from({ length: count }, () =>
      group.add({
        image,
        id: entity,
        position: route.vertices[0].position,
        width: movement.iconSize,
        height: movement.iconSize,
        disableDepthTestDistance: Infinity,
      }),
    );
    this.routes.push({ ...route, group, arrows, date, active: false });
  }

  clear() {
    for (const group of this.groups.values()) group.removeAll();
    this.routes = [];
    this.elapsed = 0;
    this.lastTime = null;
  }

  setStep(activeDates) {
    for (const route of this.routes) {
      route.active = !activeDates || !route.date || activeDates.has(route.date);
      if (!route.active)
        for (const arrow of route.arrows) arrow.show = false;
    }
    this.elapsed = 0;
    this.lastTime = null;
    this.scene.requestRender();
  }

  refresh() {
    this.lastTime = null;
    this.scene.requestRender();
  }

  update() {
    const now = performance.now();
    const playing = this.open && this.moving && !document.hidden;
    if (playing && this.lastTime !== null)
      this.elapsed += (now - this.lastTime) / 1000;
    this.lastTime = playing ? now : null;
    for (const route of this.routes) {
      if (!route.active || !route.group.show) continue;
      route.arrows.forEach((arrow, index) => {
        arrow.show = this.moving || index === 0;
        if (!arrow.show) return;
        const distance = this.moving
          ? (this.elapsed * movement.metresPerSecond +
              (index * route.length) / route.arrows.length) %
            route.length
          : route.length;
        const position = sample(route, distance, this.elevation);
        const before = sample(
          route,
          Math.max(0, distance - 100),
          this.elevation,
        );
        const after = sample(
          route,
          Math.min(route.length, distance + 100),
          this.elevation,
        );
        const from = this.scene.cartesianToCanvasCoordinates(before);
        const to = this.scene.cartesianToCanvasCoordinates(after);
        arrow.position = position;
        if (from && to)
          arrow.rotation = Math.atan2(from.y - to.y, to.x - from.x) + Math.PI;
      });
    }
    if (playing) this.scene.requestRender();
  }
}

export async function loadArrowIcons(styles) {
  const names = Object.values(styles)
    .filter((style) => style.arrow)
    .map((style) => "长箭头-" + style.arrow + ".svg");
  return new Map(
    await Promise.all(
      names.map(async (name) => {
        const image = new Image();
        image.src = assetUrl("assets/" + name);
        await image.decode();
        // 源 SVG 只定义 viewBox。生成固定尺寸的透明纹理供 WebGL 上传。
        const texture = document.createElement("canvas");
        texture.width = texture.height = 64;
        texture.getContext("2d").drawImage(image, 0, 0, 64, 64);
        return [name, texture];
      }),
    ),
  );
}
