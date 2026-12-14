<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";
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
        <span>历史地貌加载中</span>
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
      历史地貌底图由 Mapzen 高程与专题影像生成 · 高程 Mapzen Terrain Tiles · 专题数据 © 天地图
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
    <div
      class="scene-fade"
      :class="{ visible: state.sceneFading }"
      aria-hidden="true"
    ></div>
  </section>
</template>
