import { assetUrl } from "./assets.js";

const C = window.Cesium;

// 地形瓦片和要素高度使用同一批本地高程栅格。优先采样渡口附近的高分辨率数据。
export async function loadTerrain() {
  async function read(path) {
    const response = await fetch(assetUrl("terrain/" + path));
    if (!response.ok) throw new Error(path + " HTTP " + response.status);
    return response;
  }
  const catalog = await (await read("catalog.json")).json();
  const grids = await Promise.all(catalog.map(async (descriptor) => {
    const { name, w, h, encoding } = descriptor;
    const response = await read(name + ".bin");
    const delta = encoding === "gzip-delta16";
    const data = delta
      ? new Response(response.body.pipeThrough(new DecompressionStream("gzip")))
      : response;
    const samples = new Int16Array(await data.arrayBuffer());
    if (samples.length !== w * h) throw new Error(name + " 高程栅格尺寸不符");
    if (delta) {
      for (let row = 0; row < h; row++)
        for (let i = row * w + 1; i < (row + 1) * w; i++)
          samples[i] += samples[i - 1];
    }
    return { ...descriptor, samples };
  }));
  grids.reverse();
  function elevation(longitude, latitude, candidates = grids) {
    for (const { box, w, h, samples } of candidates) {
      const [west, south, east, north] = box;
      if (
        longitude < west ||
        longitude > east ||
        latitude < south ||
        latitude > north
      )
        continue;
      const column = ((longitude - west) / (east - west)) * (w - 1);
      const row = ((north - latitude) / (north - south)) * (h - 1);
      const x = Math.min(Math.floor(column), w - 2);
      const y = Math.min(Math.floor(row), h - 2);
      const fx = column - x,
        fy = row - y,
        offset = y * w + x;
      const top = samples[offset] * (1 - fx) + samples[offset + 1] * fx;
      const bottom =
        samples[offset + w] * (1 - fx) + samples[offset + w + 1] * fx;
      return top * (1 - fy) + bottom * fy;
    }
    return 0;
  }
  const scheme = new C.GeographicTilingScheme();
  const size = 33;
  const provider = new C.CustomHeightmapTerrainProvider({
    tilingScheme: scheme,
    width: size,
    height: size,
    callback(tileX, tileY, level) {
      const rectangle = scheme.tileXYToRectangle(tileX, tileY, level);
      const [west, south, east, north] = ["west", "south", "east", "north"].map(
        (key) => C.Math.toDegrees(rectangle[key]),
      );
      const nearby = grids.filter(
        ({ box }) =>
          box[2] >= west &&
          box[0] <= east &&
          box[3] >= south &&
          box[1] <= north,
      );
      const result = new Float32Array(size * size);
      if (nearby.length)
        for (let row = 0; row < size; row++)
          for (let col = 0; col < size; col++) {
            result[row * size + col] = elevation(
              west + ((east - west) * col) / (size - 1),
              north - ((north - south) * row) / (size - 1),
              nearby,
            );
          }
      return result;
    },
  });
  // TIFF 的坐标是像元中心，纹理范围需外扩半个像元。
  const relief = catalog.filter(d => d.relief).map(({ box, w, h, relief }) => {
    const [west, south, east, north] = box;
    const dx = (east - west) / (2 * (w - 1));
    const dy = (north - south) / (2 * (h - 1));
    return { src: relief, bounds: [[south - dy, west - dx], [north + dy, east + dx]] };
  });
  return { provider, elevation, relief };
}
