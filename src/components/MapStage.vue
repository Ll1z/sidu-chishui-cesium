<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useBattleMap } from "../stores/battle-map.js";
import StepIntro from "./StepIntro.vue";
import OperationPlayer from "./OperationPlayer.vue";

const {
  state,
  init,
  destroy,
  resetView,
  zoomIn,
  zoomOut,
  toggleTilt,
  togglePanel,
} = useBattleMap();

const mapElement = ref(null);

onMounted(() => {
  init(mapElement.value);
});

onBeforeUnmount(destroy);
</script>

<template>
  <section class="maparea" aria-label="卫星影像与战役态势">
    <div id="map" ref="mapElement"></div>
    <Transition name="map-loading">
      <div v-if="state.loadingMap" class="map-loading" role="status" aria-live="polite">
        <span class="map-loader" aria-hidden="true"></span>
        <span>战场影像加载中</span>
      </div>
    </Transition>
    <div
      class="north"
      aria-hidden="true"
      :style="{ transform: `rotate(${state.northRotation}rad)` }"
    >
      N<span>▲</span>
    </div>
    <StepIntro />
    <div class="map-tools">
      <button
        id="reset"
        title="定位当前步骤"
        aria-label="定位当前步骤"
        @click="resetView"
      >
        ⌖
      </button>
      <button id="zoomIn" aria-label="放大" @click="zoomIn">＋</button>
      <button id="zoomOut" aria-label="缩小" @click="zoomOut">−</button>
      <button
        id="tilt"
        title="切换俯视与倾斜"
        aria-label="切换俯视与倾斜"
        :aria-pressed="state.tilted"
        @click="toggleTilt"
      >
        ◩
      </button>
    </div>
    <div class="map-credit">
      影像与专题数据 © 天地图 · 高程 Mapzen Terrain Tiles
    </div>
    <button
      id="mobilePanel"
      :aria-expanded="state.panelOpen"
      @click="togglePanel"
    >
      图例与详情
    </button>
    <OperationPlayer />
  </section>
</template>
