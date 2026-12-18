<script setup>
import { computed } from "vue";
import { useBattleMap } from "../stores/battle-map.js";

const { state, activeScene: scene, resetView } = useBattleMap();
const cue = computed(() => scene.value?.cues?.findLast(c => c.at <= state.sceneElapsed));
const bridges = computed(() => scene.value?.effects?.filter(e =>
  e.line?.icon === "bridge" && e.at <= state.sceneElapsed
).length || 0);
</script>

<template>
  <div v-if="scene" :key="scene.id" class="film-overlay">
    <section class="film-heading">
      <div class="film-place"><span>{{ scene.chapter }}</span>{{ scene.place }}</div>
      <h2>{{ scene.heading }}</h2>
      <div v-if="scene.data.length" class="film-stats">
        <span v-for="item of scene.data" :key="item.label">{{ item.label }} <b>{{ item.value }}</b></span>
      </div>
      <div v-if="bridges && scene.id === 'S10'" class="bridge-key">
        <svg v-for="n in 3" :key="n" viewBox="0 0 52 26" :class="{lit:n<=bridges}" aria-hidden="true">
          <path d="M2 8h48M5 4v14M47 4v14M3 13h46M14 8v5m12-5v5m12-5v5M2 22q6-4 12 0t12 0t12 0t12 0"/>
        </svg>
        <span>浮桥示意</span>
      </div>
    </section>
    <button v-if="state.manualCamera" class="rejoin" @click="resetView">返回导演镜头</button>
    <div class="film-caption" :key="cue?.at">{{ cue?.text || scene.caption }}</div>
  </div>
</template>
