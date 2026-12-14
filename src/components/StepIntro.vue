<script setup>
import { useBattleMap } from "../stores/battle-map.js";

const { activeStep, stepLabel } = useBattleMap();
</script>

<template>
  <Transition name="step-card" mode="out-in">
    <section v-if="activeStep" :key="activeStep.id" class="step-intro">
      <div class="step-eyebrow">
        <span>战役推演</span>
        <span>{{ stepLabel }}</span>
      </div>
      <h2>{{ activeStep.title }}</h2>
      <p class="step-date">{{ activeStep.date }} · {{ activeStep.focus }}</p>
      <p class="step-summary">{{ activeStep.summary }}</p>
    </section>
  </Transition>
</template>
