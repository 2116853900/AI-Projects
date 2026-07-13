<template>
  <div
    class="timeline-dot"
    :style="{ borderColor: borderColor, background: bg }"
  ></div>
</template>

<script setup lang="ts">
interface Props {
  borderColor?: string
  bg?: string
}

withDefaults(defineProps<Props>(), {
  borderColor: 'var(--accent-blue)',
  bg: 'var(--accent-blue)',
})
</script>

<style scoped>
.timeline-dot {
  position: absolute;
  left: 8px;
  top: 16px;
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  border: 2px solid;
  flex-shrink: 0;
  z-index: 1;
}
</style>
