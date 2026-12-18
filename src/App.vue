<script setup>
import { nextTick, watch } from "vue";
import CoverView from "./components/CoverView.vue";
import AppHeader from "./components/AppHeader.vue";
import MapStage from "./components/MapStage.vue";
import InfoRail from "./components/InfoRail.vue";
import StageTimeline from "./components/StageTimeline.vue";
import { useBattleMap } from "./stores/battle-map.js";

const { state, enter, back, enterSceneMode } = useBattleMap();

// 封面与主界面切换后，把焦点交给对应的首要操作。
watch(
  () => state.entered,
  async (entered) => {
    await nextTick();
    document
      .getElementById(entered ? "reset" : "enter")
      ?.focus({ preventScroll: true });
  },
);
</script>

<template>
  <CoverView
    v-if="!state.entered"
    :ready="state.ready"
    :progress="state.loadProgress"
    :phase="state.loadPhase"
    :map-ready="state.mapReady"
    @enter="enter"
    @watch="enter(); enterSceneMode(0)"
  />
  <div
    class="app"
    :class="{ 'panel-open': state.panelOpen, 'scene-mode': state.sceneMode }"
    :inert="!state.entered"
  >
    <AppHeader @back="back" />
    <main>
      <MapStage />
      <InfoRail v-if="!state.sceneMode" />
    </main>
    <StageTimeline v-if="!state.sceneMode" />
  </div>
  <div v-if="state.error" id="error" role="alert">{{ state.error }}</div>
</template>
