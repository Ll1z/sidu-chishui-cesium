import { createApp } from "vue";
import "./styles/main.css";
import "./styles/film.css";
import { loadCesium } from "./cesium/loader.js";

function showFatal(message) {
  const host = document.getElementById("app");
  const alert = document.createElement("div");
  alert.id = "error";
  alert.setAttribute("role", "alert");
  alert.textContent = message;
  host.replaceChildren(alert);
}

async function bootstrap() {
  if (location.protocol === "file:") {
    showFatal(
      "请从 HTTP 服务打开本专题（开发用 npm run dev，静态预览用“启动演示.cmd”）。Cesium 需要通过 HTTP 加载 Worker、影像和高程文件。",
    );
    return;
  }
  try {
    // Cesium 是 UMD 全局脚本，先加载它，再加载依赖 window.Cesium 的 Vue 应用。
    await loadCesium();
    const { default: App } = await import("./App.vue");
    createApp(App).mount("#app");
  } catch (error) {
    console.error(error);
    showFatal("无法打开地图，请检查资源路径。详细信息：" + error.message);
  }
}

bootstrap();
