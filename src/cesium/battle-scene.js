import { MarchOverlay } from "./march-overlay.js";
import { assetUrl } from "./assets.js";
import { areaOutlineColors, createAreaMaterials } from "./area-patterns.js";
import {
  featureCategory,
  layerLegend,
  routeStyles,
} from "./layers.js";
import { RouteAnimation } from "./route-animation.js";

const C = window.Cesium;
const css = C.Color.fromCssColorString;
const coordinates3D = (coordinates) =>
  coordinates.map(([lon, lat]) => C.Cartesian3.fromDegrees(lon, lat));

// 事件点修正后的坐标用于把路线端点吸附到正确的城镇/渡口，避免线头悬空。
const SNAP_POINTS = [
  ["遵义", [106.927, 27.696]],
  ["土城", [106.0043, 28.2667]],
  ["元厚", [105.9367, 28.3674]],
  ["青杠坡", [106.0367, 28.2623]],
  ["太平渡", [106.0365, 28.142]],
  ["二郎滩", [106.18, 28.15]],
  ["茅台", [106.3738, 27.8604]],
  ["桐梓", [106.8212, 28.1364]],
  ["娄山关", [106.842, 27.995]],
  ["鸭溪", [106.6711, 27.5823]],
  ["苟坝", [106.5507, 27.6408]],
  ["鲁班场", [106.3111, 27.7247]],
  ["扎西", [105.0451, 27.8439]],
  ["贵阳", [106.6246, 26.6503]],
];

function snapEndpoint(point) {
  let best = null;
  let bestDistance = 0.1;
  const [lon, lat] = point;
  for (const [, target] of SNAP_POINTS) {
    const distance = Math.hypot(
      (target[0] - lon) * Math.cos((lat * Math.PI) / 180),
      target[1] - lat,
    );
    if (distance < bestDistance) {
      best = target;
      bestDistance = distance;
    }
  }
  return best ? [...best] : point;
}

function snapLine(line) {
  if (line.length < 2) return line;
  return [
    snapEndpoint(line[0]),
    ...line.slice(1, -1),
    snapEndpoint(line[line.length - 1]),
  ];
}

// Chaikin 一次细分：只用于行动路线，让折线拐点更自然，不改变整体走向。
function smoothLine(line) {
  if (line.length < 3) return line;
  const result = [line[0]];
  for (let index = 0; index < line.length - 1; index += 1) {
    const [x0, y0] = line[index];
    const [x1, y1] = line[index + 1];
    result.push([x0 * 0.75 + x1 * 0.25, y0 * 0.75 + y1 * 0.25]);
    result.push([x0 * 0.25 + x1 * 0.75, y0 * 0.25 + y1 * 0.75]);
  }
  result.push(line[line.length - 1]);
  return result;
}

function polygonHierarchy(rings) {
  return new C.PolygonHierarchy(
    coordinates3D(rings[0]),
    rings.slice(1).map((hole) => new C.PolygonHierarchy(coordinates3D(hole))),
  );
}

function label(text, color, offset = 0) {
  return {
    text,
    font: "bold 13px Microsoft YaHei, sans-serif",
    fillColor: css(color),
    outlineColor: css("#1b2925"),
    outlineWidth: 3,
    style: C.LabelStyle.FILL_AND_OUTLINE,
    horizontalOrigin: C.HorizontalOrigin.LEFT,
    pixelOffset: new C.Cartesian2(offset, -4),
    disableDepthTestDistance: Infinity,
  };
}

/** 把 GeoJSON 专题要素转成 Cesium Entity，按 12 类图层分别管理。 */
export class BattleScene {
  constructor(viewer, terrain, icons, river, markerIcons) {
    this.viewer = viewer;
    this.elevation = terrain.elevation;
    this.animation = new RouteAnimation(viewer, terrain.elevation, icons);
    this.markerIcons = markerIcons;
    this.march = new URLSearchParams(location.search).get("routes") === "legacy"
      ? null : new MarchOverlay(this);
    this.areaMaterials = createAreaMaterials();
    this.sceneMode = false;
    this.layers = new Map();
    this.features = [];
    this.labelEntries = [];
    this.selection = [];
    this.tilted = false;
    for (const [name] of layerLegend) {
      const source = new C.CustomDataSource(name);
      viewer.dataSources.add(source);
      this.layers.set(name, source);
    }
    this.featureForEntity = new WeakMap();
    this.routeEntries = [];
    this.routeLabelNames = new Set();
    this.stepMarkerSource = new C.CustomDataSource("战役节点");
    viewer.dataSources.add(this.stepMarkerSource);
    this.sceneOverlaySource = new C.CustomDataSource("场景标注");
    viewer.dataSources.add(this.sceneOverlaySource);
    this.overviewSource = new C.CustomDataSource("四次路线总览");
    viewer.dataSources.add(this.overviewSource);
    this.previewSource = new C.CustomDataSource("行军预览");
    viewer.dataSources.add(this.previewSource);
    this.previewCandidates = [];
    this.previewPolylineCollection = new C.PolylineCollection();
    viewer.scene.primitives.add(this.previewPolylineCollection);
    this.previewHeadCollection = new C.BillboardCollection({ scene: viewer.scene });
    viewer.scene.primitives.add(this.previewHeadCollection);
    this.previewPolyline = null;
    this.previewHead = null;
    this.previewLines = [];
    this.previewHeads = [];
    this.previewDuration = 2400;
    this.previewStart = 0;
    this.previewActive = false;
    this.sceneLabels = new Map();
    this.sceneAreas = new Map();
    this.overviewEntries = [];
    this.revealStart = 0;
    this.revealDuration = 2200;
    this.revealActive = false;
    this.arrowsHiddenForReveal = false;
    this.revealPaused = false;
    this.revealElapsed = 0;
    this.revealLastTick = 0;
    this.sceneRevealUntil = 0;
    viewer.clock.onTick.addEventListener(() => {
      const now = performance.now();
      if (!this.revealPaused) {
        if (this.revealLastTick)
          this.revealElapsed += now - this.revealLastTick;
        this.revealLastTick = now;
      }
      else this.revealLastTick = 0;
      const sceneDrawing = now < this.sceneRevealUntil;
      if (this.previewActive) {
        this.updatePreview();
        this.viewer.scene.requestRender();
      }
      if (!this.revealActive && !sceneDrawing) return;
      if (this.revealActive && this.revealElapsed > this.revealDuration + 120) {
        this.revealActive = false;
        this.previewPolylineCollection.removeAll();
        this.previewHeadCollection.removeAll();
        this.previewLines = [];
        this.previewHeads = [];
        this.restoreRouteArrows();
        this.labelsDirty = true;
        this.viewer.scene.requestRender();
      }
      this.viewer.scene.requestRender();
    });
    for (const feature of river.features)
      if (feature.geometry) this.addShape(feature, "赤水河");
    this.labelsDirty = true;
    viewer.camera.percentageChanged = 0.005;
    viewer.camera.changed.addEventListener(() => {
      this.labelsDirty = true;
    });
    viewer.scene.postRender.addEventListener(() => {
      if (this.labelsDirty) this.positionLabels();
    });
  }

  startReveal(duration = 2200) {
    this.revealStart = performance.now();
    this.revealDuration = duration;
    this.revealElapsed = 0;
    this.revealLastTick = performance.now();
    this.revealActive = true;
    this.sceneRevealUntil = Math.max(
      this.sceneRevealUntil,
      performance.now() + duration + 120,
    );
    this.viewer.scene.requestRender();
  }

  restoreRouteArrows() {
    if (!this.arrowsHiddenForReveal) return;
    for (const [category, group] of this.animation.groups)
      group.show = this.layers.get(category).show;
    this.arrowsHiddenForReveal = false;
    this.viewer.scene.requestRender();
  }

  scheduleReveal() {
    const token = (this.revealToken || 0) + 1;
    this.revealToken = token;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (token !== this.revealToken) return;
        this.startReveal(2400);
        this.showPreview();
      });
    });
  }

  showPreview() {
    this.previewSource.entities.removeAll();
    this.previewPolylineCollection.removeAll();
    this.previewHeadCollection.removeAll();
    this.previewPolyline = null;
    this.previewHead = null;
    this.previewLines = [];
    this.previewHeads = [];
    this.previewActive = false;
    if (!this.previewCandidates.length) return;
    const ranked = [];
    for (const candidate of this.previewCandidates) {
      let length = 0;
      for (let i = 1; i < candidate.line.length; i += 1) {
        const dx = (candidate.line[i][0] - candidate.line[i - 1][0]) * 102000;
        const dy = (candidate.line[i][1] - candidate.line[i - 1][1]) * 111000;
        length += Math.hypot(dx, dy);
      }
      ranked.push({ ...candidate, length });
    }
    ranked.sort((a, b) => b.length - a.length);
    const palette = ["#ffe5ad", "#ffc98a", "#ffdf9c"];
    ranked.forEach((candidate, index) => {
      const major = candidate.category === "红军进攻方向" || index < 3;
      const color = major ? palette[index % palette.length] : "#ffd18a";
      const points = candidate.line.map(([lon, lat]) =>
        this.position([lon, lat], 36 + Math.min(index, 4) * 4),
      );
      const lengths = [0];
      for (let i = 1; i < points.length; i += 1) {
        lengths.push(
          lengths[i - 1] + C.Cartesian3.distance(points[i - 1], points[i]),
        );
      }
      const polyline = this.previewPolylineCollection.add({
        positions: [points[0], points[1]],
        width: index === 0 ? 14 : major ? 11 : 8,
        material: C.Material.fromType("PolylineGlow", {
          color: css(color),
          glowPower: major ? 0.25 : 0.12,
        }),
      });
      let head = null;
      if (major) {
        const size = candidate.category === "红军进攻方向" ? 54 : 42;
        head = this.previewHeadCollection.add({
          position: points[0],
          image: this.animation.icons.get(candidate.style.arrow),
          width: size,
          height: size,
          disableDepthTestDistance: Infinity,
        });
      }
      this.previewLines.push({ polyline, points, lengths, category: candidate.category });
      this.previewHeads.push(head);
    });
    this.previewStart = this.revealElapsed;
    this.previewActive = this.previewLines.length > 0;
    this.viewer.scene.requestRender();
  }

  updatePreview() {
    if (!this.previewLines.length) {
      this.previewActive = false;
      return;
    }
    let stillGrowing = false;
    for (let i = 0; i < this.previewLines.length; i += 1) {
      const line = this.previewLines[i];
      line.polyline.show = this.layers.get(line.category).show;
      const raw = Math.max(
        0,
        Math.min(
          1,
          (this.revealElapsed - this.previewStart) / this.previewDuration,
        ),
      );
      const progress = raw * raw * (3 - 2 * raw);
      const total = line.lengths.at(-1) || 1;
      const target = total * progress;
      let index = 1;
      while (
        index < line.lengths.length - 1 &&
        line.lengths[index] < target
      )
        index += 1;
      const from = line.points[index - 1];
      const to = line.points[index] || from;
      const span = line.lengths[index] - line.lengths[index - 1] || 1;
      const fraction = Math.max(
        0,
        Math.min(1, (target - line.lengths[index - 1]) / span),
      );
      const head = C.Cartesian3.lerp(from, to, fraction, new C.Cartesian3());
      line.polyline.positions = [
        ...line.points.slice(0, Math.max(1, index)),
        head,
      ];
      const arrow = this.previewHeads[i];
      if (arrow) {
        arrow.show = line.polyline.show;
        arrow.position = head;
        const scene = this.viewer.scene;
        const a = scene.cartesianToCanvasCoordinates(from);
        const b = scene.cartesianToCanvasCoordinates(to);
        // 原始箭头朝左，按当前镜头下的线段方向旋转。
        if (a && b && (a.x !== b.x || a.y !== b.y))
          arrow.rotation = Math.atan2(a.y - b.y, b.x - a.x) + Math.PI;
      }
      if (progress < 1) stillGrowing = true;
    }
    this.previewActive = stillGrowing;
  }

  progressivePositions(line) {
    return this.progressiveCoordinates(coordinates3D(line));
  }

  progressiveCoordinates(points, duration = 1600) {
    if (points.length < 2) return points;
    const lengths = [0];
    for (let i = 1; i < points.length; i += 1) {
      lengths.push(
        lengths[i - 1] + C.Cartesian3.distance(points[i - 1], points[i]),
      );
    }
    const total = lengths[lengths.length - 1] || 1;
    const startedAt = this.revealElapsed;
    return new C.CallbackProperty(() => {
      const raw = Math.max(
        0,
        Math.min(1, (this.revealElapsed - startedAt) / duration),
      );
      const progress = raw * raw * (3 - 2 * raw);
      const target = total * progress;
      let index = 1;
      while (index < lengths.length - 1 && lengths[index] < target)
        index += 1;
      const from = points[index - 1];
      const to = points[index] || from;
      const span = lengths[index] - lengths[index - 1] || 1;
      const fraction = Math.max(
        0,
        Math.min(1, (target - lengths[index - 1]) / span),
      );
      const head = C.Cartesian3.lerp(from, to, fraction, new C.Cartesian3());
      return [...points.slice(0, Math.max(1, index)), head];
    }, false);
  }

  position(coordinate, height = 20) {
    const [lon, lat] = coordinate;
    return C.Cartesian3.fromDegrees(
      lon,
      lat,
      this.elevation(lon, lat) * (this.viewer.scene.verticalExaggeration ?? 1) + height,
    );
  }

  addEntity(category, feature, graphics) {
    const entity = this.layers.get(category).entities.add({
      name: feature.properties?.name || category,
      ...graphics,
    });
    this.featureForEntity.set(entity, feature);
    return entity;
  }

  addShape(feature, category = featureCategory(feature)) {
    if (!this.layers.has(category)) return;
    const { type, coordinates } = feature.geometry;
    const attributes = feature.properties || {};
    if (type === "Point") {
      const special = category === "歼灭地区";
      const icon = special
        ? "歼灭.png"
        : attributes.type === "渡口"
          ? "渡口.png"
          : attributes.type === "山口、关隘"
            ? "关隘.png"
            : null;
      const position = this.position(coordinates);
      const graphics = icon
        ? {
            billboard: {
              image: assetUrl("assets/" + icon),
              width: special ? 23 : 19,
              height: special ? 23 : 19,
              disableDepthTestDistance: Infinity,
            },
          }
        : {
            point: {
              pixelSize: 6,
              color: css("#ffefcb"),
              outlineColor: css("#5d4c36"),
              outlineWidth: 1,
              disableDepthTestDistance: Infinity,
            },
          };
      const entity = this.addEntity(category, feature, {
        ...graphics,
        position,
        label: label(
          attributes.name || "",
          icon ? "#d5f2fc" : "#fff4d7",
          icon ? 11 : 5,
        ),
      });
      this.labelEntries.push({
        entity,
        position,
        category,
        text: attributes.name || "",
        priority: icon ? 0 : 1,
      });
    } else if (type.endsWith("LineString")) {
      const style = routeStyles[category] || { color: "#71c6d8" };
      const isDefence = category.includes("防御");
      const dashed = isDefence || style.dash;
      const march = category === "红军行动方向" || category === "红军进攻方向";
      const baseWidth = category === "红军进攻方向" ? 9 : march ? 6.5 : isDefence ? 4.2 : 3.2;
      const date = attributes.日期 || null;
      const material = dashed
        ? new C.PolylineDashMaterialProperty({
            color: css(style.color),
            dashLength: isDefence ? 8 : 14,
          })
        : css(style.color);
      for (const rawLine of type === "LineString" ? [coordinates] : coordinates) {
        if (rawLine.length < 2) continue;
        const line =
          category === "赤水河" || isDefence
            ? rawLine
            : smoothLine(snapLine(rawLine));
        if (line.length < 2) continue;
        if (style.arrow && this.march) {
          this.march.add(feature, category, line);
          continue;
        }
        const linePositions = coordinates3D(line);
        if (
          style.arrow &&
          !isDefence &&
          (category === "红军行动方向" || category === "红军进攻方向")
        )
          this.previewCandidates.push({ line, style, category });
        if (isDefence) {
          const belt = this.addEntity(category, feature, {
            polyline: {
              positions: linePositions,
              material: new C.PolylineDashMaterialProperty({
                color: css(style.color).withAlpha(0.16),
                dashLength: 4,
              }),
              width: baseWidth * 4,
              clampToGround: true,
              zIndex: 3,
            },
          });
          this.routeEntries.push({
            kind: "defence-belt",
            entity: belt,
            date,
            category,
          });
        }
        if (style.arrow) {
          const casing = this.addEntity(category, feature, {
            polyline: {
              positions: linePositions,
              material: css(march ? "#651e13" : "#182c42").withAlpha(0.82),
              width: baseWidth + 3.5,
              clampToGround: true,
              zIndex: 2,
            },
          });
          this.routeEntries.push({
            kind: "casing",
            entity: casing,
            date,
            category,
          });
        }
        const entity = this.addEntity(category, feature, {
          polyline: {
            positions: linePositions,
            material,
            width: baseWidth,
            clampToGround: true,
            zIndex: category === "赤水河" ? 1 : 4,
          },
        });
        this.routeEntries.push({
          kind: "line",
          entity,
          date,
          category,
        });
        if (style.arrow) {
          const halo = this.addEntity(category, feature, {
            polyline: {
              positions: linePositions,
              material: css(style.color).withAlpha(0.13),
              width: baseWidth * 3.4,
              clampToGround: true,
              zIndex: 3,
            },
          });
          this.routeEntries.push({
            kind: "halo",
            entity: halo,
            date,
            category,
          });
          this.animation.add(line, category, style, entity, date);
          if (attributes.name && !this.routeLabelNames.has(attributes.name)) {
            this.routeLabelNames.add(attributes.name);
            const position = this.position(
              line[Math.floor((line.length - 1) / 2)],
            );
            const nameEntity = this.addEntity(category, feature, {
              position,
              label: {
                ...label(attributes.name, style.color, 3),
                showBackground: true,
                backgroundColor: css("#1b2119").withAlpha(0.62),
                backgroundPadding: new C.Cartesian2(5, 3),
              },
            });
            this.routeEntries.push({
              kind: "label",
              entity: nameEntity,
              date,
              category,
              route: true,
            });
            this.labelEntries.push({
              entity: nameEntity,
              position,
              category,
              text: attributes.name,
              priority: 2,
              route: true,
            });
          }
        }
      }
    } else if (type.endsWith("Polygon")) {
      const date = attributes.日期 || null;
      const material =
        this.areaMaterials[category] || css("#649ba5").withAlpha(0.18);
      const outlineColor = areaOutlineColors[category] || "#95bae3";
      for (const polygon of type === "Polygon" ? [coordinates] : coordinates) {
        if (!polygon[0]?.length) continue;
        const fill = this.addEntity(category, feature, {
          polygon: {
            hierarchy: polygonHierarchy(polygon),
            material,
            zIndex: 2,
          },
        });
        this.routeEntries.push({
          kind: "area",
          entity: fill,
          date,
          category,
        });
        const glow = this.addEntity(category, feature, {
          polyline: {
            positions: coordinates3D(polygon[0]),
            clampToGround: true,
            width: 11,
            material: css(outlineColor).withAlpha(0.16),
            zIndex: 3,
          },
        });
        this.routeEntries.push({
          kind: "area-glow",
          entity: glow,
          date,
          category,
        });
        const outline = this.addEntity(category, feature, {
          polyline: {
            positions: coordinates3D(polygon[0]),
            clampToGround: true,
            width: 2.6,
            material: css(outlineColor).withAlpha(0.95),
            zIndex: 4,
          },
        });
        this.routeEntries.push({
          kind: "area-outline",
          entity: outline,
          date,
          category,
        });
      }
    }
  }

  setStage(features) {
    this.highlight(null);
    this.march?.clear();
    this.animation.clear();
    for (const [name, source] of this.layers)
      if (name !== "赤水河") source.entities.removeAll();
    this.routeEntries = this.routeEntries.filter(
      (entry) => entry.category === "赤水河",
    );
    this.labelEntries = [];
    this.stepMarkerSource.entities.removeAll();
    this.features = features;
    for (const feature of features) {
      if (feature.geometry?.type.endsWith("LineString")) continue;
      this.addShape(feature);
    }
    for (const [category, group] of this.animation.groups)
      group.show = this.layers.get(category).show;
    this.labelEntries.sort((a, b) => a.priority - b.priority);
    this.labelsDirty = true;
    this.viewer.scene.requestRender();
  }

  /**
   * 按当前推演步骤重建路线：只添加当前步骤日期对应的线段，
   * 避免运行时对贴地折线切换 show 触发 Cesium GroundPolyline 批次问题。
   */
  setStep(activeDates, categories) {
    this.highlight(null);
    this.march?.clear();
    this.animation.clear();
    this.scheduleReveal();
    this.previewCandidates = [];
    this.previewSource.entities.removeAll();
    const kept = [];
    for (const entry of this.routeEntries) {
      if (entry.category === "赤水河") {
        kept.push(entry);
        continue;
      }
      this.layers.get(entry.category)?.entities.remove(entry.entity);
    }
    this.routeEntries = kept;
    this.labelEntries = this.labelEntries.filter((entry) => !entry.route);
    this.routeLabelNames.clear();

    for (const feature of this.features) {
      const type = feature.geometry?.type;
      if (!type || (!type.endsWith("LineString") && !type.endsWith("Polygon")))
        continue;
      if (
        activeDates &&
        feature.properties?.日期 &&
        !activeDates.has(feature.properties.日期)
      )
        continue;
      const category = featureCategory(feature);
      // 面状集结地域按日期显示，不受步骤的线状类别过滤影响。
      if (categories && !categories.has(category) && !type.endsWith("Polygon"))
        continue;
      this.addShape(feature, category);
    }

    for (const [category, group] of this.animation.groups)
      group.show = this.layers.get(category).show;
    this.animation.setStep(activeDates);
    // 行军线生长期间先隐藏路线箭头；生长结束后与标签一起出现。
    for (const group of this.animation.groups.values()) group.show = false;
    this.arrowsHiddenForReveal = true;
    this.labelEntries.sort((a, b) => a.priority - b.priority);
    this.labelsDirty = true;
    this.viewer.scene.requestRender();
  }

  clearStep() {
    this.setStep(null, null);
  }

  setStepMarkers(markers = [], step = {}) {
    this.stepMarkerSource.entities.removeAll();
    const icons = {
      battle: "战役-战斗",
      crossing: "战役-渡口",
      decision: "战役-决策",
      objective: "战役-目标",
    };
    for (const marker of markers) {
      const [lon, lat] = marker.coordinates;
      const ground = this.elevation(lon, lat);
      const icon = icons[marker.kind] || icons.objective;
      // 已有专题点位的名称不再重复标注；若该节点有日期/行动提示，则在下方补一行短注。
      const hasPlaceLabel = this.labelEntries.some(
        (entry) => entry.text === marker.name,
      );
      const note = marker.note;
      const graphics = {
        position: C.Cartesian3.fromDegrees(lon, lat, ground + 18),
        billboard: {
          image:
            this.markerIcons?.get(icon) ||
            assetUrl("assets/" + icon + ".svg"),
          width: 38,
          height: 38,
          verticalOrigin: C.VerticalOrigin.BOTTOM,
          disableDepthTestDistance: Infinity,
        },
        ellipse: {
          semiMajorAxis: 1400,
          semiMinorAxis: 1400,
          height: ground + 6,
          material: css("#f1c675").withAlpha(0.15),
          outline: true,
          outlineColor: css("#f1c675").withAlpha(0.55),
          outlineWidth: 2,
        },
      };
      const labelText = hasPlaceLabel
        ? ""
        : [marker.label || marker.name, note].filter(Boolean).join("\n");
      if (!this.sceneMode && labelText) {
        graphics.label = {
          text: labelText,
          font: hasPlaceLabel
            ? "11px Microsoft YaHei, sans-serif"
            : "bold 13px Microsoft YaHei, sans-serif",
          fillColor: css(hasPlaceLabel ? "#f0d28a" : "#f4d79a"),
          showBackground: true,
          backgroundColor: css("#0c1812").withAlpha(0.66),
          backgroundPadding: new C.Cartesian2(6, 3),
          horizontalOrigin: C.HorizontalOrigin.CENTER,
          verticalOrigin: C.VerticalOrigin.TOP,
          pixelOffset: new C.Cartesian2(0, hasPlaceLabel ? 4 : 7),
          disableDepthTestDistance: Infinity,
        };
      }
      this.stepMarkerSource.entities.add(graphics);
    }
    this.renderStepOverlays(step);
    this.viewer.scene.requestRender();
  }

  overlayLabel(text, color, options = {}) {
    return {
      text,
      font: "bold 11px Microsoft YaHei, sans-serif",
      fillColor: css(color),
      showBackground: true,
      backgroundColor: css("#201b13").withAlpha(0.7),
      backgroundPadding: new C.Cartesian2(6, 3),
      horizontalOrigin: C.HorizontalOrigin.CENTER,
      verticalOrigin: C.VerticalOrigin.BOTTOM,
      pixelOffset: new C.Cartesian2(options.offsetX ?? 0, options.offsetY ?? -6),
      disableDepthTestDistance: Infinity,
    };
  }

  renderStepOverlays(step) {
    if (step.battleArea) {
      const area = step.battleArea;
      const ground = this.elevation(area.lon, area.lat);
      this.stepMarkerSource.entities.add({
        position: C.Cartesian3.fromDegrees(area.lon, area.lat, ground + 10),
        ellipse: {
          semiMajorAxis: area.radius,
          semiMinorAxis: area.radius,
          height: ground + 4,
          material: css("#c95137").withAlpha(0.045),
          outline: true,
          outlineColor: css("#c95137").withAlpha(0.55),
          outlineWidth: 2,
        },
      });
    }

    if (step.intentArrow) {
      const intent = step.intentArrow;
      const positions = coordinates3D([intent.from, intent.to]);
      this.stepMarkerSource.entities.add({
        polyline: {
          positions,
          width: 7,
          clampToGround: true,
          zIndex: 6,
          material: css("#2a2117").withAlpha(0.18),
        },
      });
      this.stepMarkerSource.entities.add({
        polyline: {
          positions,
          width: 3.5,
          clampToGround: true,
          zIndex: 7,
          material: new C.PolylineDashMaterialProperty({
            color: css("#e0b96e"),
            dashLength: 12,
          }),
        },
      });

      // 用两段短折线画 V 形箭头，避免 PolylineArrow 在贴地长线上过细。
      const [toLon, toLat] = intent.to;
      const [fromLon, fromLat] = intent.from;
      const angle = Math.atan2(
        (fromLon - toLon) * Math.cos((toLat * Math.PI) / 180),
        fromLat - toLat,
      );
      const arrowPoints = [];
      for (const side of [-1, 1]) {
        const direction = angle + side * 0.42;
        const length = 0.02;
        arrowPoints.push([
          toLon + (Math.sin(direction) * length) / Math.cos((toLat * Math.PI) / 180),
          toLat + Math.cos(direction) * length,
        ]);
      }
      for (const point of arrowPoints) {
        this.stepMarkerSource.entities.add({
          polyline: {
            positions: coordinates3D([intent.to, point]),
            width: 4,
            clampToGround: true,
            zIndex: 8,
            material: css("#e0b96e"),
          },
        });
      }
      this.stepMarkerSource.entities.add({
        position: this.position(intent.to, 28),
        point: {
          pixelSize: 6,
          color: css("#f0d28a"),
          outlineColor: css("#2a2117"),
          outlineWidth: 2,
          disableDepthTestDistance: Infinity,
        },
      });

      const labelPosition =
        intent.labelPosition || [
          (intent.from[0] + intent.to[0]) / 2,
          (intent.from[1] + intent.to[1]) / 2,
        ];
      this.stepMarkerSource.entities.add({
        position: this.position(labelPosition, 40),
        label: this.overlayLabel(intent.label, "#e8c887", { offsetY: 8 }),
      });
    }

    for (const annotation of step.annotations || []) {
      this.stepMarkerSource.entities.add({
        position: this.position([annotation.lon, annotation.lat], 36),
        point: {
          pixelSize: 5,
          color: css("#f0d28a"),
          outlineColor: css("#2a2117"),
          outlineWidth: 2,
          disableDepthTestDistance: Infinity,
        },
        label: this.overlayLabel(annotation.text, "#f0d28a", {
          offsetX: annotation.offsetX ?? 0,
          offsetY: annotation.offsetY ?? -6,
        }),
      });
    }

    if (step.annotations?.length || step.intentArrow || step.battleArea)
      this.viewer.scene.requestRender();
  }

  setSceneMode(active) {
    this.sceneMode = Boolean(active);
    this.labelsDirty = true;
    if (this.sceneMode) {
      for (const entry of this.labelEntries) entry.entity.label.show = false;
    } else {
      this.positionLabels();
    }
    this.viewer.scene.requestRender();
  }

  setSceneOverlays(scene = null) {
    this.sceneOverlaySource.entities.removeAll();
    this.sceneLabels.clear();
    this.sceneAreas.clear();
    this.currentSceneId = scene?.id || null;
    this.currentMood = scene?.mood || "day";
    this.hideScenePieces = Boolean(scene?.hidePieces);
    if (!scene) {
      this.viewer.scene.requestRender();
      return;
    }
    for (const item of scene.labels || []) this.addSceneLabel(item);
    for (const item of scene.lines || []) this.addSceneLine(item);
    for (const item of scene.areas || []) this.addSceneArea(item);
    for (const item of scene.symbols || []) this.addSceneSymbol(item);
    for (const item of scene.routes || []) this.addSceneRoute(item);
    this.viewer.scene.requestRender();
  }

  addSceneRoute(item) {
    if (!this.march || !item?.points || item.points.length < 2) return;
    const category = item.category || "红军行动方向";
    const feature = {
      type: "Feature",
      properties: {
        name: item.name || "",
        type: category,
        日期: item.date || "",
      },
      geometry: {
        type: "LineString",
        coordinates: item.points,
      },
    };
    this.march.add(feature, category, smoothLine(item.points), null, {
      dashed: Boolean(item.dash),
      alpha: item.alpha,
      state: item.state,
    });
    this.viewer.scene.requestRender();
  }

  addSceneSymbol(item) {
    const position = this.position([item.lon, item.lat], 36);
    const offset = new C.Cartesian2(item.offsetX || 0, item.offsetY || 0);
    const addBillboard = (iconName, width, height, pixelOffset = offset) => {
      const image = this.markerIcons.get(iconName);
      if (!image) return;
      this.sceneOverlaySource.entities.add({
        position,
        billboard: {
          image,
          width,
          height,
          pixelOffset,
          disableDepthTestDistance: Infinity,
        },
      });
    };

    if (item.type === "ferry") {
      if (item.icon !== false) addBillboard("战役-渡口", 23, 23);
      if (item.pulse !== false) {
        const ring = this.markerIcons.get("场景-脉冲环");
        if (ring) {
          for (let index = 0; index < 2; index += 1) {
            const phaseOffset = index * 0.5;
            const scale = new C.CallbackProperty(() => {
              const phase = ((performance.now() / 1700 + phaseOffset) % 1 + 1) % 1;
              return 0.62 + phase * 1.15;
            }, false);
            const color = new C.CallbackProperty(() => {
              const phase = ((performance.now() / 1700 + phaseOffset) % 1 + 1) % 1;
              return css("#ffe1a3").withAlpha((1 - phase) * 0.78);
            }, false);
            this.sceneOverlaySource.entities.add({
              position,
              billboard: {
                image: ring,
                width: 64,
                height: 64,
                pixelOffset: offset,
                scale,
                color,
                disableDepthTestDistance: Infinity,
              },
            });
          }
        }
      }
    } else if (item.type === "pass") {
      addBillboard("场景-隘口", 34, 34);
    } else if (item.type === "salt") {
      addBillboard("场景-盐船", 25, 25);
    } else if (item.type === "day") {
      addBillboard("场景-昼", 27, 27);
    } else if (item.type === "battle") {
      addBillboard("战役-战斗", 26, 26);
    } else if (item.type === "crossing") {
      addBillboard("战役-渡口", 23, 23);
    } else if (item.type === "stealth") {
      addBillboard("场景-隐蔽", item.size || 28, item.size || 28);
      if (item.pulse !== false) {
        const ring = this.markerIcons.get("场景-脉冲环");
        if (ring) {
          const scale = new C.CallbackProperty(() => {
            const phase = ((performance.now() / 2600) % 1 + 1) % 1;
            return 0.75 + phase * 1.1;
          }, false);
          const color = new C.CallbackProperty(() => {
            const phase = ((performance.now() / 2600) % 1 + 1) % 1;
            return css("#9fc7a5").withAlpha((1 - phase) * 0.55);
          }, false);
          this.sceneOverlaySource.entities.add({
            position,
            billboard: {
              image: ring,
              width: 66,
              height: 66,
              pixelOffset: offset,
              scale,
              color,
              disableDepthTestDistance: Infinity,
            },
          });
        }
      }
    } else if (item.type === "feint") {
      addBillboard("场景-佯攻", item.size || 27, item.size || 27);
      if (item.pulse !== false) {
        const ring = this.markerIcons.get("场景-脉冲环");
        if (ring) {
          const scale = new C.CallbackProperty(() => {
            const phase = ((performance.now() / 1400) % 1 + 1) % 1;
            return 0.65 + phase * 1.15;
          }, false);
          const color = new C.CallbackProperty(() => {
            const phase = ((performance.now() / 1400) % 1 + 1) % 1;
            return css("#f0a64b").withAlpha((1 - phase) * 0.75);
          }, false);
          this.sceneOverlaySource.entities.add({
            position,
            billboard: {
              image: ring,
              width: 60,
              height: 60,
              pixelOffset: offset,
              scale,
              color,
              disableDepthTestDistance: Infinity,
            },
          });
        }
      }
    }

    if (item.label) {
      this.sceneOverlaySource.entities.add({
        position,
        label: this.overlayLabel(item.label, item.color || "#f0d28a", {
          offsetX: item.labelOffsetX ?? 0,
          offsetY: item.labelOffsetY ?? 18,
        }),
      });
    }
  }

  addSceneLabel(item) {
    const entity = this.sceneOverlaySource.entities.add({
      position: this.position([item.lon, item.lat], 60),
      label: {
        text: item.text,
        font: `bold ${Math.max(15, (item.size || 15) + 2)}px Microsoft YaHei, sans-serif`,
        fillColor: css(item.color || "#f0d28a"),
        showBackground: true,
        backgroundColor: css("#111d1c").withAlpha(0.88),
        backgroundPadding: new C.Cartesian2(9, 6),
        horizontalOrigin: C.HorizontalOrigin.CENTER,
        verticalOrigin: C.VerticalOrigin.CENTER,
        pixelOffset: new C.Cartesian2(item.offsetX || 0, item.offsetY || 0),
        disableDepthTestDistance: Infinity,
      },
    });
    if (item.id) this.sceneLabels.set(item.id, entity);
    this.labelsDirty = true;
    return entity;
  }

  addSceneLine(item) {
    const points = item.points || [];
    if (points.length < 2) return;
    const growMs = item.duration ?? 1200;
    const positions = this.progressiveCoordinates(
      points.map(([lon, lat]) => this.position([lon, lat], 28)),
      growMs,
    );
    this.sceneRevealUntil = Math.max(
      this.sceneRevealUntil,
      performance.now() + growMs + 120,
    );
    this.sceneOverlaySource.entities.add({
      polyline: {
        positions,
        width: item.width || 3,
        clampToGround: false,
        zIndex: 9,
        material: item.dash
          ? new C.PolylineDashMaterialProperty({
              color: css(item.color || "#e0b96e"),
              dashLength: 14,
            })
          : css(item.color || "#e0b96e"),
      },
    });
    const middle =
      points.length === 2
        ? [
            (points[0][0] + points[1][0]) / 2,
            (points[0][1] + points[1][1]) / 2,
          ]
        : points[Math.floor(points.length / 2)];
    if (item.label) {
      this.sceneOverlaySource.entities.add({
        position: this.position(middle, 55),
        label: this.overlayLabel(item.label, item.color || "#f0d28a", {
          offsetX: item.labelOffsetX ?? 0,
          offsetY: item.labelOffsetY ?? 10,
        }),
      });
      this.labelsDirty = true;
    }
    if (item.icon === "bridge") {
      const image = this.markerIcons.get("场景-浮桥");
      if (image) {
        this.sceneOverlaySource.entities.add({
          position: this.position(middle, 62),
          billboard: {
            image,
            width: 30,
            height: 30,
            pixelOffset: new C.Cartesian2(0, -16),
            disableDepthTestDistance: Infinity,
          },
        });
        this.labelsDirty = true;
      }
    }
  }

  addSceneArea(item) {
    const ground = this.elevation(item.lon, item.lat) * (this.viewer.scene.verticalExaggeration ?? 1);
    const entity = this.sceneOverlaySource.entities.add({
      position: C.Cartesian3.fromDegrees(item.lon, item.lat, ground + 12),
      ellipse: {
        semiMajorAxis: item.radius || 6000,
        semiMinorAxis: item.radius || 6000,
        height: ground + 5,
        material: css(item.color || "#e0b14f").withAlpha(0.1),
        outline: true,
        outlineColor: css(item.color || "#e0b14f").withAlpha(0.7),
        outlineWidth: 2,
      },
    });
    if (item.id) this.sceneAreas.set(item.id, entity);
    if (item.label) {
      const labelLat = item.lat + (item.radius || 6000) / 111000;
      const labelEntity = this.sceneOverlaySource.entities.add({
        position: this.position([item.lon, labelLat], 45),
        label: this.overlayLabel(item.label, item.color || "#f0d28a", {
          offsetY: 2,
        }),
      });
      if (item.id) this.sceneLabels.set(`${item.id}-label`, labelEntity);
    }
  }

  updateSceneLabel(id, data) {
    const entity = this.sceneLabels.get(id);
    if (!entity) return;
    if (data.text !== undefined) entity.label.text = data.text;
    if (data.color) entity.label.fillColor = css(data.color);
    this.labelsDirty = true;
    this.viewer.scene.requestRender();
  }

  resizeSceneArea(id, radius) {
    const entity = this.sceneAreas.get(id);
    if (!entity) return;
    entity.ellipse.semiMajorAxis = radius;
    entity.ellipse.semiMinorAxis = radius;
    this.viewer.scene.requestRender();
  }

  focusOverviewStage(activeStage = null) {
    if (this.march) {
      this.march.active = activeStage;
      this.viewer.scene.requestRender();
      return;
    }
    for (const { stage, entity, color } of this.overviewEntries) {
      const active = activeStage === null || stage === activeStage;
      entity.polyline.material = css(color).withAlpha(active ? 0.9 : 0.16);
      entity.polyline.width = activeStage === null ? 3.6 : active ? 6 : 1.8;
    }
    this.viewer.scene.requestRender();
  }

  setSceneLayerMask(hidden = []) {
    const hiddenSet = new Set(hidden);
    for (const [name, source] of this.layers) {
      source.show = name === "赤水河" || !hiddenSet.has(name);
    }
    this.labelsDirty = true;
    this.viewer.scene.requestRender();
  }

  setOverview(stages = null) {
    if (this.march) {
      this.march.overview = [];
      this.march.active = null;
      this.march.dirty = true;
      stages?.forEach((features, stage) => {
        for (const f of features) {
          const g = f.geometry;
          if (!g?.type.endsWith("LineString")) continue;
          const type = featureCategory(f);
          if (!["红军行动方向", "红军进攻方向"].includes(type)) continue;
          for (const line of g.type === "LineString" ? [g.coordinates] : g.coordinates)
            if (line.length > 1) this.march.add(f, type, smoothLine(snapLine(line)), stage);
        }
      });
      this.viewer.scene.requestRender();
      return;
    }
    this.overviewSource.entities.removeAll();
    this.overviewEntries = [];
    if (!stages) {
      this.viewer.scene.requestRender();
      return;
    }
    const palette = ["#b52f19", "#995200", "#135079", "#742c64"];
    const redCategories = new Set(["红军行动方向", "红军进攻方向"]);
    stages.forEach((features, stageIndex) => {
      const candidates = [];
      for (const feature of features) {
        const type = feature.geometry?.type;
        if (!type?.endsWith("LineString")) continue;
        const category = featureCategory(feature);
        if (!redCategories.has(category)) continue;
        for (const line of type === "LineString"
          ? [feature.geometry.coordinates]
          : feature.geometry.coordinates) {
          if (line.length < 2) continue;
          let length = 0;
          for (let i = 1; i < line.length; i += 1) {
            const dx = (line[i][0] - line[i - 1][0]) * 102000;
            const dy = (line[i][1] - line[i - 1][1]) * 111000;
            length += Math.hypot(dx, dy);
          }
          candidates.push({ line, length });
        }
      }
      candidates
        .sort((a, b) => b.length - a.length)
        .forEach(({ line }) => {
          const color = palette[stageIndex % palette.length];
          const entity = this.overviewSource.entities.add({
            polyline: {
              positions: coordinates3D(smoothLine(snapLine(line))),
              width: 2.8,
              clampToGround: true,
              zIndex: 8,
              material: css(color).withAlpha(0.78),
            },
          });
          this.overviewEntries.push({ stage: stageIndex, entity, color });
        });
    });
    this.viewer.scene.requestRender();
  }

  toggle(category, visible) {
    this.layers.get(category).show = visible;
    const arrows = this.animation.groups.get(category);
    if (arrows) arrows.show = visible;
    this.labelsDirty = true;
    this.viewer.scene.requestRender();
  }

  positionLabels() {
    this.labelsDirty = false;
    const boxes = [];
    let changed = false;
    const { scene } = this.viewer;
    const uiBoxes = this.collectUiBoxes();
    if (this.sceneMode) {
      for (const { entity } of this.labelEntries) {
        if (entity.label?.show?.getValue?.() !== false) {
          entity.label.show = false;
          changed = true;
        }
      }
      if (this.layoutOverlayLabels(uiBoxes)) changed = true;
      if (changed) scene.requestRender();
      return;
    }
    const occupied = [...uiBoxes];
    if (this.layoutOverlayLabels(occupied)) changed = true;
    for (const { entity, category, position, text, route } of this.labelEntries) {
      if (route && this.revealActive) {
        if (entity.label.show?.getValue() !== false) {
          entity.label.show = false;
          changed = true;
        }
        continue;
      }
      const screen = scene.cartesianToCanvasCoordinates(position);
      let show = false;
      if (
        screen &&
        this.layers.get(category).show &&
        screen.x >= 0 &&
        screen.y >= 0 &&
        screen.x < scene.canvas.clientWidth &&
        screen.y < scene.canvas.clientHeight
      ) {
        const box = {
          left: screen.x + 4,
          right: screen.x + 4 + text.length * 13,
          top: screen.y - 14,
          bottom: screen.y + 2,
        };
        show =
          this.featureForEntity.get(entity) === this.selected ||
          !occupied.some(
            (other) =>
              box.left < other.right &&
              other.left < box.right &&
              box.top < other.bottom &&
              other.top < box.bottom,
          ) &&
          !boxes.some(
            (other) =>
              box.left < other.right &&
              other.left < box.right &&
              box.top < other.bottom &&
              other.top < box.bottom,
          );
        if (show) boxes.push(box);
      }
      if (entity.label.show?.getValue() !== show) {
        entity.label.show = show;
        changed = true;
      }
    }
    if (changed) scene.requestRender();
  }

  collectUiBoxes() {
    const canvasRect = this.viewer.canvas.getBoundingClientRect();
    const boxes = [];
    for (const node of document.querySelectorAll(
      ".step-intro,.operation-player,.scene-player,.film-heading,.film-caption,.map-tools,.north,.rejoin,.info-rail",
    )) {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        boxes.push({
          left: rect.left - canvasRect.left - 6,
          top: rect.top - canvasRect.top - 6,
          right: rect.right - canvasRect.left + 6,
          bottom: rect.bottom - canvasRect.top + 6,
        });
      }
    }
    return boxes;
  }

  layoutOverlayLabels(occupied) {
    const { scene, clock } = this.viewer;
    const width = scene.canvas.clientWidth;
    const height = scene.canvas.clientHeight;
    if (!width || !height) return false;
    const time = clock.currentTime;
    const sources = this.sceneMode
      ? [this.sceneOverlaySource]
      : [this.stepMarkerSource];
    let changed = false;
    const overlapArea = (a) => {
      let total = 0;
      for (const b of occupied) {
        const dx = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (dx > 0 && dy > 0) total += dx * dy;
      }
      return total;
    };
    // First pass: reserve screen boxes for all visible icons/billboards and troop badges
    // so text labels actively avoid overlapping ferry rings, bridge icons, salt boats, and unit plates.
    for (const source of sources) {
      if (!source?.show) continue;
      for (const entity of source.entities.values) {
        if (!entity.show || !entity.billboard || !entity.position) continue;
        const world = entity.position.getValue(time);
        const screen = world && scene.cartesianToCanvasCoordinates(world);
        if (!screen) continue;
        const bw = entity.billboard.width?.getValue(time) ?? 30;
        const bh = entity.billboard.height?.getValue(time) ?? 30;
        const po = entity.billboard.pixelOffset?.getValue(time) ?? C.Cartesian2.ZERO;
        const vo = entity.billboard.verticalOrigin?.getValue(time);
        const cx = screen.x + (po.x ?? 0);
        const cy = screen.y + (po.y ?? 0);
        const top =
          vo === C.VerticalOrigin.BOTTOM
            ? cy - bh
            : vo === C.VerticalOrigin.TOP
              ? cy
              : cy - bh / 2;
        occupied.push({
          left: cx - bw / 2 - 4,
          right: cx + bw / 2 + 4,
          top: top - 4,
          bottom: top + bh + 4,
        });
      }
    }
    if (this.march?.badgeHits?.length) {
      for (const b of this.march.badgeHits) {
        occupied.push({
          left: b.x - b.r - 4,
          right: b.x + b.r + 4,
          top: b.y - b.t - 4,
          bottom: b.y + b.t + 4,
        });
      }
    }
    for (const source of sources) {
      if (!source?.show) continue;
      for (const entity of source.entities.values) {
        if (!entity.show || !entity.label || !entity.position) continue;
        const text = entity.label.text?.getValue(time);
        if (!text) continue;
        const world = entity.position.getValue(time);
        const screen = world && scene.cartesianToCanvasCoordinates(world);
        if (!screen) continue;
        if (!entity._baseLabelOffset) {
          const cur = entity.label.pixelOffset?.getValue(time);
          entity._baseLabelOffset = { x: cur?.x ?? 0, y: cur?.y ?? 0 };
        }
        const base = entity._baseLabelOffset;
        const lines = String(text).split("\n");
        const maxChars = Math.max(...lines.map((l) => l.length));
        const boxW = Math.min(220, maxChars * 14 + 22);
        const boxH = lines.length * 19 + 12;
        const vOrigin = entity.label.verticalOrigin?.getValue(time);
        const makeBox = (ox, oy) => {
          const cx = screen.x + ox;
          const cy = screen.y + oy;
          const top =
            vOrigin === C.VerticalOrigin.TOP
              ? cy - 2
              : vOrigin === C.VerticalOrigin.BOTTOM
                ? cy - boxH + 2
                : cy - boxH / 2;
          return {
            left: cx - boxW / 2,
            right: cx + boxW / 2,
            top,
            bottom: top + boxH,
          };
        };
        const candidates = [
          [base.x, base.y],
          [base.x, base.y - 30],
          [base.x, base.y + 30],
          [base.x + 52, base.y],
          [base.x - 52, base.y],
          [base.x + 48, base.y - 30],
          [base.x - 48, base.y - 30],
          [base.x + 48, base.y + 30],
          [base.x - 48, base.y + 30],
          [base.x, base.y - 58],
          [base.x, base.y + 58],
          [base.x + 78, base.y],
          [base.x - 78, base.y],
          [base.x + 68, base.y - 42],
          [base.x - 68, base.y - 42],
          [base.x + 68, base.y + 42],
          [base.x - 68, base.y + 42],
          [base.x, base.y - 84],
          [base.x, base.y + 84],
        ];
        let chosen = candidates[0];
        let chosenBox = makeBox(chosen[0], chosen[1]);
        let bestScore = Infinity;
        for (const [ox, oy] of candidates) {
          const b = makeBox(ox, oy);
          const inView =
            b.left >= 8 &&
            b.right <= width - 8 &&
            b.top >= 8 &&
            b.bottom <= height - 8;
          const area = overlapArea(b);
          if (inView && area === 0) {
            chosen = [ox, oy];
            chosenBox = b;
            bestScore = 0;
            break;
          }
          const score = area + (inView ? 0 : 1e6);
          if (score < bestScore) {
            bestScore = score;
            chosen = [ox, oy];
            chosenBox = b;
          }
        }
        const cur = entity.label.pixelOffset?.getValue(time);
        if (!cur || Math.abs(cur.x - chosen[0]) > 0.5 || Math.abs(cur.y - chosen[1]) > 0.5) {
          entity.label.pixelOffset = new C.Cartesian2(chosen[0], chosen[1]);
          changed = true;
        }
        occupied.push({
          left: chosenBox.left - 4,
          right: chosenBox.right + 4,
          top: chosenBox.top - 3,
          bottom: chosenBox.bottom + 3,
        });
      }
    }
    return changed;
  }

  highlight(feature) {
    for (const restore of this.selection) restore();
    this.selection = [];
    this.selected = feature;
    if (feature) {
      for (const source of this.layers.values())
        for (const entity of source.entities.values) {
          if (this.featureForEntity.get(entity) !== feature) continue;
          for (const [graphic, key, value] of [
            [entity.polyline, "material", C.Color.GOLD],
            [entity.polygon, "material", C.Color.GOLD.withAlpha(0.45)],
            [entity.point, "pixelSize", 11],
            [entity.billboard, "scale", 1.45],
            [entity.label, "fillColor", C.Color.GOLD],
          ]) {
            if (!graphic) continue;
            const old = graphic[key];
            graphic[key] = value;
            this.selection.push(() => {
              graphic[key] = old;
            });
          }
        }
    }
    this.labelsDirty = true;
    this.viewer.scene.requestRender();
  }
}
