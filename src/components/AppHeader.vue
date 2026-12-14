<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";
import { useBattleMap } from "../stores/battle-map.js";

defineEmits(["back"]);

const { state, enterSceneMode, exitSceneMode } = useBattleMap();
const screenLabel = ref("全屏");

function toggleSceneMode() {
  if (state.sceneMode) exitSceneMode();
  else enterSceneMode(0);
}

function syncLabel() {
  screenLabel.value = document.fullscreenElement ? "退出全屏" : "全屏";
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
    syncLabel();
  } catch {
    screenLabel.value = "请按 F11";
  }
}

onMounted(() => document.addEventListener("fullscreenchange", syncLabel));
onBeforeUnmount(() =>
  document.removeEventListener("fullscreenchange", syncLabel),
);
</script>

<template>
  <header>
    <div class="title">
      <span class="emblem" aria-hidden="true">川</span>
      <div>
        <span class="section-name">长征 · 战役专题</span>
        <h2>四渡赤水</h2>
      </div>
    </div>
    <div class="header-tools">
      <button
        id="mode"
        :class="{ active: state.sceneMode }"
        :disabled="!state.ready"
        :aria-pressed="state.sceneMode"
        @click="toggleSceneMode"
      >
        {{ state.sceneMode ? "退出场景" : "场景演示" }}
      </button>
      <button id="back" @click="$emit('back')">返回封面</button>
      <button id="screen" @click="toggleFullscreen">{{ screenLabel }}</button>
    </div>
  </header>
</template>
