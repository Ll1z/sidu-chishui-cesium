<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";

defineEmits(["back"]);

const screenLabel = ref("全屏");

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
      <button id="back" @click="$emit('back')">返回封面</button>
      <button id="screen" @click="toggleFullscreen">{{ screenLabel }}</button>
    </div>
  </header>
</template>
