import { assetUrl } from "./assets.js";

const C = window.Cesium;
const css = C.Color.fromCssColorString;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

function geoHeading(a, b) {
  const dLon = (b[0] - a[0]) * Math.cos(((a[1] + b[1]) * 0.5 * Math.PI) / 180);
  const dLat = b[1] - a[1];
  return Math.atan2(dLon, dLat);
}

// Lightweight Marching Squares contour extractor over the local DEM grid.
function extractContours(elevationFn, bounds, levels, cols = 44, rows = 40) {
  const [west, south, east, north] = bounds;
  const grid = new Float32Array((cols + 1) * (rows + 1));
  for (let r = 0; r <= rows; r += 1) {
    const lat = south + ((north - south) * r) / rows;
    for (let c = 0; c <= cols; c += 1) {
      const lon = west + ((east - west) * c) / cols;
      grid[r * (cols + 1) + c] = elevationFn(lon, lat);
    }
  }
  const dLon = (east - west) / cols;
  const dLat = (north - south) / rows;
  const results = [];

  for (const level of levels) {
    const segs = [];
    const interp = (v1, v2) => {
      const d = v2 - v1;
      return Math.abs(d) < 1e-6 ? 0.5 : clamp01((level - v1) / d);
    };
    for (let r = 0; r < rows; r += 1) {
      const lat0 = south + r * dLat;
      const lat1 = lat0 + dLat;
      for (let c = 0; c < cols; c += 1) {
        const lon0 = west + c * dLon;
        const lon1 = lon0 + dLon;
        const v00 = grid[r * (cols + 1) + c];
        const v10 = grid[r * (cols + 1) + c + 1];
        const v11 = grid[(r + 1) * (cols + 1) + c + 1];
        const v01 = grid[(r + 1) * (cols + 1) + c];
        const mask =
          (v00 >= level ? 1 : 0) |
          (v10 >= level ? 2 : 0) |
          (v11 >= level ? 4 : 0) |
          (v01 >= level ? 8 : 0);
        if (mask === 0 || mask === 15) continue;
        const e0 = [lon0 + dLon * interp(v00, v10), lat0]; // bottom
        const e1 = [lon1, lat0 + dLat * interp(v10, v11)]; // right
        const e2 = [lon0 + dLon * interp(v01, v11), lat1]; // top
        const e3 = [lon0, lat0 + dLat * interp(v00, v01)]; // left
        const table = {
          1: [[e3, e0]],
          2: [[e0, e1]],
          3: [[e3, e1]],
          4: [[e1, e2]],
          5: [[e3, e2], [e0, e1]],
          6: [[e0, e2]],
          7: [[e3, e2]],
          8: [[e2, e3]],
          9: [[e0, e2]],
          10: [[e0, e3], [e1, e2]],
          11: [[e1, e2]],
          12: [[e1, e3]],
          13: [[e0, e1]],
          14: [[e3, e0]],
        };
        for (const pair of table[mask] || []) segs.push(pair);
      }
    }
    // Stitch adjacent segments into continuous polylines to reduce entity count.
    const keyOf = ([lon, lat]) => `${Math.round(lon * 2e4)},${Math.round(lat * 2e4)}`;
    const adj = new Map();
    segs.forEach((seg, idx) => {
      const k0 = keyOf(seg[0]);
      const k1 = keyOf(seg[1]);
      if (!adj.has(k0)) adj.set(k0, []);
      if (!adj.has(k1)) adj.set(k1, []);
      adj.get(k0).push([idx, 0]);
      adj.get(k1).push([idx, 1]);
    });
    const used = new Uint8Array(segs.length);
    const lines = [];
    for (let i = 0; i < segs.length; i += 1) {
      if (used[i]) continue;
      used[i] = 1;
      const chain = [segs[i][0], segs[i][1]];
      const extend = (atEnd) => {
        for (;;) {
          const tip = atEnd ? chain[chain.length - 1] : chain[0];
          const list = adj.get(keyOf(tip)) || [];
          let found = false;
          for (const [idx, side] of list) {
            if (used[idx]) continue;
            used[idx] = 1;
            const nextPt = segs[idx][side === 0 ? 1 : 0];
            if (atEnd) chain.push(nextPt);
            else chain.unshift(nextPt);
            found = true;
            break;
          }
          if (!found) break;
        }
      };
      extend(true);
      extend(false);
      if (chain.length >= 6) lines.push(chain);
    }
    results.push({ level, lines });
  }
  return results;
}

function samplePolyline(points, stepsPerSeg = 6) {
  const out = [];
  for (let i = 0; i < points.length - 1; i += 1) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    for (let s = 0; s < stepsPerSeg; s += 1) {
      const t = s / stepsPerSeg;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    }
  }
  out.push(points[points.length - 1]);
  return out;
}

function sliceCartesians(positions, fraction) {
  if (positions.length < 2) return positions;
  const f = clamp01(fraction);
  if (f <= 0.001) return [positions[0], positions[0]];
  if (f >= 0.999) return positions;
  const scaled = f * (positions.length - 1);
  const idx = Math.floor(scaled);
  const frac = scaled - idx;
  const out = positions.slice(0, idx + 1);
  if (idx + 1 < positions.length) {
    out.push(
      C.Cartesian3.lerp(
        positions[idx],
        positions[idx + 1],
        frac,
        new C.Cartesian3(),
      ),
    );
  }
  return out.length >= 2 ? out : [positions[0], positions[0]];
}

function tipCartesian(positions, fraction) {
  if (!positions.length) return C.Cartesian3.ZERO;
  const f = clamp01(fraction);
  const scaled = f * (positions.length - 1);
  const idx = Math.min(positions.length - 1, Math.floor(scaled));
  const next = Math.min(positions.length - 1, idx + 1);
  return C.Cartesian3.lerp(
    positions[idx],
    positions[next],
    scaled - idx,
    new C.Cartesian3(),
  );
}

/**
 * Elevation-native tactical close-up layer for key terrain-driven battles
 * (currently S09 Loushanguan; structured to extend to S03/S04 Qinggangpo).
 */
export class TacticalOverlay {
  constructor(viewer, battle) {
    this.viewer = viewer;
    this.battle = battle;
    this.source = new C.CustomDataSource("战术特写");
    this.viewer.dataSources.add(this.source);
    this.source.show = false;
    this.sceneId = null;
    this.elapsed = 0;
    this.exaggeration = 1;
    this.models = [];
    this.buildSeq = 0;
  }

  elev(lon, lat, lift = 0) {
    return this.battle.elevation(lon, lat) * this.exaggeration + lift;
  }

  pt(lon, lat, lift = 28) {
    return C.Cartesian3.fromDegrees(lon, lat, this.elev(lon, lat, lift));
  }

  clearModels() {
    this.buildSeq += 1;
    const primitives = this.viewer?.scene?.primitives;
    for (const item of this.models) {
      if (item.model && primitives && !this.viewer.isDestroyed()) {
        primitives.remove(item.model);
      }
    }
    this.models = [];
  }

  addSoldierPiece({
    positionFn,
    headingFn,
    visibleFn = () => true,
    marchingFn = () => false,
    scale = 75,
    minimumPixelSize = 44,
    maximumScale = 180,
    pedestalColor = "#e63b29",
    pedestalRadius = 110,
  }) {
    const seq = this.buildSeq;
    const scene = this.viewer.scene;
    const item = {
      positionFn,
      headingFn,
      visibleFn,
      marchingFn,
      phase: 0,
      model: null,
    };
    this.models.push(item);

    // Ground bronze/crimson chess pedestal ring anchored to the DEM below the 3D piece.
    this.source.entities.add({
      position: new C.CallbackProperty(() => positionFn(), false),
      ellipse: {
        semiMajorAxis: pedestalRadius,
        semiMinorAxis: pedestalRadius,
        heightReference: C.HeightReference.NONE,
        height: new C.CallbackProperty(() => {
          const cart = C.Cartographic.fromCartesian(positionFn());
          return cart ? cart.height - 6 : 0;
        }, false),
        material: new C.ColorMaterialProperty(
          new C.CallbackProperty(
            () => css(pedestalColor).withAlpha(visibleFn() ? 0.34 : 0),
            false,
          ),
        ),
        outline: true,
        outlineColor: new C.CallbackProperty(
          () => css("#ffe4a0").withAlpha(visibleFn() ? 0.88 : 0),
          false,
        ),
        outlineWidth: 2,
      },
    });

    const initPos = positionFn();
    const initHpr = new C.HeadingPitchRoll(headingFn() || 0, 0, 0);
    C.Model.fromGltfAsync({
      url: assetUrl("assets/soldier-1935.glb"),
      modelMatrix: C.Transforms.headingPitchRollToFixedFrame(initPos, initHpr),
      scale,
      minimumPixelSize,
      maximumScale,
      shadows: C.ShadowMode.DISABLED,
      allowPicking: false,
      show: false,
    })
      .then((model) => {
        if (seq !== this.buildSeq || this.viewer.isDestroyed()) {
          model.destroy();
          return;
        }
        item.model = scene.primitives.add(model);
        model.activeAnimations.animateWhilePaused = true;
        model.readyEvent.addEventListener(() => {
          if (seq !== this.buildSeq || model.isDestroyed()) return;
          model.activeAnimations.add({
            name: "March",
            loop: C.ModelAnimationLoop.REPEAT,
            animationTime: () => item.phase,
          });
          scene.requestRender();
        });
        this.syncModels();
        scene.requestRender();
      })
      .catch((error) => console.error("TacticalOverlay 3D piece", error));
  }

  syncModels() {
    for (const item of this.models) {
      if (!item.model || item.model.isDestroyed()) continue;
      const visible = Boolean(item.visibleFn());
      item.model.show = visible;
      if (!visible) continue;
      const pos = item.positionFn();
      const heading = item.headingFn() || 0;
      item.model.modelMatrix = C.Transforms.headingPitchRollToFixedFrame(
        pos,
        new C.HeadingPitchRoll(heading, 0, 0),
      );
      if (item.marchingFn()) {
        item.phase = (this.elapsed * 0.00145) % 10;
      }
    }
  }

  show(scene) {
    this.clearModels();
    this.source.entities.removeAll();
    this.elapsed = 0;
    const supported = scene && (scene.id === "S03" || scene.id === "S04" || scene.id === "S09" || scene.id === "S13");
    if (!supported) {
      this.sceneId = null;
      this.source.show = false;
      this.viewer.scene.requestRender();
      return;
    }
    this.sceneId = scene.id;
    this.exaggeration = scene.exaggeration ?? 1;
    this.source.show = true;
    if (scene.id === "S03") this.buildS03();
    else if (scene.id === "S04") this.buildS04();
    else if (scene.id === "S09") this.buildS09();
    else if (scene.id === "S13") this.buildS13();
    this.viewer.scene.requestRender();
  }

  hide() {
    this.clearModels();
    if (!this.sceneId && !this.source.show) return;
    this.sceneId = null;
    this.source.show = false;
    this.source.entities.removeAll();
    this.viewer.scene.requestRender();
  }

  update(elapsed, scene) {
    if (!this.sceneId || !scene || scene.id !== this.sceneId) return;
    this.elapsed = elapsed || 0;
    this.syncModels();
  }

  // Shared helper: render local DEM contours for Qinggangpo (S03 & S04).
  addQinggangpoContours(fadeFn = () => 1) {
    const contourLevels = [
      { level: 420, color: "#d8b46a", alpha: 0.24, width: 1.2 },
      { level: 560, color: "#e8c474", alpha: 0.34, width: 1.5 },
      { level: 700, color: "#f6d27a", alpha: 0.48, width: 1.9 },
    ];
    const contours = extractContours(
      (lon, lat) => this.battle.elevation(lon, lat),
      [106.010, 28.248, 106.092, 28.306],
      contourLevels.map((c) => c.level),
      42,
      38,
    );
    contours.forEach(({ lines }, idx) => {
      const style = contourLevels[idx];
      const baseColor = css(style.color);
      for (const line of lines) {
        const positions = line.map(([lon, lat]) => this.pt(lon, lat, 16));
        this.source.entities.add({
          polyline: {
            positions,
            width: style.width,
            material: new C.ColorMaterialProperty(
              new C.CallbackProperty(
                () => baseColor.withAlpha(style.alpha * fadeFn()),
                false,
              ),
            ),
          },
        });
      }
    });
  }

  // S03 青杠坡：谷口设伏（13s）— 高程等高线 + 两侧山脊伏击阵地 + 交叉火力扇区 + 口袋闭合
  buildS03() {
    this.addQinggangpoContours();

    // Flanking ridge crests framing the gourd-shaped valley (NW & SE high ground).
    const nwRidgeGeo = samplePolyline(
      [
        [106.022, 28.274],
        [106.036, 28.278],
        [106.048, 28.283],
        [106.062, 28.288],
      ],
      6,
    );
    const seRidgeGeo = samplePolyline(
      [
        [106.026, 28.255],
        [106.040, 28.257],
        [106.054, 28.262],
        [106.068, 28.269],
      ],
      6,
    );
    const nwRidgeCart = nwRidgeGeo.map(([lon, lat]) => this.pt(lon, lat, 32));
    const seRidgeCart = seRidgeGeo.map(([lon, lat]) => this.pt(lon, lat, 32));

    for (const ridgeCart of [nwRidgeCart, seRidgeCart]) {
      this.source.entities.add({
        polyline: {
          positions: ridgeCart,
          width: 2.5,
          material: new C.PolylineDashMaterialProperty({
            color: css("#f6d482").withAlpha(0.5),
            dashLength: 14,
          }),
        },
      });
    }

    // Red Army ambush positions deploying along both flanking ridges (3.8s -> 7.6s).
    const ambushT = () => smooth((this.elapsed - 3800) / 3600);
    const swBlockGeo = samplePolyline(
      [
        [106.023, 28.272],
        [106.028, 28.264],
        [106.029, 28.256],
      ],
      5,
    );
    const swBlockCart = swBlockGeo.map(([lon, lat]) => this.pt(lon, lat, 40));

    for (const posCart of [nwRidgeCart, seRidgeCart, swBlockCart]) {
      this.source.entities.add({
        polyline: {
          positions: new C.CallbackProperty(
            () => sliceCartesians(posCart, ambushT()),
            false,
          ),
          width: 5.0,
          material: new C.PolylineDashMaterialProperty({
            color: new C.CallbackProperty(
              () => css("#e63b29").withAlpha(0.92 * ambushT()),
              false,
            ),
            gapColor: new C.CallbackProperty(
              () => css("#ffe39e").withAlpha(0.32 * ambushT()),
              false,
            ),
            dashLength: 15,
          }),
        },
      });
    }

    // Crossfire suppression fans converging from NW & SE ridges into the valley floor (7.4s -> 13s).
    const fireT = () => smooth((this.elapsed - 7400) / 1400);
    const nwFan = [
      [106.046, 28.282],
      [106.036, 28.266],
      [106.046, 28.268],
      [106.058, 28.275],
    ].map(([lon, lat]) => this.pt(lon, lat, 26));
    const seFan = [
      [106.052, 28.261],
      [106.036, 28.266],
      [106.046, 28.268],
      [106.058, 28.275],
    ].map(([lon, lat]) => this.pt(lon, lat, 26));

    for (const fanCoords of [nwFan, seFan]) {
      this.source.entities.add({
        polygon: {
          hierarchy: new C.PolygonHierarchy(fanCoords),
          perPositionHeight: true,
          material: new C.ColorMaterialProperty(
            new C.CallbackProperty(() => {
              const pulse = 0.76 + 0.24 * Math.sin(this.elapsed * 0.0075);
              return css("#d93524").withAlpha(0.24 * pulse * fireT());
            }, false),
          ),
          outline: true,
          outlineColor: new C.CallbackProperty(
            () => css("#ff9f72").withAlpha(0.52 * fireT()),
            false,
          ),
        },
      });
    }

    // Two 3D crossfire arcs descending from both ridges into the pocket center.
    const pocketCenter = [106.047, 28.270];
    const crossArcs = [
      { from: [106.046, 28.282], to: pocketCenter, apex: 220, delay: 0 },
      { from: [106.052, 28.261], to: pocketCenter, apex: 220, delay: 240 },
    ];
    for (const arc of crossArcs) {
      const z0 = this.elev(arc.from[0], arc.from[1], 48);
      const z1 = this.elev(arc.to[0], arc.to[1], 28);
      const pts = [];
      for (let i = 0; i <= 20; i += 1) {
        const u = i / 20;
        const lon = arc.from[0] + (arc.to[0] - arc.from[0]) * u;
        const lat = arc.from[1] + (arc.to[1] - arc.from[1]) * u;
        const z = z0 * (1 - u) + z1 * u + Math.sin(u * Math.PI) * arc.apex;
        pts.push(C.Cartesian3.fromDegrees(lon, lat, z));
      }
      const arcProg = () => smooth((this.elapsed - (7800 + arc.delay)) / 1200);
      this.source.entities.add({
        polyline: {
          positions: new C.CallbackProperty(
            () => sliceCartesians(pts, arcProg()),
            false,
          ),
          width: 3.0,
          material: new C.PolylineGlowMaterialProperty({
            glowPower: 0.26,
            color: new C.CallbackProperty(
              () => css("#ff6a3d").withAlpha(0.88 * arcProg()),
              false,
            ),
          }),
        },
      });
    }

    // Floating tactical callout above the ambush pocket (7.8s+).
    this.source.entities.add({
      position: this.pt(106.048, 28.273, 210),
      label: {
        text: "两侧高地设伏 · 交叉火力口袋",
        font: "600 13px 'Noto Sans SC', 'Microsoft YaHei', sans-serif",
        fillColor: new C.CallbackProperty(
          () => css("#fff0c2").withAlpha(fireT()),
          false,
        ),
        outlineColor: new C.CallbackProperty(
          () => css("#22150c").withAlpha(0.9 * fireT()),
          false,
        ),
        outlineWidth: 4,
        style: C.LabelStyle.FILL_AND_OUTLINE,
        showBackground: true,
        backgroundColor: new C.CallbackProperty(
          () => css("#6b1b14").withAlpha(0.75 * fireT()),
          false,
        ),
        backgroundPadding: new C.Cartesian2(8, 4),
        pixelOffset: new C.Cartesian2(0, -10),
        disableDepthTestDistance: Infinity,
      },
    });
  }

  // S04 青杠坡：窄谷展开困难、敌我胶着（9s）— 陡坡约束壁 + 红蓝锯齿交火线 + 纵队挤塞堆叠
  buildS04() {
    this.addQinggangpoContours();

    // 1. 3D translucent steep-slope constraint walls squeezing the narrow valley corridor.
    const nwWallPts = samplePolyline(
      [
        [106.026, 28.272],
        [106.044, 28.279],
        [106.062, 28.286],
        [106.078, 28.296],
      ],
      5,
    );
    const seWallPts = samplePolyline(
      [
        [106.032, 28.258],
        [106.050, 28.264],
        [106.068, 28.273],
        [106.084, 28.284],
      ],
      5,
    );
    const wallBoost = () => 0.52 + 0.48 * smooth((this.elapsed - 4600) / 1400);
    for (const wallGeo of [nwWallPts, seWallPts]) {
      const topPos = wallGeo.map(([lon, lat]) => this.pt(lon, lat, 110));
      const minHeights = wallGeo.map(([lon, lat]) => this.elev(lon, lat, 8));
      this.source.entities.add({
        wall: {
          positions: topPos,
          minimumHeights: minHeights,
          material: new C.ColorMaterialProperty(
            new C.CallbackProperty(
              () => css("#e0a848").withAlpha(0.18 * wallBoost()),
              false,
            ),
          ),
          outline: true,
          outlineColor: new C.CallbackProperty(
            () => css("#f6d482").withAlpha(0.62 * wallBoost()),
            false,
          ),
        },
      });
    }

    // 2. Jagged red-vs-blue deadlock combat contact line oscillating in the narrow throat.
    const contactBase = [
      [106.053, 28.281],
      [106.056, 28.278],
      [106.054, 28.275],
      [106.059, 28.272],
      [106.057, 28.268],
      [106.061, 28.265],
    ];
    this.source.entities.add({
      polyline: {
        positions: new C.CallbackProperty(() => {
          const sway = Math.sin(this.elapsed * 0.007) * 0.0014;
          return contactBase.map(([lon, lat]) =>
            this.pt(lon + sway, lat + sway * 0.6, 52),
          );
        }, false),
        width: 5.5,
        material: new C.PolylineGlowMaterialProperty({
          glowPower: 0.35,
          color: new C.CallbackProperty(() => {
            const pulse = 0.72 + 0.28 * Math.sin(this.elapsed * 0.015);
            return css("#ffaa3b").withAlpha(0.95 * pulse);
          }, false),
        }),
      },
    });

    // 3. Red Army single-file column jammed inside the narrow SW corridor (5 packed unit nodes).
    const redCorridor = samplePolyline(
      [
        [106.020, 28.265],
        [106.036, 28.265],
        [106.052, 28.273],
      ],
      8,
    );
    const redCart = redCorridor.map(([lon, lat]) => this.pt(lon, lat, 46));
    const redSlots = [0.36, 0.50, 0.64, 0.78, 0.92];
    redSlots.forEach((slot, idx) => {
      this.source.entities.add({
        position: new C.CallbackProperty(() => {
          const jitter = Math.sin(this.elapsed * 0.008 + idx) * 0.012;
          return tipCartesian(redCart, clamp01(slot + jitter));
        }, false),
        point: {
          pixelSize: idx === redSlots.length - 1 ? 12 : 9.5,
          color: css("#d93025").withAlpha(0.95),
          outlineColor: css("#ffebb0").withAlpha(0.95),
          outlineWidth: 2.5,
          disableDepthTestDistance: Infinity,
        },
      });
    });

    // 4. Sichuan Army column piling up from NE: 4 regiments initially -> 8+ regiments jammed at throat.
    const blueCorridor = samplePolyline(
      [
        [106.118, 28.320],
        [106.086, 28.295],
        [106.061, 28.278],
      ],
      10,
    );
    const blueCart = blueCorridor.map(([lon, lat]) => this.pt(lon, lat, 46));
    const blueRegiments = [
      { start: 0.64, end: 0.94, delay: 0 },
      { start: 0.52, end: 0.84, delay: 0 },
      { start: 0.40, end: 0.74, delay: 0 },
      { start: 0.28, end: 0.64, delay: 0 },
      // Reinforcements arriving after 2.2s and stacking bumper-to-bumper behind the vanguard.
      { start: 0.04, end: 0.54, delay: 2200 },
      { start: 0.02, end: 0.44, delay: 2700 },
      { start: 0.00, end: 0.34, delay: 3300 },
      { start: 0.00, end: 0.24, delay: 3900 },
    ];
    blueRegiments.forEach((reg, idx) => {
      this.source.entities.add({
        position: new C.CallbackProperty(() => {
          const t = smooth((this.elapsed - reg.delay) / 2600);
          const pos = reg.start + (reg.end - reg.start) * t;
          const jitter = Math.sin(this.elapsed * 0.007 + idx * 1.1) * 0.008;
          return tipCartesian(blueCart, clamp01(pos + jitter));
        }, false),
        point: {
          pixelSize: new C.CallbackProperty(() => {
            if (this.elapsed < reg.delay) return 0.1;
            return idx === 0 ? 12 : 9.5;
          }, false),
          color: new C.CallbackProperty(() => {
            const vis = smooth((this.elapsed - reg.delay) / 350);
            return css("#2e6da4").withAlpha(0.95 * vis);
          }, false),
          outlineColor: new C.CallbackProperty(() => {
            const vis = smooth((this.elapsed - reg.delay) / 350);
            return css("#dceeff").withAlpha(0.92 * vis);
          }, false),
          outlineWidth: 2.5,
          disableDepthTestDistance: Infinity,
        },
      });
    });

    // 5. Tactical callout highlighting the narrow-valley deployment deadlock (4.8s+).
    const jamT = () => smooth((this.elapsed - 4800) / 900);
    this.source.entities.add({
      position: this.pt(106.058, 28.275, 310),
      label: {
        text: "狭谷受限 · 纵队拥堵难展开",
        font: "600 13px 'Noto Sans SC', 'Microsoft YaHei', sans-serif",
        fillColor: new C.CallbackProperty(
          () => css("#fff0c2").withAlpha(jamT()),
          false,
        ),
        outlineColor: new C.CallbackProperty(
          () => css("#22150c").withAlpha(0.92 * jamT()),
          false,
        ),
        outlineWidth: 4,
        style: C.LabelStyle.FILL_AND_OUTLINE,
        showBackground: true,
        backgroundColor: new C.CallbackProperty(
          () => css("#4a3210").withAlpha(0.8 * jamT()),
          false,
        ),
        backgroundPadding: new C.Cartesian2(8, 4),
        pixelOffset: new C.Cartesian2(0, -14),
        disableDepthTestDistance: Infinity,
      },
    });
  }

  // Global fade-out after 14.1s when S09 zooms out to 57km for the Zunyi advance.
  s09Fade() {
    if (this.elapsed <= 13900) return 1;
    return 1 - smooth((this.elapsed - 13900) / 1400);
  }

  buildS09() {
    const pass = [106.854, 28.026];
    const peak = [106.871, 28.012];
    const passElev = Math.round(this.battle.elevation(pass[0], pass[1]));
    const peakElev = Math.round(this.battle.elevation(peak[0], peak[1]));
    const elevDiff = Math.max(1, peakElev - passElev);

    // 1. Local DEM contour lines around Loushanguan & Xiaojian Mountain.
    const contourLevels = [
      { level: 1250, color: "#d8b46a", alpha: 0.24, width: 1.2 },
      { level: 1380, color: "#e8c474", alpha: 0.34, width: 1.5 },
      { level: 1470, color: "#f6d27a", alpha: 0.48, width: 1.9 },
    ];
    const contours = extractContours(
      (lon, lat) => this.battle.elevation(lon, lat),
      [106.842, 27.998, 106.883, 28.037],
      contourLevels.map((c) => c.level),
      44,
      40,
    );
    contours.forEach(({ lines }, idx) => {
      const style = contourLevels[idx];
      const baseColor = css(style.color);
      for (const line of lines) {
        const positions = line.map(([lon, lat]) => this.pt(lon, lat, 18));
        this.source.entities.add({
          polyline: {
            positions,
            width: style.width,
            material: new C.ColorMaterialProperty(
              new C.CallbackProperty(
                () => baseColor.withAlpha(style.alpha * this.s09Fade()),
                false,
              ),
            ),
          },
        });
      }
    });

    // 2. Main Dalou Mountain ridge spine crossing the pass up to Xiaojian peak.
    const ridgePts = samplePolyline(
      [
        [106.840, 28.031],
        [106.847, 28.028],
        pass,
        [106.863, 28.020],
        peak,
        [106.878, 28.006],
      ],
      6,
    ).map(([lon, lat]) => this.pt(lon, lat, 32));
    this.source.entities.add({
      polyline: {
        positions: ridgePts,
        width: 2.8,
        material: new C.PolylineDashMaterialProperty({
          color: new C.CallbackProperty(
            () => css("#f6d482").withAlpha(0.55 * this.s09Fade()),
            false,
          ),
          dashLength: 14,
        }),
      },
    });

    // 3. Guizhou army pass defense arc (active 0-11.5s, fades as high-ground fire breaks it).
    const defensePts = samplePolyline(
      [
        [106.847, 28.024],
        [106.851, 28.0225],
        [106.855, 28.022],
        [106.8595, 28.0228],
        [106.863, 28.0245],
      ],
      5,
    ).map(([lon, lat]) => this.pt(lon, lat, 36));
    this.source.entities.add({
      polyline: {
        positions: defensePts,
        width: 4.5,
        material: new C.PolylineDashMaterialProperty({
          color: new C.CallbackProperty(() => {
            const breakFade = 1 - smooth((this.elapsed - 10400) / 2200);
            return css("#4e88b8").withAlpha(0.85 * breakFade * this.s09Fade());
          }, false),
          dashLength: 12,
        }),
      },
    });

    // 4. Night climb path up Xiaojian Mountain (grows 4.8s -> 8.8s along real DEM slope).
    const climbGeo = samplePolyline(
      [
        [106.877, 28.034], // NE foot (~1080m)
        [106.879, 28.027], // flank ravine
        [106.875, 28.021], // steep switchback
        [106.876, 28.016], // upper ridge
        peak,              // Xiaojian summit (1516m)
      ],
      8,
    );
    const climbCart = climbGeo.map(([lon, lat]) => this.pt(lon, lat, 40));
    const climbProgress = () => smooth((this.elapsed - 4800) / 3800);

    this.source.entities.add({
      polyline: {
        positions: new C.CallbackProperty(
          () => sliceCartesians(climbCart, climbProgress()),
          false,
        ),
        width: 4.2,
        material: new C.PolylineDashMaterialProperty({
          color: new C.CallbackProperty(() => {
            const vis = smooth((this.elapsed - 4600) / 400);
            return css("#ff5d47").withAlpha(0.95 * vis * this.s09Fade());
          }, false),
          gapColor: new C.CallbackProperty(() => {
            const vis = smooth((this.elapsed - 4600) / 400);
            return css("#ffe39e").withAlpha(0.35 * vis * this.s09Fade());
          }, false),
          dashLength: 16,
        }),
      },
    });

    // Terrain-climbing 3D Red assault vanguard piece ascending Xiaojian Mountain (4.8s -> 8.8s) and holding the summit.
    const summitHeading = geoHeading(peak, pass);
    this.addSoldierPiece({
      positionFn: () => tipCartesian(climbCart, climbProgress()),
      headingFn: () => {
        const p = climbProgress();
        if (p >= 0.96) return summitHeading;
        const idx = Math.min(climbGeo.length - 2, Math.floor(p * (climbGeo.length - 1)));
        return geoHeading(climbGeo[idx], climbGeo[idx + 1]);
      },
      visibleFn: () => climbProgress() > 0.01 && this.s09Fade() > 0.08,
      marchingFn: () => {
        const p = climbProgress();
        return p > 0.01 && p < 0.98;
      },
      scale: 68,
      minimumPixelSize: 42,
      maximumScale: 160,
      pedestalColor: "#ff4933",
      pedestalRadius: 95,
    });

    // Leading assault vanguard beacon climbing the slope.
    this.source.entities.add({
      position: new C.CallbackProperty(
        () => tipCartesian(climbCart, climbProgress()),
        false,
      ),
      point: {
        pixelSize: new C.CallbackProperty(() => {
          const p = climbProgress();
          const pulse = 1 + 0.25 * Math.sin(this.elapsed * 0.012);
          return p > 0.01 && p < 0.99 ? 11 * pulse : 0.1;
        }, false),
        color: new C.CallbackProperty(() => {
          const p = climbProgress();
          return css("#ff4933").withAlpha(
            (p > 0.01 && p < 0.99 ? 0.95 : 0) * this.s09Fade(),
          );
        }, false),
        outlineColor: new C.CallbackProperty(() => {
          const p = climbProgress();
          return css("#ffebb0").withAlpha(
            (p > 0.01 && p < 0.99 ? 0.95 : 0) * this.s09Fade(),
          );
        }, false),
        outlineWidth: 3,
        disableDepthTestDistance: Infinity,
      },
    });

    // 5. Summit capture beacon + 3D elevation difference mast (rises 8.1s -> 9.2s).
    const peakBase = this.pt(peak[0], peak[1], 18);
    const mastTop = (frac) =>
      C.Cartesian3.fromDegrees(
        peak[0],
        peak[1],
        this.elev(peak[0], peak[1], 18) + 460 * frac,
      );
    const captureT = () => smooth((this.elapsed - 8100) / 900);

    this.source.entities.add({
      polyline: {
        positions: new C.CallbackProperty(
          () => [peakBase, mastTop(captureT())],
          false,
        ),
        width: 2.6,
        material: new C.ColorMaterialProperty(
          new C.CallbackProperty(
            () => css("#ffda7a").withAlpha(0.92 * captureT() * this.s09Fade()),
            false,
          ),
        ),
      },
    });

    // Summit high-ground elevation callout perched atop the mast.
    this.source.entities.add({
      position: new C.CallbackProperty(() => mastTop(captureT()), false),
      label: {
        text: `制高点 ${peakElev}m（高出关口 +${elevDiff}m）`,
        font: "600 13px 'Noto Sans SC', 'Microsoft YaHei', sans-serif",
        fillColor: new C.CallbackProperty(
          () => css("#fff0c2").withAlpha(captureT() * this.s09Fade()),
          false,
        ),
        outlineColor: new C.CallbackProperty(
          () => css("#22150c").withAlpha(0.92 * captureT() * this.s09Fade()),
          false,
        ),
        outlineWidth: 4,
        style: C.LabelStyle.FILL_AND_OUTLINE,
        showBackground: true,
        backgroundColor: new C.CallbackProperty(
          () => css("#6b1b14").withAlpha(0.76 * captureT() * this.s09Fade()),
          false,
        ),
        backgroundPadding: new C.Cartesian2(8, 4),
        pixelOffset: new C.Cartesian2(0, -14),
        disableDepthTestDistance: Infinity,
      },
    });

    // Pulsing capture ring on Xiaojian summit.
    const peakGround = this.elev(peak[0], peak[1], 10);
    this.source.entities.add({
      position: C.Cartesian3.fromDegrees(peak[0], peak[1], peakGround),
      ellipse: {
        semiMajorAxis: new C.CallbackProperty(() => {
          const t = captureT();
          if (t <= 0.01) return 10;
          const wave = ((this.elapsed - 8100) % 1600) / 1600;
          return 180 + 520 * wave;
        }, false),
        semiMinorAxis: new C.CallbackProperty(() => {
          const t = captureT();
          if (t <= 0.01) return 10;
          const wave = ((this.elapsed - 8100) % 1600) / 1600;
          return 180 + 520 * wave;
        }, false),
        height: peakGround,
        material: new C.ColorMaterialProperty(
          new C.CallbackProperty(() => {
            const t = captureT();
            const wave = ((this.elapsed - 8100) % 1600) / 1600;
            return css("#e03c2a").withAlpha(0.28 * (1 - wave) * t * this.s09Fade());
          }, false),
        ),
        outline: true,
        outlineColor: new C.CallbackProperty(() => {
          const t = captureT();
          const wave = ((this.elapsed - 8100) % 1600) / 1600;
          return css("#ff9f78").withAlpha(0.85 * (1 - wave) * t * this.s09Fade());
        }, false),
        outlineWidth: 2,
      },
    });

    // 6. High-ground plunging fire sector + 3D parabolic fire arcs (9.2s -> 14.1s).
    const fireT = () => smooth((this.elapsed - 9200) / 1100);

    // Ground-hugging suppression fan from Xiaojian peak covering Loushanguan pass and south valley.
    const fanTargets = [
      [106.850, 28.028],
      [106.854, 28.020],
      [106.857, 28.010],
      [106.858, 28.000],
      [106.865, 27.997],
    ];
    const fanCoords = [peak, ...fanTargets].map(([lon, lat]) =>
      this.pt(lon, lat, 26),
    );
    this.source.entities.add({
      polygon: {
        hierarchy: new C.PolygonHierarchy(fanCoords),
        perPositionHeight: true,
        material: new C.ColorMaterialProperty(
          new C.CallbackProperty(() => {
            const pulse = 0.78 + 0.22 * Math.sin(this.elapsed * 0.008);
            return css("#d93524").withAlpha(0.24 * pulse * fireT() * this.s09Fade());
          }, false),
        ),
        outline: true,
        outlineColor: new C.CallbackProperty(
          () => css("#ff9b6b").withAlpha(0.55 * fireT() * this.s09Fade()),
          false,
        ),
      },
    });

    // Three 3D parabolic plunging-fire arcs descending from Xiaojian peak into pass & south gorge.
    const fireArcs = [
      { to: pass, apex: 340, delay: 0 },
      { to: [106.862, 28.010], apex: 290, delay: 220 },
      { to: [106.860, 28.000], apex: 380, delay: 440 },
    ];
    for (const arc of fireArcs) {
      const z0 = this.elev(peak[0], peak[1], 55);
      const z1 = this.elev(arc.to[0], arc.to[1], 32);
      const pts = [];
      const steps = 24;
      for (let i = 0; i <= steps; i += 1) {
        const u = i / steps;
        const lon = peak[0] + (arc.to[0] - peak[0]) * u;
        const lat = peak[1] + (arc.to[1] - peak[1]) * u;
        const z = z0 * (1 - u) + z1 * u + Math.sin(u * Math.PI) * arc.apex;
        pts.push(C.Cartesian3.fromDegrees(lon, lat, z));
      }
      const arcProg = () => smooth((this.elapsed - (9300 + arc.delay)) / 1200);
      this.source.entities.add({
        polyline: {
          positions: new C.CallbackProperty(
            () => sliceCartesians(pts, arcProg()),
            false,
          ),
          width: 3.4,
          material: new C.PolylineGlowMaterialProperty({
            glowPower: 0.28,
            color: new C.CallbackProperty(
              () => css("#ff6a3d").withAlpha(0.92 * arcProg() * this.s09Fade()),
              false,
            ),
          }),
        },
      });
      // Repeating plunging tracer shell sliding down each arc from summit to valley.
      this.source.entities.add({
        position: new C.CallbackProperty(() => {
          const active = this.elapsed > 9600 + arc.delay;
          if (!active) return pts[0];
          const cycle = ((this.elapsed - (9600 + arc.delay)) % 1100) / 1100;
          return tipCartesian(pts, cycle);
        }, false),
        point: {
          pixelSize: new C.CallbackProperty(
            () => (this.elapsed > 9600 + arc.delay && this.s09Fade() > 0.05 ? 7 : 0.1),
            false,
          ),
          color: new C.CallbackProperty(
            () => css("#ffe49e").withAlpha(0.95 * fireT() * this.s09Fade()),
            false,
          ),
          outlineColor: new C.CallbackProperty(
            () => css("#e63926").withAlpha(0.9 * fireT() * this.s09Fade()),
            false,
          ),
          outlineWidth: 2,
          disableDepthTestDistance: Infinity,
        },
      });
    }

    // 7. Guizhou army retreat trail down the south gorge (10.2s -> 13.8s).
    const retreatGeo = samplePolyline(
      [
        [106.855, 28.021],
        [106.859, 28.012],
        [106.861, 28.002],
        [106.863, 27.991],
      ],
      6,
    );
    const retreatCart = retreatGeo.map(([lon, lat]) => this.pt(lon, lat, 32));
    const retreatProg = () => smooth((this.elapsed - 10200) / 2600);
    this.source.entities.add({
      polyline: {
        positions: new C.CallbackProperty(
          () => sliceCartesians(retreatCart, retreatProg()),
          false,
        ),
        width: 3.5,
        material: new C.PolylineDashMaterialProperty({
          color: new C.CallbackProperty(
            () => css("#5896c7").withAlpha(0.82 * retreatProg() * this.s09Fade()),
            false,
          ),
          dashLength: 14,
        }),
      },
    });
  }

  // S13 鸭溪—白腊坎：立体封锁线 + 碉堡群 + 突破缺口（先于红军行动在 0–1.5s 内成形）
  buildS13() {
    const buildT = () => smooth(this.elapsed / 1200);
    // Red Army pierces the center gap between Yaxi and Bailakan around 6.4s -> 8.2s.
    const breachT = () => smooth((this.elapsed - 6400) / 1600);

    // Three segments of the fortified blockade belt: NE wing, central valley gate (breached), SW wing.
    const neWingGeo = samplePolyline(
      [
        [106.72, 27.62],
        [106.682, 27.597],
        [106.644, 27.574],
      ],
      6,
    );
    const gateGeo = samplePolyline(
      [
        [106.644, 27.574],
        [106.62, 27.56],
        [106.596, 27.546],
      ],
      6,
    );
    const swWingGeo = samplePolyline(
      [
        [106.596, 27.546],
        [106.558, 27.523],
        [106.52, 27.5],
      ],
      6,
    );

    const addBarrierWall = (geo, isGate) => {
      const topPos = geo.map(([lon, lat]) => this.pt(lon, lat, isGate ? 120 : 108));
      const minHeights = geo.map(([lon, lat]) => this.elev(lon, lat, 6));
      this.source.entities.add({
        wall: {
          positions: topPos,
          minimumHeights: minHeights,
          material: new C.ColorMaterialProperty(
            new C.CallbackProperty(() => {
              const base = buildT() * (isGate ? 1 - breachT() : 1 - 0.25 * breachT());
              return css(isGate ? "#3973a8" : "#2f5f8f").withAlpha(0.42 * base);
            }, false),
          ),
          outline: true,
          outlineColor: new C.CallbackProperty(() => {
            const base = buildT() * (isGate ? 1 - breachT() : 1 - 0.2 * breachT());
            return css("#a6d4ff").withAlpha(0.92 * base);
          }, false),
        },
      });
    };

    addBarrierWall(neWingGeo, false);
    addBarrierWall(gateGeo, true);
    addBarrierWall(swWingGeo, false);

    // Parallel forward & rear barbed-wire / trench defense lines flanking the blockade wall.
    const fullGeo = [...neWingGeo, ...gateGeo.slice(1), ...swWingGeo.slice(1)];
    for (const [dLon, dLat, color] of [
      [-0.0045, 0.0072, "#8ec0eb"],
      [0.0045, -0.0072, "#e2b25c"],
    ]) {
      const trenchCart = fullGeo.map(([lon, lat]) => this.pt(lon + dLon, lat + dLat, 24));
      this.source.entities.add({
        polyline: {
          positions: new C.CallbackProperty(() => sliceCartesians(trenchCart, buildT()), false),
          width: 2.6,
          material: new C.PolylineDashMaterialProperty({
            color: new C.CallbackProperty(
              () => css(color).withAlpha(0.75 * buildT()),
              false,
            ),
            dashLength: 12,
          }),
        },
      });
    }

    // 7 concrete 3D pillbox / blockhouse towers anchored along the blockade line.
    const pillboxes = [
      { lon: 106.712, lat: 27.615, center: false },
      { lon: 106.682, lat: 27.597, center: false },
      { lon: 106.652, lat: 27.579, center: false },
      { lon: 106.628, lat: 27.565, center: true },
      { lon: 106.612, lat: 27.555, center: true },
      { lon: 106.584, lat: 27.539, center: false },
      { lon: 106.544, lat: 27.515, center: false },
    ];
    for (const pb of pillboxes) {
      const ground = this.elev(pb.lon, pb.lat, 0);
      const towerHeight = pb.center ? 165 : 145;
      this.source.entities.add({
        position: C.Cartesian3.fromDegrees(pb.lon, pb.lat, ground + towerHeight * 0.5),
        cylinder: {
          length: towerHeight,
          topRadius: 145,
          bottomRadius: 195,
          slices: 8,
          material: new C.ColorMaterialProperty(
            new C.CallbackProperty(() => {
              const vis = buildT() * (pb.center ? 1 - 0.72 * breachT() : 1);
              return css(pb.center ? "#4e89bd" : "#3c6f9c").withAlpha(0.92 * vis);
            }, false),
          ),
          outline: true,
          outlineColor: new C.CallbackProperty(() => {
            const vis = buildT() * (pb.center ? 1 - 0.65 * breachT() : 1);
            return css("#d6ecff").withAlpha(0.92 * vis);
          }, false),
        },
      });

      // Forward NNW fire-sector cone showing how each strongpoint seals the valley approach.
      const sector = [
        [pb.lon, pb.lat],
        [pb.lon - 0.017, pb.lat + 0.013],
        [pb.lon - 0.006, pb.lat + 0.02],
      ].map(([lon, lat]) => this.pt(lon, lat, 20));
      this.source.entities.add({
        polygon: {
          hierarchy: new C.PolygonHierarchy(sector),
          perPositionHeight: true,
          material: new C.ColorMaterialProperty(
            new C.CallbackProperty(() => {
              const vis = buildT() * (pb.center ? 1 - breachT() : 1 - 0.35 * breachT());
              return css("#4a88bd").withAlpha(0.22 * vis);
            }, false),
          ),
          outline: true,
          outlineColor: new C.CallbackProperty(() => {
            const vis = buildT() * (pb.center ? 1 - breachT() : 1 - 0.35 * breachT());
            return css("#9ccbf2").withAlpha(0.45 * vis);
          }, false),
        },
      });
    }

    // Crimson-gold breach ring pulsing at the center gap as Red Army pierces through (6.4s+).
    const gapGround = this.elev(106.62, 27.56, 18);
    this.source.entities.add({
      position: C.Cartesian3.fromDegrees(106.62, 27.56, gapGround),
      ellipse: {
        semiMajorAxis: new C.CallbackProperty(() => {
          const b = breachT();
          if (b <= 0.01) return 10;
          const wave = ((this.elapsed - 6400) % 1500) / 1500;
          return 380 + 980 * wave;
        }, false),
        semiMinorAxis: new C.CallbackProperty(() => {
          const b = breachT();
          if (b <= 0.01) return 10;
          const wave = ((this.elapsed - 6400) % 1500) / 1500;
          return 380 + 980 * wave;
        }, false),
        height: gapGround,
        material: new C.ColorMaterialProperty(
          new C.CallbackProperty(() => {
            const b = breachT();
            const wave = ((this.elapsed - 6400) % 1500) / 1500;
            return css("#e03c2a").withAlpha(0.26 * (1 - wave) * b);
          }, false),
        ),
        outline: true,
        outlineColor: new C.CallbackProperty(() => {
          const b = breachT();
          const wave = ((this.elapsed - 6400) % 1500) / 1500;
          return css("#ffcf75").withAlpha(0.92 * (1 - wave) * b);
        }, false),
        outlineWidth: 2.5,
      },
    });

    // Tactical callout: first shows the fortified blockade line (0.4s -> 6.4s), then flips to breach callout.
    this.source.entities.add({
      position: this.pt(106.62, 27.56, 360),
      label: {
        text: new C.CallbackProperty(
          () => (this.elapsed < 6600 ? "鸭溪—白腊坎重兵封锁线（碉堡群）" : "突破封锁缺口 · 直扑乌江"),
          false,
        ),
        font: "600 13px 'Noto Sans SC', 'Microsoft YaHei', sans-serif",
        fillColor: new C.CallbackProperty(
          () => css(this.elapsed < 6600 ? "#dff0ff" : "#fff0c2").withAlpha(buildT()),
          false,
        ),
        outlineColor: new C.CallbackProperty(
          () => css("#17222e").withAlpha(0.92 * buildT()),
          false,
        ),
        outlineWidth: 4,
        style: C.LabelStyle.FILL_AND_OUTLINE,
        showBackground: true,
        backgroundColor: new C.CallbackProperty(
          () => css(this.elapsed < 6600 ? "#1d3d5c" : "#6b1b14").withAlpha(0.8 * buildT()),
          false,
        ),
        backgroundPadding: new C.Cartesian2(9, 4),
        pixelOffset: new C.Cartesian2(0, -14),
        disableDepthTestDistance: Infinity,
      },
    });
  }
}
