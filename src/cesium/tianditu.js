const C = window.Cesium;

const SUBDOMAINS = ["0", "1", "2", "3", "4", "5", "6", "7"];

function createProvider(config, layer) {
  const token = (config?.token || "").trim();
  if (!token) return null;
  const matrixSet = "w";
  // 天地图 WMTS 使用 KVP 请求；{TileMatrix}/{TileRow}/{TileCol}/{s} 由 Cesium 替换。
  const url =
    "https://t{s}.tianditu.gov.cn/" +
    layer +
    "_" +
    matrixSet +
    "/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0" +
    "&LAYER=" +
    layer +
    "&STYLE=default&TILEMATRIXSET=" +
    matrixSet +
    "&FORMAT=tiles" +
    "&TILEMATRIX={TileMatrix}&TILEROW={TileRow}&TILECOL={TileCol}" +
    "&tk=" +
    encodeURIComponent(token);

  return new C.WebMapTileServiceImageryProvider({
    url,
    layer,
    style: "default",
    tileMatrixSetID: matrixSet,
    format: "tiles",
    subdomains: SUBDOMAINS,
    tilingScheme: new C.WebMercatorTilingScheme(),
    minimumLevel: config.minimumLevel ?? 1,
    // 实测 img / ibo 到 18 级；19 级返回“该区域无影像”占位图，不要再调高。
    maximumLevel: config.maximumLevel ?? 18,
    enablePickFeatures: false,
    credit: new C.Credit("天地图"),
  });
}

/**
 * 创建天地图全球影像与行政区划标注图层。
 * 配置来自 data/campaign.json 的 tianditu 节点，token 为空时返回空图层，
 * 此时只显示项目内的本地影像。
 */
export function createTiandituProviders(config) {
  if (!config?.token)
    return { imagery: null, labels: null, boundaries: null };
  return {
    imagery: createProvider(config, config.imageryLayer || "img"),
    labels: createProvider(config, config.labelLayer || "cva"),
    boundaries: createProvider(config, config.boundaryLayer || "ibo"),
  };
}
