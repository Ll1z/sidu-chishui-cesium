/**
 * 以 index.html 所在目录为基准解析静态资源，兼容站点子目录部署。
 * 传入的 path 不带前导斜杠，例如 "data/campaign.json"。
 */
export function assetUrl(path) {
  return new URL(path, document.baseURI).href;
}
