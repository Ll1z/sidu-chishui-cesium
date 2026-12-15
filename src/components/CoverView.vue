<script setup>
import { computed } from "vue";
import { assetUrl } from "../cesium/assets.js";

const props = defineProps({
  ready: { type: Boolean, default: false },
  progress: { type: Number, default: 0 },
  phase: { type: String, default: "正在准备加载" },
  mapReady: { type: Boolean, default: false },
});

defineEmits(["enter"]);

const percent = computed(() =>
  Math.max(0, Math.min(100, Math.round(props.progress))),
);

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
      <button
        id="enter"
        :disabled="!ready"
        :aria-busy="!ready"
        @click="$emit('enter')"
      >
        <template v-if="ready">
          进入专题 <span aria-hidden="true">→</span>
        </template>
        <template v-else>正在加载 {{ percent }}%</template>
      </button>
      <div
        v-if="!ready || !mapReady"
        class="cover-loading"
        role="status"
        aria-live="polite"
      >
        <div class="cover-loading-row">
          <span>{{ phase }}</span>
          <b>{{ percent }}%</b>
        </div>
        <div
          class="cover-progress"
          role="progressbar"
          aria-label="地图加载进度"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="percent"
        >
          <i :style="{ width: percent + '%' }"></i>
        </div>
        <p v-if="!ready">
          正在准备三维地图、地形与影像，请稍候；加载完成后即可进入专题。
        </p>
        <p v-else>
          地图影像仍在加载，可先进入专题，影像会在后台继续补齐。
        </p>
      </div>
    </div>
    <span class="cover-source">AGRS四渡赤水专题</span>
  </div>
</template>
