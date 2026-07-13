<template>
  <div class="timeline-item" :class="charClass">
    <slot />
  </div>
</template>

<script setup lang="ts">
interface Props {
  charClass?: '' | 'char-linwq' | 'char-chenmo' | 'char-suqing'
}

withDefaults(defineProps<Props>(), {
  charClass: '',
})
</script>

<style scoped>
.timeline-item {
  position: relative;
  display: flex;
  gap: var(--spacer-12);
  padding-bottom: var(--spacer-12);
}

.timeline-item:last-child {
  padding-bottom: 0;
}

/* Default bubble border-left = blue (per HTML: .timeline-content .msg-bubble) */
.timeline-item :deep(.msg-bubble) {
  border-left: 3px solid var(--accent-blue);
}

/* Character-colored overrides */
.timeline-item.char-linwq :deep(.msg-bubble) {
  border-left: 3px solid var(--accent-blue);
}

.timeline-item.char-chenmo :deep(.msg-bubble) {
  border-left: 3px solid var(--accent-teal);
}

.timeline-item.char-suqing :deep(.msg-bubble) {
  border-left: 3px solid var(--accent-violet);
}
</style>
