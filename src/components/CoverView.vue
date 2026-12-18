<script setup>
import { computed } from "vue";
import { assetUrl } from "../cesium/assets.js";

const props = defineProps({
  ready: { type: Boolean, default: false },
  progress: { type: Number, default: 0 },
  phase: { type: String, default: "正在准备加载" },
  mapReady: { type: Boolean, default: false },
});

defineEmits(["enter", "watch"]);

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
      <p class="cover-date">中央红军长征　／　一九三五年</p>
      <h1>四渡赤水</h1>
      <p class="cover-sub">川黔滇交界 · 三维战役纪实</p>
      <div class="entry-actions">
      <button id="watch" :disabled="!ready" @click="$emit('watch')">
        ▶　观看演示 <small>03:34</small>
      </button>
      <button
        id="enter"
        :disabled="!ready"
        :aria-busy="!ready"
        @click="$emit('enter')"
      >
        <template v-if="ready">
          自由推演 <span aria-hidden="true">→</span>
        </template>
        <template v-else>正在加载 {{ percent }}%</template>
      </button>
      </div>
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
          正在准备三维地图、地形与影像，请稍候；加载完成后即可自由推演。
        </p>
        <p v-else>
          地图影像仍在加载，可先自由推演，影像会在后台继续补齐。
        </p>
      </div>
    </div>
    <span class="cover-source">AGRS四渡赤水专题</span>
  </div>
</template>
