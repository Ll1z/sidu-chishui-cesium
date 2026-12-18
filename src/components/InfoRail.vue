<script setup>
import { useBattleMap } from "../stores/battle-map.js";
import { assetUrl } from "../cesium/assets.js";
import { stepTypeClass } from "../utils/step-types.js";

const {
  state,
  activeStage,
  stageOperation,
  activeStep,
  stepLabel,
  stageSteps,
  summaryParts,
  layers,
  basemapItems,
  selectedInfo,
  rangeText,
  stepText,
  setMotion,
  toggleLayer,
  toggleBasemap,
  selectFeature,
  seekStep,
} = useBattleMap();

const stepNumber = (index) => String(index + 1).padStart(2, "0");

const forceWidth = (value) => {
  const balance = state.balance;
  if (!balance) return "0%";
  const total = Number(balance.red) + Number(balance.blue);
  return Math.max(5, (Number(value) / total) * 100).toFixed(1) + "%";
};
</script>

<template>
  <aside id="rail">
    <div class="rail-title">
      <span id="range">{{ rangeText }}</span>
      <span id="step">{{ stepText }}</span>
    </div>
    <h2 id="chapter">{{ activeStage?.title }}</h2>
    <div v-if="state.balance" class="force-balance" aria-label="兵力对比">
      <div class="force-row">
        <span class="force-name red">红军</span>
        <span class="force-value">{{ state.balance.redLabel }}</span>
        <span class="force-bar"
          ><i class="red" :style="{ width: forceWidth(state.balance.red) }"></i
        ></span>
      </div>
      <div class="force-row">
        <span class="force-name blue">国民党军</span>
        <span class="force-value">{{ state.balance.blueLabel }}</span>
        <span class="force-bar"
          ><i
            class="blue"
            :style="{ width: forceWidth(state.balance.blue) }"
          ></i
        ></span>
      </div>
    </div>
    <p v-else-if="stageOperation?.forces" class="order-of-battle">
      {{ stageOperation.forces }}
    </p>
    <div class="rule"></div>
    <p id="summary">
      <template v-for="(part, index) in summaryParts" :key="index">
        <strong v-if="part.bold">{{ part.text }}</strong>
        <span v-else>{{ part.text }}</span>
      </template>
    </p>
    <section v-if="activeStep" class="step-detail">
      <div class="step-detail-head">
        <span>
          当前步骤 ·
          <b :class="'type-' + stepTypeClass(activeStep.type)">
            {{ activeStep.type }}
          </b>
        </span>
        <span>{{ stepLabel }}</span>
      </div>
      <h3>{{ activeStep.title }}</h3>
      <p class="step-detail-date">
        {{ activeStep.date }} · {{ activeStep.focus }}
      </p>
      <p>{{ activeStep.detail }}</p>
      <div class="step-brief">
        <p><b>战略意图</b>{{ activeStep.intent }}</p>
        <p><b>战术动作</b>{{ activeStep.maneuver }}</p>
      </div>
      <ol v-if="activeStep.phases?.length" class="step-phases">
        <li v-for="(phase, index) in activeStep.phases" :key="index">
          <span class="phase-dot"></span>
          <div>
            <b>{{ phase.label }}</b>
            <p>{{ phase.text }}</p>
          </div>
        </li>
      </ol>
      <div
        v-if="activeStep.red?.length || activeStep.blue?.length"
        class="step-units"
      >
        <span
          v-for="unit in activeStep.red"
          :key="'red-' + unit"
          class="unit red"
          >{{ unit }}</span
        >
        <span
          v-for="unit in activeStep.blue"
          :key="'blue-' + unit"
          class="unit blue"
          >{{ unit }}</span
        >
      </div>
      <div class="step-themes">
        <span v-for="theme in activeStep.themes" :key="theme">{{ theme }}</span>
      </div>
      <p v-if="activeStep.stat" class="step-stat">
        <b>{{ activeStep.stat.label }}</b>{{ activeStep.stat.value }}
      </p>
      <p class="step-outcome">{{ activeStep.outcome }}</p>
    </section>
    <details v-if="state.sources.length" class="step-sources">
      <summary>史料依据</summary>
      <ul>
        <li v-for="source in state.sources" :key="source.id">
          <a :href="source.url" target="_blank" rel="noopener noreferrer">
            {{ source.title }}
          </a>
        </li>
      </ul>
    </details>
    <details v-if="stageSteps.length" class="step-nav" open>
      <summary>本渡推演步骤</summary>
      <ol>
        <li
          v-for="(item, index) in stageSteps"
          :key="item.id"
          :class="{ active: index === state.stepIndex }"
        >
          <button type="button" @click="seekStep(index)">
            <span class="nav-index">{{ stepNumber(index) }}</span>
            <span class="nav-copy">
              <b>{{ item.title }}</b>
              <small>{{ item.date }}</small>
            </span>
            <em :class="'type-' + stepTypeClass(item.type)">
              {{ item.type }}
            </em>
          </button>
        </li>
      </ol>
    </details>
    <section v-if="selectedInfo" id="picked" aria-live="polite">
      <div>
        <small>所选要素</small>
        <button id="clear" aria-label="关闭要素详情" @click="selectFeature(null)">
          ×
        </button>
      </div>
      <h3 id="pickedTitle">{{ selectedInfo.title }}</h3>
      <p id="pickedText">{{ selectedInfo.text }}</p>
    </section>
    <section class="animation">
      <div>
        <h3>行军动画</h3>
        <span id="animationState">{{
          state.motion ? "箭头沿路线移动" : "显示静态方向箭头"
        }}</span>
      </div>
      <label class="switch">
        <input
          id="motion"
          type="checkbox"
          :checked="state.motion"
          aria-label="行军动画"
          @change="setMotion($event.target.checked)"
        />
        <i></i>
      </label>
    </section>
    <section class="legend">
      <h3>地图图层</h3>
      <p class="basemap-note">
        默认显示军事地形图。核心区等高距 200 米，蓝线为赤水河。开启现代卫星影像可对照现状。
      </p>
      <div id="legend">
        <label
          v-for="layer in basemapItems"
          :key="'basemap-' + layer.id"
          :class="{ off: !layer.visible }"
        >
          <span class="chip">{{ layer.chip }}</span>
          {{ layer.name }}
          <input
            type="checkbox"
            :checked="layer.visible"
            @change="toggleBasemap(layer.id, $event.target.checked)"
          />
        </label>
        <div v-if="basemapItems.length" class="legend-sep"></div>
        <label
          v-for="layer in layers"
          :key="layer.name"
          :class="{ off: !layer.visible }"
        >
          <img
            v-if="layer.icon"
            :src="assetUrl('assets/' + layer.icon)"
            alt=""
          />
          <span v-else class="chip">{{
            layer.name === "赤水河" ? "∿" : "•"
          }}</span>
          {{ layer.name }}
          <input
            type="checkbox"
            :checked="layer.visible"
            @change="toggleLayer(layer.name, $event.target.checked)"
          />
        </label>
      </div>
    </section>
  </aside>
</template>
