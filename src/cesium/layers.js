// 图层名称对应 GeoJSON properties.type；同一个配置驱动图例和路线绘制。
const routeStyles = {
  红军行动方向: { color: "#df4427", arrow: "红军行动" },
  红军进攻方向: { color: "#e52414", arrow: "红军进攻" },
  国民党军行动方向: { color: "#6caceb", arrow: "国民党军行动" },
  国民党军撤退方向: { color: "#98c5ed", arrow: "国民党军撤退", dash: [8, 6] },
  红军防御阵地: { color: "#eb8652" },
  国民党军防御阵地: { color: "#9cbedc" },
};

const assemblyPatterns = {
  红军集结地域: "红军集结地域",
  国民党军集结地域: "国民党集结地域",
};

const layerLegend = [
  ...Object.keys(routeStyles).map((name) => [name, "图例-" + name + ".png"]),
  ...Object.entries(assemblyPatterns).map(([name, pattern]) => [
    name,
    pattern + ".png",
  ]),
  ["歼灭地区", "歼灭.png"],
  ["渡口与关隘", "渡口.png"],
  ["地名", ""],
  ["赤水河", ""],
];

function featureCategory(feature) {
  const attributes = feature.properties || {};
  if ((attributes.说明 || attributes.事件 || "").includes("歼灭国民党地区"))
    return "歼灭地区";
  if (feature.geometry.type === "Point") {
    return ["渡口", "山口、关隘"].includes(attributes.type)
      ? "渡口与关隘"
      : "地名";
  }
  return attributes.type;
}

export { routeStyles, assemblyPatterns, layerLegend, featureCategory };
