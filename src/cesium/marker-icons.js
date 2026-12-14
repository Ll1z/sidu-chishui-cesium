import { assetUrl } from "./assets.js";

const NAMES = ["战役-战斗", "战役-渡口", "战役-决策", "战役-目标"];

/**
 * 把战役节点 SVG 预渲染成 64×64 canvas 纹理。
 * Cesium Billboard 直接加载无宽高的 SVG 在部分环境会得到空白/黑块，
 * 因此与箭头纹理一样先落到 canvas 再上传。
 */
export async function loadMarkerIcons() {
  return new Map(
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
}
