<script setup>
import { useBattleMap } from "../stores/battle-map.js";
import { stepTypeClass } from "../utils/step-types.js";

const { activeStep, stepLabel } = useBattleMap();
</script>

<template>
  <Transition name="step-card" mode="out-in">
    <section v-if="activeStep" :key="activeStep.id" class="step-intro">
      <div class="step-eyebrow">
        <span>战役推演 · {{ stepLabel }}</span>
        <span
          class="step-type"
          :class="'type-' + stepTypeClass(activeStep.type)"
        >
          {{ activeStep.type }}
        </span>
      </div>
      <h2>{{ activeStep.title }}</h2>
      <p class="step-date">{{ activeStep.date }} · {{ activeStep.focus }}</p>
      <p class="step-summary">{{ activeStep.summary }}</p>
      <p class="step-intent">
        <span>意图</span>{{ activeStep.intent }}
      </p>
    </section>
  </Transition>
</template>
