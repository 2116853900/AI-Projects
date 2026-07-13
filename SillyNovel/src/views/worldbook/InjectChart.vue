<template>
  <div class="inject-chart">
    <div class="inject-chart-bars">
      <div
        v-for="(bar, i) in bars"
        :key="i"
        class="inject-chart-bar"
        :style="{ height: bar.height, opacity: bar.opacity }"
        :title="bar.title"
      ></div>
    </div>
    <div class="inject-chart-labels">
      <span v-for="(label, i) in labels" :key="i">{{ label }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Bar {
  height: string
  opacity: number | string
  title?: string
}

interface Props {
  bars?: Bar[]
  labels?: (string | number)[]
}

withDefaults(defineProps<Props>(), {
  bars: () => [],
  labels: () => [],
})
</script>

<style scoped>
.inject-chart {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
  padding: var(--spacer-12) var(--spacer-16);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-6);
  border: 1px solid var(--border-neutral-l1);
}

.inject-chart-bars {
  display: flex;
  align-items: flex-end;
  gap: var(--spacer-8);
  height: 40px;
}

.inject-chart-bar {
  flex: 1;
  min-height: 4px;
  max-width: 24px;
  background: var(--bg-brand);
  border-radius: var(--radius-xs) var(--radius-xs) 0 0;
  transition: opacity 0.15s;
  cursor: default;
}

.inject-chart-bar:hover {
  opacity: 1 !important;
}

.inject-chart-labels {
  display: flex;
  gap: var(--spacer-8);
}

.inject-chart-labels span {
  flex: 1;
  text-align: center;
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  min-width: 0;
}
</style>
