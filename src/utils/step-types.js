const CLASS_BY_TYPE = {
  决策: "decision",
  机动: "maneuver",
  战斗: "battle",
  渡河: "crossing",
  追击: "pursuit",
  谋略: "strategy",
  结局: "outcome",
};

export function stepTypeClass(type) {
  return CLASS_BY_TYPE[type] || "maneuver";
}
