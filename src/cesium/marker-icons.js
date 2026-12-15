import { assetUrl } from "./assets.js";

const NAMES = ["战役-战斗", "战役-渡口", "战役-决策", "战役-目标"];

function canvasTexture(size, draw) {
  const texture = document.createElement("canvas");
  texture.width = texture.height = size;
  draw(texture.getContext("2d"), size);
  return texture;
}

function textBadge(text, { fill = "#1d271b", stroke = "#e0b96e", color = "#f8e6b0" } = {}) {
  return canvasTexture(64, (ctx, size) => {
    ctx.clearRect(0, 0, size, size);
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = stroke;
    ctx.stroke();
    ctx.font = 'bold 31px "Microsoft YaHei", "SimHei", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(text, size / 2, size / 2 + 1);
  });
}

/**
 * 场景专用的图标纹理：不使用现成 SVG，直接在 canvas 上绘制，
 * 避免 SVG 无宽高时在部分 Cesium/WebGL 环境被渲染成黑块。
 */
function sceneIcons() {
  const icons = new Map();

  // 黄色三角：山口、关隘。
  icons.set(
    "场景-隘口",
    canvasTexture(64, (ctx, size) => {
      ctx.clearRect(0, 0, size, size);
      ctx.beginPath();
      ctx.moveTo(size / 2, 7);
      ctx.lineTo(size - 9, size - 10);
      ctx.lineTo(9, size - 10);
      ctx.closePath();
      ctx.fillStyle = "#f5c95c";
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = "#3b2b16";
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(size / 2, 18);
      ctx.lineTo(size - 22, size - 19);
      ctx.lineTo(22, size - 19);
      ctx.closePath();
      ctx.fillStyle = "#ffe9a8";
      ctx.fill();
    }),
  );

  // 盐船、昼渡：用圆形徽记 + 文字，场景里一眼能认。
  icons.set("场景-盐船", textBadge("盐"));
  icons.set("场景-昼", textBadge("昼", { fill: "#2d2a1a", stroke: "#f1cc76", color: "#ffe5a3" }));

  // 渡口脉冲环：billboard 通过 scale / alpha 回调扩散。
  icons.set(
    "场景-脉冲环",
    canvasTexture(64, (ctx, size) => {
      ctx.clearRect(0, 0, size, size);
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size * 0.37, 0, Math.PI * 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#ffe1a3";
      ctx.stroke();
    }),
  );

  return icons;
}

/**
 * 把战役节点 SVG 预渲染成 64×64 canvas 纹理。
 * Cesium Billboard 直接加载无宽高的 SVG 在部分环境会得到空白/黑块，
 * 因此与箭头纹理一样先落到 canvas 再上传。
 */
export async function loadMarkerIcons() {
  const markerIcons = new Map(
    await Promise.all(
      NAMES.map(async (name) => {
        const image = new Image();
        image.src = assetUrl("assets/" + name + ".svg");
        await image.decode();
        const texture = document.createElement("canvas");
        texture.width = texture.height = 64;
        texture.getContext("2d").drawImage(image, 0, 0, 64, 64);
        return [name, texture];
      }),
    ),
  );
  for (const [name, texture] of sceneIcons()) markerIcons.set(name, texture);
  return markerIcons;
}
