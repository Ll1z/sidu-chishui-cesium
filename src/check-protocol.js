if (location.protocol === "file:") {
  const message = document.getElementById("error");
  message.hidden = false;
  message.textContent =
    "请双击“启动演示.cmd”或从内网 HTTP 服务打开。Cesium 需要通过 HTTP 加载 Worker、影像和高程文件。";
}
