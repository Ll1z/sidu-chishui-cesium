<script setup>
import { onBeforeUnmount, onMounted } from "vue";
import { useBattleMap } from "../stores/battle-map.js";

const {
  state,
  activeScene,
  sceneCount,
  sceneLabel,
  sceneProgress,
  toggleScenePlay,
  nextScene,
  prevScene,
  seekScene,
  cycleSceneSpeed,
  exitSceneMode,
} = useBattleMap();

function onKeydown(event) {
  if (!state.sceneMode || event.defaultPrevented) return;
  const target = event.target;
  if (target?.closest?.("input, textarea, select, button, a")) return;
  if (event.code === "Space") {
    event.preventDefault();
    toggleScenePlay();
  } else if (event.code === "ArrowRight") {
    event.preventDefault();
    nextScene();
  } else if (event.code === "ArrowLeft") {
    event.preventDefault();
    prevScene();
  } else if (event.code === "Escape") {
    event.preventDefault();
    exitSceneMode();
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <div v-if="state.sceneMode && activeScene" class="operation-player scene-player">
    <div class="op-meta">
      <span class="op-kicker">场景演示 · {{ sceneLabel }}</span>
      <strong>{{ activeScene.title }}</strong>
      <span class="op-date">{{ activeScene.subtitle }}</span>
    </div>

    <div class="op-controls">
      <button
        class="op-btn"
        :disabled="state.sceneIndex === 0"
        aria-label="上一场景"
        title="上一场景（←）"
        @click="prevScene"
      >
        <svg class="op-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 5h2v14H7zM18 5l-9 7 9 7z" />
        </svg>
      </button>
      <button
        class="op-play"
        :aria-label="state.scenePlaying ? '暂停场景' : '播放场景'"
        :title="state.scenePlaying ? '暂停（空格）' : '播放（空格）'"
        @click="toggleScenePlay"
      >
        <svg
          v-if="state.scenePlaying"
          class="op-icon"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
        </svg>
        <svg v-else class="op-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 5l11 7-11 7z" />
        </svg>
      </button>
      <button
        class="op-btn"
        :disabled="state.sceneIndex >= sceneCount - 1"
        aria-label="下一场景"
        title="下一场景（→）"
        @click="nextScene"
      >
        <svg class="op-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5h2v14h-2zM6 5l9 7-9 7z" />
        </svg>
      </button>
    </div>

    <div class="op-track" role="group" aria-label="场景列表">
      <button
        v-for="(scene, index) in state.scenes"
        :key="scene.id"
        class="op-seg"
        :class="{
          active: index === state.sceneIndex,
          done: index < state.sceneIndex,
        }"
        :style="
          index === state.sceneIndex
            ? { '--fill': sceneProgress * 100 + '%' }
            : null
        "
        :title="`${scene.id} ${scene.title}`"
        :aria-label="`场景 ${index + 1}：${scene.title}`"
        @click="seekScene(index)"
      ></button>
    </div>

    <div class="op-tail">
      <button
        class="op-speed"
        :aria-label="`场景速度 ${state.sceneSpeed} 倍`"
        title="切换场景速度"
        @click="cycleSceneSpeed"
      >
        {{ state.sceneSpeed }}×
      </button>
      <button class="scene-exit" title="返回战役推演（Esc）" @click="exitSceneMode">
        退出场景
      </button>
    </div>
  </div>
</template>
