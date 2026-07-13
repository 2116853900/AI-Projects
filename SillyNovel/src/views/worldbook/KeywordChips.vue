<template>
  <div class="keyword-chips">
    <div
      v-for="(kw, i) in keywords"
      :key="`${kw}-${i}`"
      class="keyword-chip"
    >
      <span>{{ kw }}</span>
      <svg
        class="keyword-chip-remove"
        viewBox="0 0 10 10"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        role="button"
        tabindex="0"
        :aria-label="`删除关键词 ${kw}`"
        @click="$emit('remove', i)"
        @keydown.enter.prevent="$emit('remove', i)"
        @keydown.space.prevent="$emit('remove', i)"
      >
        <path d="M2 2l6 6M8 2l-6 6" />
      </svg>
    </div>
    <div
      class="keyword-add"
      title="添加关键词"
      @click="$emit('add')"
    >
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
        <path d="M8 2v12M2 8h12" />
      </svg>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Props {
  keywords?: string[]
}

withDefaults(defineProps<Props>(), {
  keywords: () => [],
})

defineEmits<{
  remove: [index: number]
  add: []
}>()
</script>

<style scoped>
.keyword-chips {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacer-8);
}

.keyword-chip {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
  padding: var(--spacer-6) var(--spacer-12);
  border-radius: var(--radius-full);
  background: var(--bg-overlay-l2);
  font-size: var(--body-md-font-size);
  color: var(--text-secondary);
  border: 1px solid var(--border-neutral-l1);
  cursor: default;
  transition: background 0.15s, border-color 0.15s, color 0.15s;
  font-family: var(--font-family-default);
}

.keyword-chip:hover {
  background: var(--bg-overlay-l3);
  border-color: var(--border-neutral-l2);
  color: var(--text-default);
}

.keyword-chip-remove {
  width: 12px;
  height: 12px;
  color: var(--icon-tertiary);
  cursor: pointer;
  opacity: 0;
  transition: opacity 0.15s, color 0.15s;
}

.keyword-chip:hover .keyword-chip-remove {
  opacity: 0.7;
}

.keyword-chip:hover .keyword-chip-remove:hover {
  opacity: 1;
  color: var(--icon-default);
}

.keyword-chip-remove:focus-visible {
  outline: 2px solid var(--bg-brand);
  outline-offset: 2px;
  border-radius: var(--radius-xs);
}

.keyword-add {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: var(--radius-full);
  border: 1px dashed var(--border-neutral-l2);
  cursor: pointer;
  transition: background 0.15s, border-color 0.15s;
}

.keyword-add:hover {
  background: var(--bg-overlay-l1);
  border-color: var(--border-neutral-l3);
}

.keyword-add svg {
  width: 16px;
  height: 16px;
  color: var(--icon-tertiary);
}
</style>
