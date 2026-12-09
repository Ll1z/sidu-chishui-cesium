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
  const grids = await Promise.all(
    catalog.map(async (descriptor) => ({
      ...descriptor,
      samples: new Int16Array(
        await (await read(descriptor.name + ".bin")).arrayBuffer(),
      ),
    })),
  );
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
  return { provider, elevation };
}
