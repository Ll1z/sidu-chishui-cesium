const C = window.Cesium;
const css = C.Color.fromCssColorString;

function rgba(color, alpha) {
  const value = css(color);
  return `rgba(${Math.round(value.red * 255)},${Math.round(
    value.green * 255,
  )},${Math.round(value.blue * 255)},${alpha})`;
}

/**
 * 用斜线/交叉线生成军事地图式面纹理，替代原来的模糊圆点。
 * 纹理背景自带极淡底色，透明部分会露出历史地形底图。
 */
function hatchTexture({
  color,
  angle = 45,
  gap = 9,
  lineWidth = 1.15,
  fillAlpha = 0.07,
  lineAlpha = 0.52,
  cross = false,
  size = 72,
}) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const context = canvas.getContext("2d");
  context.clearRect(0, 0, size, size);
  context.fillStyle = rgba(color, fillAlpha);
  context.fillRect(0, 0, size, size);
  context.strokeStyle = rgba(color, lineAlpha);
  context.lineWidth = lineWidth;

  const draw = (direction) => {
    for (let offset = -size * 2; offset <= size * 2; offset += gap) {
      context.beginPath();
      if (direction > 0) {
        context.moveTo(offset, 0);
        context.lineTo(offset + size, size);
      } else {
        context.moveTo(offset, 0);
        context.lineTo(offset - size, size);
      }
      context.stroke();
    }
  };

  draw(angle >= 0 ? 1 : -1);
  if (cross) draw(angle >= 0 ? -1 : 1);
  return canvas.toDataURL("image/png");
}

function imageMaterial(image) {
  return new C.ImageMaterialProperty({
    image,
    repeat: new C.Cartesian2(2.5, 2.5),
    transparent: true,
  });
}

export function createAreaMaterials() {
  return {
    红军集结地域: imageMaterial(
      hatchTexture({
        color: "#c95137",
        angle: 45,
        gap: 13,
        lineWidth: 2.6,
        fillAlpha: 0.1,
        lineAlpha: 0.88,
      }),
    ),
    国民党军集结地域: imageMaterial(
      hatchTexture({
        color: "#3f6f94",
        angle: -45,
        gap: 13,
        lineWidth: 2.6,
        fillAlpha: 0.09,
        lineAlpha: 0.82,
      }),
    ),
    歼灭地区: imageMaterial(
      hatchTexture({
        color: "#b9803e",
        angle: 45,
        gap: 10,
        lineWidth: 2,
        fillAlpha: 0.12,
        lineAlpha: 0.9,
        cross: true,
      }),
    ),
  };
}

export const areaOutlineColors = {
  红军集结地域: "#c95137",
  国民党军集结地域: "#3f6f94",
  歼灭地区: "#b9803e",
};
