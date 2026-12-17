/**
 * S07 二郎滩 POC：微缩实景沙盘舞台。
 *
 * 思路：不直接依赖近距离卫星/地形（二郎滩处高程起伏大、影像放大后发虚），
 * 而是在二郎滩上空搭一块“作战沙盘”：木质台面 + 微缩地形 + 河面 + 浮桥 +
 * 木船 + 岩石码头 + 村落/松林 + 行军队伍。镜头、道具与动作全部由本模块
 * 配合 scenes.json 的 camera 效果和 sceneElapsed 控制，便于继续扩展。
 *
 * 所有模型都是 Cesium 原生几何体（box/cylinder/ellipsoid/polygon/polyline），
 * 不依赖外部 GLB，保证离线与当前渲染环境稳定。
 */
const C = window.Cesium;
const css = C.Color.fromCssColorString;
const toRad = C.Math.toRadians;

const ANCHOR = { lon: 106.18, lat: 28.15, height: 1000 };
const M_PER_LAT = 110540;
const M_PER_LON = 111320 * Math.cos(toRad(ANCHOR.lat));
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (t) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

function local(x, z, y = 0, height = ANCHOR.height) {
  return C.Cartesian3.fromDegrees(
    ANCHOR.lon + x / M_PER_LON,
    ANCHOR.lat + z / M_PER_LAT,
    height + y,
  );
}

function orient(heading = 0, pitch = 0, roll = 0, position = null) {
  const hpr = new C.HeadingPitchRoll(toRad(heading), toRad(pitch), toRad(roll));
  return position
    ? C.Transforms.headingPitchRollQuaternion(position, hpr)
    : undefined;
}

/* ---------------- 程序化贴图 ---------------- */

function texture(width, height, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  draw(ctx, width, height);
  return canvas.toDataURL("image/png");
}

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function groundTexture() {
  return texture(256, 256, (ctx, w, h) => {
    const rand = rng(7);
    ctx.fillStyle = "#6f6a4d";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 900; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 2 + rand() * 12;
      const green = rand() > 0.42;
      ctx.fillStyle = green
        ? `rgba(${54 + rand() * 30}, ${72 + rand() * 30}, ${42 + rand() * 20}, ${0.12 + rand() * 0.18})`
        : `rgba(${120 + rand() * 36}, ${104 + rand() * 28}, ${72 + rand() * 22}, ${0.08 + rand() * 0.12})`;
      ctx.beginPath();
      ctx.ellipse(x, y, r, r * (0.4 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function waterTexture() {
  return texture(256, 256, (ctx, w, h) => {
    const rand = rng(19);
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#2d6a72");
    grad.addColorStop(0.5, "#397f85");
    grad.addColorStop(1, "#2b6068");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i += 1) {
      const y = rand() * h;
      const alpha = 0.08 + rand() * 0.2;
      ctx.strokeStyle = `rgba(210, 238, 232, ${alpha})`;
      ctx.lineWidth = 0.8 + rand() * 2;
      ctx.beginPath();
      const x = rand() * w;
      const len = 14 + rand() * 60;
      ctx.moveTo(x, y);
      ctx.bezierCurveTo(x + len * 0.35, y - 4, x + len * 0.7, y + 4, x + len, y);
      ctx.stroke();
    }
    for (let i = 0; i < 26; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      ctx.strokeStyle = `rgba(238, 248, 240, ${0.18 + rand() * 0.28})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(x, y, 4 + rand() * 14, 1 + rand() * 2.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

function woodTexture() {
  return texture(256, 128, (ctx, w, h) => {
    const rand = rng(41);
    ctx.fillStyle = "#7a5738";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i += 1) {
      const y = (i / 26) * h;
      ctx.fillStyle = i % 2 ? "rgba(255, 215, 160, 0.06)" : "rgba(35, 22, 12, 0.12)";
      ctx.fillRect(0, y, w, h / 26);
      ctx.strokeStyle = "rgba(34, 22, 13, 0.35)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let i = 0; i < 120; i += 1) {
      ctx.strokeStyle = `rgba(40, 26, 15, ${0.06 + rand() * 0.12})`;
      ctx.lineWidth = 1;
      const y = rand() * h;
      const x = rand() * w;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 10 + rand() * 40, y + (rand() - 0.5) * 2);
      ctx.stroke();
    }
  });
}

function plasterTexture() {
  return texture(128, 128, (ctx, w, h) => {
    const rand = rng(61);
    ctx.fillStyle = "#b8a47d";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 260; i += 1) {
      ctx.fillStyle = `rgba(${100 + rand() * 50}, ${84 + rand() * 40}, ${55 + rand() * 30}, ${0.06 + rand() * 0.1})`;
      ctx.fillRect(rand() * w, rand() * h, 4 + rand() * 14, 2 + rand() * 8);
    }
  });
}

function roofTexture() {
  return texture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#4b433b";
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) {
      ctx.strokeStyle = "rgba(15, 13, 11, 0.45)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      for (let x = (y / 12) % 2 ? 0 : 8; x < w; x += 16) {
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x, y + 12);
        ctx.stroke();
      }
    }
  });
}

/* ---------------- 舞台 ---------------- */

export class S07Stage {
  constructor(viewer, battle = null) {
    this.viewer = viewer;
    this.battle = battle;
    this.source = new C.CustomDataSource("S07 沙盘");
    this.ready = false;
    this.active = false;
    this.pieces = [];
    this.soldiers = [];
    this.labels = {};
    this.post = null;
    this.dynamic = [];
    this.viewer.dataSources.add(this.source);
    this.source.show = false;
  }

  show(scene) {
    if (!scene || scene.id !== "S07") {
      this.hide();
      return;
    }
    if (!this.ready) this.build();
    this.active = true;
    // 沙盘阶段隐藏普通图层、步骤节点与路线标注，避免透过沙盘或与舞台标签重影。
    if (this.battle) {
      this.battle.setStep(new Set(), new Set());
      this.battle.setStepMarkers([]);
      this.battle.setSceneOverlays(null);
      this.battle.setOverview(null);
      this.battle.setSceneLayerMask([...this.battle.layers.keys()]);
    }
    this.source.show = true;
    if (this.post) this.post.enabled = true;
    this.update(0, scene);
    this.viewer.scene.requestRender();
  }

  hide() {
    this.active = false;
    this.source.show = false;
    if (this.post) this.post.enabled = false;
  }

  dispose() {
    this.hide();
    if (this.post) {
      this.viewer.scene.postProcessStages.remove(this.post);
      this.post = null;
    }
    try {
      this.viewer.dataSources.remove(this.source, true);
    } catch {
      // 视图销毁阶段忽略。
    }
    this.pieces = [];
    this.soldiers = [];
    this.labels = {};
  }

  /* ---------- 场景搭建 ---------- */

  build() {
    this.ready = true;
    const { entities } = this.source;
    const add = (options) => {
      const entity = entities.add(options);
      return entity;
    };

    // 1. 木台与地形底板（遮住现代卫星与真实地形，形成沙盘台面）
    add({
      position: local(0, 0, -34),
      box: {
        dimensions: new C.Cartesian3(6400, 5600, 36),
        material: new C.ImageMaterialProperty({
          image: woodTexture(),
          repeat: new C.Cartesian2(3, 3),
        }),
      },
    });
    add({
      position: local(0, 0, -8),
      box: {
        dimensions: new C.Cartesian3(2400, 1800, 16),
        material: new C.ImageMaterialProperty({
          image: groundTexture(),
          repeat: new C.Cartesian2(4, 3),
        }),
      },
    });
    // 台面边缘木框
    for (const [x, z, w, d] of [
      [0, -930, 2460, 28],
      [0, 930, 2460, 28],
      [-1215, 0, 28, 1840],
      [1215, 0, 28, 1840],
    ]) {
      add({
        position: local(x, z, -20),
        box: {
          dimensions: new C.Cartesian3(w, d, 28),
          material: css("#3f3024"),
        },
      });
    }

    // 2. 河道：先铺河滩，再铺水面；河自西向东，桥在正中
    const riverZ = (x) => 26 * Math.sin(x / 260) + 8 * Math.sin(x / 85 + 0.8);
    const buildRibbon = (halfWidth) => {
      const north = [];
      const south = [];
      for (let x = -1180; x <= 1180; x += 40) {
        const z = riverZ(x);
        north.push(local(x, z + halfWidth, 1.2));
        south.push(local(x, z - halfWidth, 1.2));
      }
      return new C.PolygonHierarchy([...north, ...south.reverse()]);
    };
    add({
      position: local(0, 0, 0),
      polygon: {
        hierarchy: buildRibbon(62),
        perPositionHeight: true,
        material: css("#8b7c5d"),
      },
    });
    add({
      position: local(0, 0, 0),
      polygon: {
        hierarchy: buildRibbon(46),
        perPositionHeight: true,
        material: new C.ImageMaterialProperty({
          image: waterTexture(),
          repeat: new C.Cartesian2(5, 1.2),
        }),
      },
    });
    // 河岸泡沫线
    const foam = [];
    const rand = rng(101);
    for (let i = 0; i < 18; i += 1) {
      const x = -1000 + i * 118 + rand() * 50;
      const z = riverZ(x) + (rand() > 0.5 ? 1 : -1) * (30 + rand() * 14);
      foam.push(local(x, z, 2));
      foam.push(local(x + 22 + rand() * 28, z + (rand() - 0.5) * 8, 2));
    }
    add({
      position: foam[0],
      polyline: {
        positions: foam,
        width: 2,
        material: css("#e8f4ec").withAlpha(0.28),
      },
    });

    // 3. 两岸微缩山体与岩壁
    const hills = [
      [-820, 520, 40, 430, 125, 185, "#3b4c35"],
      [-390, 470, 35, 370, 115, 165, "#44543a"],
      [20, 530, 45, 460, 150, 205, "#3a4a34"],
      [430, 480, 38, 390, 120, 175, "#47573c"],
      [830, 530, 42, 410, 130, 185, "#3b4c35"],
      [-1040, 210, 26, 250, 70, 150, "#4a5540"],
      [1040, 210, 26, 250, 70, 150, "#4a5540"],
      [-760, -430, 18, 330, 62, 165, "#46523a"],
      [760, -430, 18, 330, 62, 165, "#46523a"],
    ];
    for (const [x, z, y, rx, ry, rz, color] of hills) {
      add({
        position: local(x, z, y + ry * 0.4),
        ellipsoid: {
          radii: new C.Cartesian3(rx, rz, ry),
          material: css(color),
          outline: false,
        },
      });
    }
    // 近岸只放小型礁石与坡地，避免遮挡浮桥与队伍（大块岩石会挡住舞台中心）。
    for (const [x, z, y, rx, ry, rz, color] of [
      [-310, 118, 4, 34, 15, 26, "#5e5a4c"],
      [300, 126, 5, 38, 17, 28, "#666050"],
      [-520, 112, 3, 26, 11, 20, "#655f50"],
      [560, 112, 3, 30, 12, 22, "#5d584a"],
      [190, -98, 2, 22, 9, 16, "#615b4c"],
    ]) {
      add({
        position: local(x, z, y + ry * 0.4),
        ellipsoid: {
          radii: new C.Cartesian3(rx, rz, ry),
          material: css(color),
        },
      });
    }
    // 远处山脊剪影
    for (const [x, z, y, rx, ry, rz] of [
      [-620, 760, 70, 380, 90, 170],
      [600, 780, 80, 440, 105, 190],
    ]) {
      add({
        position: local(x, z, y + ry * 0.4),
        ellipsoid: {
          radii: new C.Cartesian3(rx, rz, ry),
          material: css("#35452f"),
        },
      });
    }

    // 4. 岩石、松林与村落
    this.buildTrees(add);
    this.buildRocks(add);
    this.buildHouses(add);

    // 5. 岩石码头（北岸）
    this.pier = add({
      position: local(22, 94, 4.2),
      box: {
        dimensions: new C.Cartesian3(26, 18, 5),
        material: new C.ImageMaterialProperty({
          image: woodTexture(),
          repeat: new C.Cartesian2(1.6, 1.2),
        }),
      },
    });
    for (const [x, z, h, r] of [
      [11, 86, 7, 0.6],
      [33, 86, 7, 0.6],
      [11, 102, 8, 0.6],
      [33, 102, 8, 0.6],
    ]) {
      add({
        position: local(x, z, 4 + h / 2),
        cylinder: {
          length: h,
          topRadius: r,
          bottomRadius: r * 1.15,
          material: css("#4e3a29"),
          slices: 8,
        },
      });
    }
    for (let i = 0; i < 3; i += 1) {
      add({
        position: local(22, 83 - i * 3.4, 3 - i * 1.0),
        box: {
          dimensions: new C.Cartesian3(12, 3.0, 0.7),
          material: css(i % 2 ? "#7c5b3c" : "#6b4c32"),
        },
      });
    }

    // 6. 浮桥：四只木船 + 四段桥板 + 木桩与绳索，按时间出现
    this.buildBridge(add);

    // 7. 旗帜与行军队伍
    this.buildFlag(add);
    this.buildSoldiers(add);

    // 8. 背水方向箭头
    this.buildArrow(add);

    // 9. 舞台标注
    this.labels.pass = add({
      position: local(92, 158, 58),
      label: this.labelStyle("二郎滩", "#f0b34f", 16),
    });
    this.labels.pierLabel = add({
      position: local(22, 100, 34),
      label: this.labelStyle("岩石码头", "#f0d28a", 13),
      show: false,
    });
    this.labels.back = add({
      position: local(0, 204, 70),
      label: this.labelStyle("背水方向", "#f0b34f", 15),
      show: false,
    });
    this.labels.bridge = add({
      position: local(-52, -6, 48),
      label: this.labelStyle("浮桥（示意）", "#f0d28a", 12),
      show: false,
    });

    // 10. 轻量电影调色：暖调、暗角、轻微颗粒
    try {
      this.post = this.viewer.scene.postProcessStages.add(
        new C.PostProcessStage({
          fragmentShader: `
            uniform sampler2D colorTexture;
            in vec2 v_textureCoordinates;
            void main() {
              vec4 src = texture(colorTexture, v_textureCoordinates);
              vec3 c = src.rgb;
              float luma = dot(c, vec3(0.299, 0.587, 0.114));
              c = mix(vec3(luma), c, 0.9);
              c *= vec3(1.08, 1.02, 0.9);
              c = (c - 0.5) * 1.07 + 0.5;
              vec2 p = v_textureCoordinates - vec2(0.5, 0.53);
              float d = dot(p, p);
              c *= 1.0 - smoothstep(0.08, 0.42, d) * 0.42;
              float n = fract(sin(dot(v_textureCoordinates * vec2(163.1, 271.7), vec2(12.9898, 78.233))) * 43758.5453);
              c += (n - 0.5) * 0.014;
              out_FragColor = vec4(c, src.a);
            }
          `,
        }),
      );
      this.post.enabled = false;
    } catch (error) {
      console.warn("S07 POC 调色阶段未启用", error);
      this.post = null;
    }
  }

  labelStyle(text, color, size = 14) {
    return {
      text,
      font: `bold ${size}px "Microsoft YaHei", sans-serif`,
      fillColor: css(color),
      outlineColor: css("#152019"),
      outlineWidth: 4,
      style: C.LabelStyle.FILL_AND_OUTLINE,
      showBackground: true,
      backgroundColor: css("#16251d").withAlpha(0.74),
      backgroundPadding: new C.Cartesian2(8, 4),
      horizontalOrigin: C.HorizontalOrigin.CENTER,
      verticalOrigin: C.VerticalOrigin.BOTTOM,
      pixelOffset: new C.Cartesian2(0, -8),
      disableDepthTestDistance: Infinity,
    };
  }

  buildTrees(add) {
    const rand = rng(211);
    const positions = [];
    // 北岸村落周围与山脚
    for (let i = 0; i < 20; i += 1) {
      const x = -260 + i * 27 + rand() * 20;
      const z = 138 + rand() * 130;
      positions.push([x, z, 0.8 + rand() * 0.5]);
    }
    // 南岸两侧前景
    for (let i = 0; i < 10; i += 1) {
      const side = i % 2 ? 1 : -1;
      positions.push([side * (260 + rand() * 330), -360 - rand() * 150, 0.8 + rand() * 0.7]);
    }
    for (const [x, z, s] of positions) {
      const h = 30 * s;
      const trunk = css("#5d4330");
      add({
        position: local(x, z, 0.5 + h * 0.2),
        cylinder: {
          length: h * 0.45,
          topRadius: 0.8 * s,
          bottomRadius: 1.25 * s,
          material: trunk,
          slices: 7,
        },
      });
      for (const [ry, rr, hh, color] of [
        [0.48, 8.2, 0.42, "#2e4632"],
        [0.68, 6.3, 0.36, "#38533a"],
        [0.85, 4.0, 0.28, "#436043"],
      ]) {
        add({
          position: local(x, z, 0.5 + h * ry + hh * h * 0.18),
          cylinder: {
            length: h * hh,
            topRadius: 0.15,
            bottomRadius: rr * s,
            material: css(color),
            slices: 8,
          },
        });
      }
      // 树干落影
      add({
        position: local(x + 5, z - 4, 0.8),
        ellipse: {
          semiMajorAxis: 7 * s,
          semiMinorAxis: 4 * s,
          material: css("#182218").withAlpha(0.26),
          height: 0.6,
        },
      });
    }
  }

  buildRocks(add) {
    const rand = rng(307);
    const rocks = [];
    for (let i = 0; i < 18; i += 1) {
      const side = i % 2 ? 1 : -1;
      rocks.push([
        -750 + i * 86 + rand() * 36,
        side * (62 + rand() * 42),
        0.7 + rand() * 0.7,
      ]);
    }
    // 码头附近和河岸重点岩石
    rocks.push([48, 86, 1.5], [8, 86, 1.2], [-58, -80, 1.4], [138, -72, 1.6], [-155, 84, 1.7]);
    for (const [x, z, s] of rocks) {
      for (let k = 0; k < 2; k += 1) {
        const rx = (6 + rand() * 7) * s;
        const ry = (4 + rand() * 4) * s;
        const rz = (5 + rand() * 6) * s;
        add({
          position: local(x + (rand() - 0.5) * 10, z + (rand() - 0.5) * 7, 0.4 + ry * 0.35),
          ellipsoid: {
            radii: new C.Cartesian3(rx, rz, ry),
            material: css(["#6c6757", "#78715f", "#5e5a4d"][Math.floor(rand() * 3)]),
          },
        });
      }
    }
  }

  buildHouses(add) {
    const houses = [
      [-150, 172, 1.15, 8],
      [-96, 198, 1.0, -6],
      [92, 176, 1.1, 4],
      [142, 208, 0.95, -10],
    ];
    const wallMat = new C.ImageMaterialProperty({
      image: plasterTexture(),
      repeat: new C.Cartesian2(1.5, 1),
    });
    const roofMat = new C.ImageMaterialProperty({
      image: roofTexture(),
      repeat: new C.Cartesian2(2, 1),
    });
    for (const [x, z, s, heading] of houses) {
      const w = 28 * s;
      const d = 18 * s;
      const h = 12 * s;
      add({
        position: local(x, z, 0.4 + h / 2),
        box: { dimensions: new C.Cartesian3(w, d, h), material: wallMat },
      });
      // 微缩坡屋顶：深色屋面板 + 屋脊 + 出檐（低模近似）
      add({
        position: local(x, z, 0.4 + h + 0.9 * s),
        box: {
          dimensions: new C.Cartesian3(w * 1.16, d * 1.16, 1.8 * s),
          material: roofMat,
        },
      });
      add({
        position: local(x, z, 0.4 + h + 2.5 * s),
        box: {
          dimensions: new C.Cartesian3(w * 1.02, d * 0.28, 2.2 * s),
          material: css("#2f2924"),
        },
      });
      // 门与窗
      const front = z - d / 2 - 0.4;
      add({
        position: local(x, front, 0.4 + h * 0.33),
        box: {
          dimensions: new C.Cartesian3(4.4 * s, 0.5, 7.2 * s),
          material: css("#3a2d23"),
        },
      });
      for (const dx of [-7 * s, 7 * s]) {
        add({
          position: local(x + dx, front, 0.4 + h * 0.58),
          box: {
            dimensions: new C.Cartesian3(3.0 * s, 0.5, 3.4 * s),
            material: css("#2f2a24"),
          },
        });
      }
      // 房屋旁的土坡
      add({
        position: local(x + 8, z + 8, 1.2),
        ellipse: {
          semiMajorAxis: 28 * s,
          semiMinorAxis: 18 * s,
          material: css("#2c3527").withAlpha(0.32),
          height: 0.8,
        },
      });
    }
  }

  buildBridge(add) {
    const deckY = 6.2;
    // 动态部件用 CallbackProperty 读取状态，避免直接替换 position 后不参与渲染。
    const dynamic = (options, state, offsetY = 0) => {
      const entity = add({
        ...options,
        position: new C.CallbackProperty(
          () => local(state.x, state.z, state.currentY + offsetY),
          false,
        ),
      });
      entity.show = false;
      return entity;
    };
    const boatZs = [-48, -16, 16, 48];
    for (let i = 0; i < 4; i += 1) {
      const state = {
        x: 0,
        z: boatZs[i],
        y: 3.4,
        currentY: 3.4 + 10,
        visible: false,
        appearAt: 1700 + i * 420,
        drop: 10,
        dropDur: 520,
      };
      const hull = dynamic(
        {
          ellipsoid: {
            radii: new C.Cartesian3(8.8, 3.1, 1.7),
            material: new C.ImageMaterialProperty({
              image: woodTexture(),
              repeat: new C.Cartesian2(1.6, 1),
            }),
          },
        },
        state,
      );
      const inner = dynamic(
        {
          box: {
            dimensions: new C.Cartesian3(12.5, 4.8, 0.6),
            material: css("#3e2c1d"),
          },
        },
        state,
        1.1,
      );
      this.pieces.push({ entities: [hull, inner], ...state });
    }
    // 桥板四段
    for (let i = 0; i < 4; i += 1) {
      const state = {
        x: 0,
        z: -42 + i * 28,
        y: deckY,
        currentY: deckY + 15,
        visible: false,
        appearAt: 2500 + i * 360,
        drop: 15,
        dropDur: 480,
      };
      const deck = dynamic(
        {
          box: {
            dimensions: new C.Cartesian3(6.4, 27.2, 0.55),
            material: new C.ImageMaterialProperty({
              image: woodTexture(),
              repeat: new C.Cartesian2(1.4, 2),
            }),
          },
        },
        state,
      );
      const beamL = dynamic(
        {
          box: {
            dimensions: new C.Cartesian3(0.5, 27.5, 0.9),
            material: css("#543a25"),
          },
        },
        state,
        0.6,
      );
      const beamR = dynamic(
        {
          box: {
            dimensions: new C.Cartesian3(0.5, 27.5, 0.9),
            material: css("#543a25"),
          },
        },
        state,
        0.6,
      );
      this.pieces.push({ entities: [deck, beamL, beamR], ...state });
    }
    // 木桩与绳索
    this.bridgeFittings = [];
    for (const x of [-3.2, 3.2]) {
      for (const z of [-69, -46, -23, 0, 23, 46, 69]) {
        const post = add({
          position: local(x, z, 8.2),
          cylinder: {
            length: 5.6,
            topRadius: 0.24,
            bottomRadius: 0.3,
            material: css("#5a4029"),
            slices: 7,
          },
          show: false,
        });
        this.bridgeFittings.push(post);
      }
      const rope = add({
        position: local(x, 0, 11),
        polyline: {
          positions: [
            local(x, -70, 11),
            local(x * 0.96, -34, 10.2),
            local(x * 0.96, 0, 10.4),
            local(x * 0.96, 34, 10.2),
            local(x, 70, 11),
          ],
          width: 2.2,
          material: css("#d8c391").withAlpha(0.9),
        },
        show: false,
      });
      this.bridgeFittings.push(rope);
    }
  }

  buildFlag(add) {
    const x = 48;
    const z = 120;
    this.flag = add({
      position: local(x, z, 0.5),
      cylinder: {
        length: 30,
        topRadius: 0.4,
        bottomRadius: 0.55,
        material: css("#4b3927"),
        slices: 7,
      },
      show: false,
    });
    for (let i = 0; i < 3; i += 1) {
      const w = 14 - i * 2.4;
      const flag = add({
        position: local(x + 7 + i * 4.2, z + (i % 2 ? 0.8 : -0.8), 27 - i * 0.6),
        box: {
          dimensions: new C.Cartesian3(w, 0.24, 8.6 - i * 0.6),
          material: css(i % 2 ? "#b23a2c" : "#9c3024"),
        },
        show: false,
      });
      this.flagParts = this.flagParts || [];
      this.flagParts.push(flag);
    }
  }

  buildArrow(add) {
    const y = 8;
    const arrow = add({
      position: local(0, 190, y),
      polyline: {
        positions: [
          local(0, 84, y),
          local(0, 120, y + 1),
          local(0, 156, y + 2),
          local(0, 180, y + 2),
        ],
        width: 7,
        material: new C.PolylineGlowMaterialProperty({
          color: css("#f0b34f"),
          glowPower: 0.24,
        }),
      },
      show: false,
    });
    const head = add({
      position: local(0, 186, y + 2),
      polygon: {
        hierarchy: new C.PolygonHierarchy([
          local(-7, 176, y + 2),
          local(7, 176, y + 2),
          local(0, 194, y + 2),
        ]),
        perPositionHeight: true,
        material: css("#f0b34f"),
      },
      show: false,
    });
    this.arrow = [arrow, head];
  }

  buildSoldiers(add) {
    const uniform = css("#56616a");
    const skin = css("#c79b78");
    const cap = css("#47535b");
    const pack = css("#6d5b40");
    const rifle = css("#3c2d20");
    const red = css("#b23a2c");
    for (let i = 0; i < 8; i += 1) {
      const state = { x: 0, z: 0, feet: 0, visible: false };
      const parts = [];
      const part = (options, dx, dy, dz) => {
        const entity = add({
          ...options,
          position: new C.CallbackProperty(
            () => local(state.x + dx, state.z + dz, state.feet + dy),
            false,
          ),
        });
        entity.show = false;
        parts.push({ entity, dx, dy, dz });
      };
      // 躯干
      part(
        {
          cylinder: {
            length: 10,
            topRadius: 1.5,
            bottomRadius: 1.8,
            material: uniform,
            slices: 8,
          },
        },
        0,
        6,
        0,
      );
      // 头
      part(
        {
          ellipsoid: {
            radii: new C.Cartesian3(1.8, 1.9, 1.85),
            material: skin,
          },
        },
        0,
        12.2,
        0.15,
      );
      // 帽
      part(
        {
          cylinder: {
            length: 1.3,
            topRadius: 1.95,
            bottomRadius: 1.9,
            material: cap,
            slices: 8,
          },
        },
        0,
        13.2,
        0.15,
      );
      // 背包
      part(
        {
          box: {
            dimensions: new C.Cartesian3(2.6, 1.5, 3.4),
            material: pack,
          },
        },
        0,
        6.6,
        -1.9,
      );
      // 红袖标/红领巾
      part(
        {
          box: {
            dimensions: new C.Cartesian3(3.4, 0.35, 0.9),
            material: red,
          },
        },
        0,
        9.6,
        1.2,
      );
      // 步枪
      part(
        {
          box: {
            dimensions: new C.Cartesian3(0.45, 0.45, 9.2),
            material: rifle,
          },
          orientation: orient(0, 0, -18),
        },
        2.0,
        6.4,
        1.0,
      );
      this.soldiers.push({
        state,
        parts,
        column: i % 2 ? 1 : -1,
        order: Math.floor(i / 2),
        startAt: 4700 + i * 140,
        duration: 3300,
      });
    }
  }

  /* ---------- 每帧更新 ---------- */

  update(elapsed, scene) {
    if (!this.active || !this.ready) return;
    const t = Math.max(0, elapsed || 0);

    // 浮桥部件：下落/入水
    for (const piece of this.pieces) {
      const localTime = t - piece.appearAt;
      const show = localTime >= 0;
      const p = clamp01(localTime / piece.dropDur);
      piece.currentY = piece.y + piece.drop * (1 - smooth(p));
      piece.visible = show;
      for (const entity of piece.entities) entity.show = show;
    }
    for (const entity of this.bridgeFittings || [])
      entity.show = t >= 4300;
    for (const entity of this.arrow || []) entity.show = t >= 8500;
    if (this.flag) this.flag.show = t >= 5600;
    for (const entity of this.flagParts || []) entity.show = t >= 5600;

    if (this.labels.pierLabel) this.labels.pierLabel.show = t >= 6000;
    if (this.labels.back) this.labels.back.show = t >= 8500;
    if (this.labels.bridge) this.labels.bridge.show = t >= 4600 && t < 8600;

    // 行军队列：南岸集结 → 过桥 → 北岸展开
    for (const soldier of this.soldiers) {
      const localTime = t - soldier.startAt;
      const active = localTime >= 0;
      const progress = clamp01(localTime / soldier.duration);
      const z = -112 + progress * 242 + soldier.order * 2.2;
      const x =
        soldier.column * 1.9 + Math.sin(progress * Math.PI * 2 + soldier.order) * 0.25;
      const onBridge = z > -70 && z < 70;
      const baseY = onBridge ? 6.8 : 0.2;
      const bob = onBridge
        ? Math.abs(Math.sin((t + soldier.order * 90) / 220)) * 0.35
        : Math.abs(Math.sin((t + soldier.order * 90) / 260)) * 0.4;
      const feet = baseY + bob;
      soldier.state.x = x;
      soldier.state.z = z;
      soldier.state.feet = feet;
      soldier.state.visible = active;
      for (const part of soldier.parts) part.entity.show = active;
    }
  }
}
