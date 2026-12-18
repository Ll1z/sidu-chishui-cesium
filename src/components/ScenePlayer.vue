<script setup>
import { computed, onBeforeUnmount, onMounted } from "vue";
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
  toggleNarration,
  exitSceneMode,
} = useBattleMap();

function stamp(ms) {
  const seconds = Math.floor(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2,"0")).join(":");
}
const total = computed(() => state.scenes.reduce((n,s) => n+s.duration,0));
const elapsed = computed(() => state.scenes.slice(0,state.sceneIndex).reduce((n,s) => n+s.duration,0) + state.sceneElapsed);

function onKeydown(event) {
  if (!state.sceneMode || event.defaultPrevented) return;
  if (event.code === "KeyM") {
    event.preventDefault();
    toggleNarration();
    return;
  }
  const target = event.target;
  if (target?.closest?.("input, textarea, select, a")) return;
  if (event.code === "Space" && !target?.closest?.("button")) {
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
    <div class="film-clock">{{ stamp(elapsed) }} <span>/ {{ stamp(total) }}</span></div>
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
        :data-title="scene.heading"
        :aria-current="index === state.sceneIndex ? 'step' : undefined"
        :class="{
          active: index === state.sceneIndex,
          done: index < state.sceneIndex,
        }"
        :style="
          index === state.sceneIndex
            ? { '--fill': sceneProgress * 100 + '%', flexGrow: scene.duration }
            : { flexGrow: scene.duration }
        "
        :title="`${scene.id} ${scene.title}`"
        :aria-label="`场景 ${index + 1}：${scene.title}`"
        @click="seekScene(index)"
      ></button>
    </div>

    <div class="film-count">{{ sceneLabel }}</div>
    <div class="op-tail">
      <button
        class="op-narration"
        :class="{
          on: state.narrationEnabled,
          blocked: state.narrationBlocked,
        }"
        :aria-pressed="state.narrationEnabled"
        :aria-label="state.narrationEnabled ? '关闭旁白' : '开启旁白'"
        :disabled="!state.narrationAvailable"
        :title="
          !state.narrationAvailable
            ? '旁白加载中或不可用'
            : state.narrationBlocked
              ? '点击开启旁白声音'
              : state.narrationEnabled
                ? '关闭旁白（M）'
                : '开启旁白（M）'
        "
        @click="toggleNarration()"
      >
        <svg
          class="op-narration-icon"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d="M4 9v6h4l5 4V5L8 9H4z" />
          <path
            v-if="state.narrationEnabled"
            class="wave"
            d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12"
          />
          <path v-else class="wave" d="M16 9l5 6M21 9l-5 6" />
        </svg>
        <span class="op-narration-label">
          {{ state.narrationBlocked ? "开旁白" : "旁白" }}
        </span>
      </button>
      <button
        class="op-speed"
        :aria-label="`场景速度 ${state.sceneSpeed} 倍`"
        title="切换场景速度"
        @click="cycleSceneSpeed"
      >
        {{ state.sceneSpeed }}×
      </button>
      <button class="scene-exit" title="返回战役推演（Esc）" @click="exitSceneMode">
        战役推演
      </button>
    </div>
  </div>
</template>
