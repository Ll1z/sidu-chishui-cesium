import { assetUrl } from "./assets.js";

export async function loadCampaign() {
  async function readData(filename) {
    const response = await fetch(assetUrl("data/" + filename));
    if (!response.ok) throw new Error(filename + " HTTP " + response.status);
    return response.json();
  }
  const manifest = await readData("campaign.json");
  const [shared, river, operations, scenes, ...collections] = await Promise.all(
    [
      manifest.shared,
      manifest.river,
      manifest.operations || "operations.json",
      manifest.scenes || "scenes.json",
      ...manifest.stages.map((stage) => stage.file),
    ].map(readData),
  );
  return {
    raster: manifest.raster,
    tianditu: manifest.tianditu,
    operations,
    scenes,
    shared,
    river,
    stages: manifest.stages.map((stage, index) => ({
      ...stage,
      collection: collections[index],
    })),
  };
}
