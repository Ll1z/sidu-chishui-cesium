const CESIUM_DIR = "vendor/Cesium/";

let pending = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = false;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Cesium 脚本加载失败：" + src));
    document.head.append(script);
  });
}

function loadStyle(href) {
  return new Promise((resolve) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    // Cesium 组件样式先于项目样式生效，避免覆盖专题界面。
    link.onload = resolve;
    link.onerror = resolve;
    document.head.prepend(link);
  });
}

/**
 * 按需加载 public/vendor 中的 CesiumJS 1.130.1 离线发行版。
 * 返回同一个 Promise，保证并发调用只加载一次。
 */
export function loadCesium() {
  if (window.Cesium) return Promise.resolve(window.Cesium);
  if (pending) return pending;

  // 以当前文档地址为基准，兼容部署在任意子目录（例如 /chishui/）。
  const base = new URL(CESIUM_DIR, document.baseURI).href;
  window.CESIUM_BASE_URL = base;

  pending = Promise.all([
    loadStyle(new URL("Widgets/widgets.css", base).href),
    loadScript(new URL("Cesium.js", base).href),
  ])
    .then(() => {
      if (!window.Cesium) throw new Error("Cesium 全局对象未初始化");
      return window.Cesium;
    })
    .catch((error) => {
      pending = null;
      throw error;
    });

  return pending;
}
