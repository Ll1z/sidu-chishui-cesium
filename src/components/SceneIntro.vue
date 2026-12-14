<script setup>
import { useBattleMap } from "../stores/battle-map.js";

const { state, activeScene, sceneLabel } = useBattleMap();
</script>

<template>
  <section v-if="state.sceneMode && activeScene" :key="activeScene.id" class="step-intro scene-intro">
    <div class="step-eyebrow">
      <span>场景演示 · {{ sceneLabel }}</span>
      <span class="scene-id">{{ activeScene.id }}</span>
    </div>
    <h2>{{ activeScene.title }}</h2>
    <p class="step-date">{{ activeScene.subtitle }}</p>
    <p class="step-summary">{{ activeScene.caption }}</p>
    <div v-if="activeScene.data?.length" class="scene-data">
      <span v-for="item in activeScene.data" :key="item.label">
        <small>{{ item.label }}</small>
        <b>{{ item.value }}</b>
      </span>
    </div>
  </section>
</template>
