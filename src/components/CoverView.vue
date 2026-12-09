<script setup>
import { assetUrl } from "../cesium/assets.js";

defineProps({
  ready: { type: Boolean, default: false },
});

defineEmits(["enter"]);

// 封面图来自 public/assets，用绝对 URL 写入 CSS 变量，兼容子目录部署。
const coverStyle = {
  "--cover-image": `url("${assetUrl("assets/专题封面.jpg")}")`,
};
</script>

<template>
  <div id="cover" class="cover" :style="coverStyle">
    <div class="cover-inner">
      <p class="cover-date">1935 年 1 月 — 3 月</p>
      <h1>四渡赤水</h1>
      <p class="cover-sub">三维战役地图</p>
      <button id="enter" :disabled="!ready" @click="$emit('enter')">
        进入专题 <span aria-hidden="true">→</span>
      </button>
    </div>
    <span class="cover-source">影像与专题数据 · 天地图</span>
  </div>
</template>
