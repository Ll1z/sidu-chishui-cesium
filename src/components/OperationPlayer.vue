<script setup>
import { onBeforeUnmount, onMounted } from "vue";
import { useBattleMap } from "../stores/battle-map.js";
import { stepTypeClass } from "../utils/step-types.js";

const {
  state,
  activeStep,
  stageSteps,
  stepLabel,
  stepProgress,
  toggleStepPlay,
  nextStep,
  prevStep,
  seekStep,
  cycleStepSpeed,
} = useBattleMap();

function onKeydown(event) {
  if (event.defaultPrevented) return;
  const target = event.target;
  if (target?.closest?.("input, textarea, select, button, a")) return;
  if (event.code === "Space") {
    event.preventDefault();
    toggleStepPlay();
  } else if (event.code === "ArrowRight") {
    event.preventDefault();
    nextStep();
  } else if (event.code === "ArrowLeft") {
    event.preventDefault();
    prevStep();
  }
}

onMounted(() => window.addEventListener("keydown", onKeydown));
onBeforeUnmount(() => window.removeEventListener("keydown", onKeydown));
</script>

<template>
  <div v-if="stageSteps.length" class="operation-player">
    <div class="op-meta">
      <span class="op-kicker"
        >战役推演 · {{ activeStep?.type }} · {{ stepLabel }}</span
      >
      <strong>{{ activeStep?.title }}</strong>
      <span class="op-date">{{ activeStep?.date }}</span>
    </div>

    <div class="op-controls">
      <button
        class="op-btn"
        :disabled="state.stepIndex === 0"
        aria-label="上一步"
        title="上一步（←）"
        @click="prevStep"
      >
        <svg class="op-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M7 5h2v14H7zM18 5l-9 7 9 7z" />
        </svg>
      </button>
      <button
        class="op-play"
        :aria-label="state.stepPlaying ? '暂停推演' : '播放推演'"
        :title="state.stepPlaying ? '暂停（空格）' : '播放（空格）'"
        @click="toggleStepPlay"
      >
        <svg
          v-if="state.stepPlaying"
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
        :disabled="state.stepIndex >= stageSteps.length - 1"
        aria-label="下一步"
        title="下一步（→）"
        @click="nextStep"
      >
        <svg class="op-icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M15 5h2v14h-2zM6 5l9 7-9 7z" />
        </svg>
      </button>
    </div>

    <div class="op-track" role="group" aria-label="推演步骤">
      <button
        v-for="(step, index) in stageSteps"
        :key="step.id"
        class="op-seg"
        :class="[
          'type-' + stepTypeClass(step.type),
          {
            active: index === state.stepIndex,
            done: index < state.stepIndex,
          },
        ]"
        :style="
          index === state.stepIndex
            ? { '--fill': stepProgress * 100 + '%' }
            : null
        "
        :title="`${index + 1}. ${step.title}`"
        :aria-label="`第 ${index + 1} 步：${step.title}`"
        @click="seekStep(index)"
      ></button>
    </div>

    <div class="op-tail">
      <button
        class="op-speed"
        :aria-label="`播放速度 ${state.stepSpeed} 倍`"
        title="切换推演速度"
        @click="cycleStepSpeed"
      >
        {{ state.stepSpeed }}×
      </button>
      <span class="op-count">{{ stepLabel }}</span>
    </div>
  </div>
</template>
