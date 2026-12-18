<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { useBattleMap } from "../stores/battle-map.js";
import StepIntro from "./StepIntro.vue";
import SceneIntro from "./SceneIntro.vue";
import OperationPlayer from "./OperationPlayer.vue";
import ScenePlayer from "./ScenePlayer.vue";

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
const loadPercent = computed(() =>
  Math.max(0, Math.min(100, Math.round(state.loadProgress))),
);

onMounted(() => {
  init(mapElement.value);
});

onBeforeUnmount(destroy);
</script>

<template>
  <section class="maparea" aria-label="历史地貌与战役态势">
    <div id="map" ref="mapElement"></div>
    <Transition name="map-loading">
      <div v-if="state.loadingMap" class="map-loading" role="status" aria-live="polite">
        <span class="map-loader" aria-hidden="true"></span>
        <strong>{{ state.loadPhase || "地图影像加载中" }}</strong>
        <div
          class="map-loading-progress"
          role="progressbar"
          aria-label="地图加载进度"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="loadPercent"
        >
          <i :style="{ width: loadPercent + '%' }"></i>
        </div>
        <span class="map-loading-pct">{{ loadPercent }}%</span>
      </div>
    </Transition>
    <div
      class="north"
      aria-hidden="true"
      :style="{ transform: `rotate(${state.northRotation}rad)` }"
    >
      N<span>▲</span>
    </div>
    <StepIntro v-if="!state.sceneMode" />
    <SceneIntro v-if="state.sceneMode" />
    <div class="map-tools">
      <button
        id="reset"
        :title="state.sceneMode ? '恢复导演镜头' : '定位当前步骤'"
        :aria-label="state.sceneMode ? '恢复导演镜头' : '定位当前步骤'"
        @click="resetView"
      >
        ⌖
      </button>
      <button id="zoomIn" aria-label="放大" @click="zoomIn">＋</button>
      <button id="zoomOut" aria-label="缩小" @click="zoomOut">−</button>
      <button
        v-if="!state.sceneMode"
        id="tilt"
        title="切换俯视与倾斜"
        aria-label="切换俯视与倾斜"
        :aria-pressed="state.tilted"
        @click="toggleTilt"
      >
        ◩
      </button>
    </div>
    <button
      id="mobilePanel"
      :aria-expanded="state.panelOpen"
      @click="togglePanel"
    >
      图例与详情
    </button>
    <OperationPlayer v-if="!state.sceneMode" />
    <ScenePlayer v-if="state.sceneMode" />
  </section>
</template>
