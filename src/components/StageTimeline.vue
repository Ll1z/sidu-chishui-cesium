<script setup>
import { useBattleMap } from "../stores/battle-map.js";

const { state, goStage } = useBattleMap();

const stageNumber = (index) => String(index + 1).padStart(2, "0");
</script>

<template>
  <nav id="chapters" aria-label="战役阶段">
    <div class="timeline-title">战役进程</div>
    <button
      v-for="(stage, index) in state.stages"
      :key="stage.file"
      class="stagebtn"
      :class="{ active: index === state.activeIndex }"
      :aria-pressed="index === state.activeIndex"
      @click="goStage(index)"
    >
      <span class="num">{{ stageNumber(index) }}</span>
      <span>
        <b>{{ stage.title }}</b>
        <small>{{ stage.date }}</small>
      </span>
    </button>
  </nav>
</template>
