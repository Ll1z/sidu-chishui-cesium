const C = window.Cesium;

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

function sample(line, offset, elevation, exaggeration) {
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
  return C.Cartesian3.fromDegrees(lon, lat, elevation(lon, lat) * exaggeration + 30);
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
    const image = this.icons.get(style.arrow);
    const attack = category === "红军进攻方向";
    const red = category.startsWith("红军");
    this.routes.push({
      ...route, group, image, entity, date, arrows: [], active: false,
      size: attack ? 54 : red ? 44 : 32,
      spacing: attack ? 182 : red ? 218 : 254,
      speed: red ? 48 : 32,
    });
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
    const scene = this.scene;
    const playing = this.open && this.moving && !this.paused && !document.hidden;
    if (playing && this.lastTime !== null)
      this.elapsed += Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = playing ? now : null;
    const camera = scene.camera;
    const height = scene.canvas.clientHeight;
    const width = scene.canvas.clientWidth;
    const exaggeration = scene.verticalExaggeration ?? 1;
    const changed = !C.Matrix4.equals(this.view, camera.viewMatrix) ||
      this.width !== width || this.height !== height || this.exaggeration !== exaggeration;
    if (changed) {
      this.view = C.Matrix4.clone(camera.viewMatrix, this.view);
      this.width = width;
      this.height = height;
      this.exaggeration = exaggeration;
    }
    for (const route of this.routes) {
      if (changed) route.segments = null;
      if (!route.active || !route.group.show) continue;
      if (!route.segments) this.project(route);
      this.draw(route);
    }
    if (playing) scene.requestRender();
  }

  // 只在镜头或视口变化时重新量取屏幕弧长。原始路线和日期始终不变。
  project(route) {
    route.segments = [];
    let previous, total = 0;
    for (const vertex of route.vertices) {
      if (vertex.exaggeration !== this.exaggeration) {
        const { longitude, latitude } = vertex;
        vertex.world = C.Cartesian3.fromDegrees(longitude, latitude,
          this.elevation(longitude, latitude) * this.exaggeration + 30);
        vertex.exaggeration = this.exaggeration;
      }
      const world = vertex.world;
      const point = this.scene.cartesianToCanvasCoordinates(world);
      if (previous && point) {
        const dx = point.x - previous.x, dy = point.y - previous.y;
        const length = Math.hypot(dx, dy);
        if (length > 0.01 && Math.max(point.x, previous.x) >= 0 &&
            Math.min(point.x, previous.x) <= this.width &&
            Math.max(point.y, previous.y) >= 0 &&
            Math.min(point.y, previous.y) <= this.height) {
          route.segments.push({ start: total, end: total + length,
            from: previous.distance, to: vertex.length,
            rotation: Math.atan2(-dy, dx) + Math.PI });
        }
        total += length;
      }
      previous = point && { x: point.x, y: point.y, distance: vertex.length };
    }
    route.pixels = total;
  }

  draw(route) {
    const { pixels, segments, arrows } = route;
    const size = Math.min(route.size * (this.width < 600 ? 0.76 : 1), pixels * 0.65);
    const count = Math.max(1, Math.round(pixels / route.spacing));
    const gap = pixels / count;
    const offset = this.moving && pixels > size * 3.5
      ? (this.elapsed * route.speed) % gap : gap * 0.58;
    let used = 0;
    for (const segment of segments) {
      if (size < 15 || used >= 32) break;
      // 两端留出地名和渡口图标的位置，避免多条路线交汇时箭尖堆叠。
      const margin = Math.min(size, pixels * 0.21);
      const first = Math.ceil((Math.max(segment.start, margin) - offset) / gap);
      for (let d = first * gap + offset; d < Math.min(segment.end, pixels - margin) && used < 32; d += gap) {
        const t = (d - segment.start) / (segment.end - segment.start);
        const distance = C.Math.lerp(segment.from, segment.to, t);
        const position = sample(route, distance, this.elevation, this.exaggeration);
        const point = this.scene.cartesianToCanvasCoordinates(position);
        if (!point || point.x < 0 || point.y < 0 ||
            point.x > this.width || point.y > this.height) continue;
        const arrow = arrows[used] ??= route.group.add({
          image: route.image, id: route.entity, position, disableDepthTestDistance: Infinity,
        });
        arrow.position = position;
        arrow.rotation = segment.rotation;
        arrow.width = arrow.height = size;
        arrow.show = true;
        used++;
      }
    }
    for (let i = used; i < arrows.length; i++) arrows[i].show = false;
  }
}

// 箭尖向左，与地图既有旋转约定一致。暖色前缘和收窄的尾翼标明前进方向。
export async function loadArrowIcons(styles) {
  const icons = new Map();
  for (const style of Object.values(styles)) {
    if (!style.arrow) continue;
    const red = style.arrow.startsWith("红军");
    const attack = style.arrow === "红军进攻";
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const ctx = canvas.getContext("2d");
    const fill = ctx.createLinearGradient(0, 20, 0, 108);
    fill.addColorStop(0, red ? "#ffad50" : "#b1eaff");
    fill.addColorStop(0.5, red ? "#f3341d" : "#3b8bc5");
    fill.addColorStop(1, red ? "#9c100d" : "#19416c");
    const dart = new Path2D("M7 64 L79 23 L65 48 L119 57 L104 64 L119 71 L65 80 L79 105 Z");
    ctx.lineJoin = "round";
    ctx.strokeStyle = red ? "#531814" : "#102c49";
    ctx.lineWidth = 12;
    ctx.stroke(dart);
    ctx.fillStyle = fill;
    ctx.fill(dart);
    ctx.strokeStyle = red ? "#ffe2a1" : "#e1f6ff";
    ctx.lineWidth = 4;
    ctx.stroke(dart);
    if (attack) {
      ctx.fillStyle = "#fff0b2";
      ctx.fill(new Path2D("M22 64 L59 45 L44 64 L59 83 Z"));
    }
    icons.set(style.arrow, canvas);
  }
  return icons;
}
