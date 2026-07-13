<template>
  <div class="left-header">
    <div class="left-header-title-group">
      <span class="left-header-title">{{ title }}</span>
    </div>
    <div class="left-header-search-wrap">
      <svg class="left-search-icon" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5l3.5 3.5" />
      </svg>
      <input
        class="left-search-input"
        type="text"
        :placeholder="searchPlaceholder"
        :aria-label="title"
        :value="modelValue"
        spellcheck="false"
        @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
      >
      <kbd class="search-kbd">{{ kbd }}</kbd>
    </div>
    <div class="left-header-filter" :title="filterTitle" @click="$emit('filter')">
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" aria-hidden="true">
        <path d="M2 3h12M4 7h8M6 11h4" />
      </svg>
      <span>{{ filterLabel }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Props {
  title?: string
  modelValue?: string
  searchPlaceholder?: string
  kbd?: string
  filterLabel?: string
  filterTitle?: string
}

withDefaults(defineProps<Props>(), {
  title: '世界书房',
  modelValue: '',
  searchPlaceholder: '搜索实时高亮匹配条目',
  kbd: 'Ctrl+F',
  filterLabel: '全部',
  filterTitle: '过滤',
})

defineEmits<{
  'update:modelValue': [value: string]
  'filter': []
}>()
</script>

<style scoped>
.left-header {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-8);
  padding: var(--spacer-16) var(--spacer-16) var(--spacer-12);
  flex-shrink: 0;
}

.left-header-title-group {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.left-header-title {
  font-family: var(--font-family-heading);
  font-size: var(--heading-sm-font-size);
  font-weight: var(--heading-sm-font-weight);
  line-height: var(--heading-sm-line-height);
  color: var(--text-default);
  letter-spacing: 0.02em;
}

.left-header-search-wrap {
  position: relative;
  display: flex;
  align-items: center;
}

.left-search-icon {
  position: absolute;
  left: 8px;
  top: 50%;
  transform: translateY(-50%);
  width: 16px;
  height: 16px;
  color: var(--icon-tertiary);
  pointer-events: none;
  transition: color 0.15s;
}

.left-search-input {
  width: 100%;
  height: var(--height-input);
  padding: 0 var(--padding-search-right) 0 var(--spacer-32);
  font-size: var(--body-md-font-size);
  color: var(--text-default);
  background: var(--bg-base-secondary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-4);
  outline: none;
  transition: border-color 0.15s, background 0.15s;
}

.left-search-input::placeholder {
  color: var(--text-tertiary);
  font-size: var(--body-sm-font-size);
}

.left-search-input:hover {
  border-color: var(--border-neutral-l3);
}

.left-search-input:focus {
  border-color: var(--border-brand);
  background: var(--bg-overlay-l1);
}

.left-search-input:focus ~ .left-search-icon {
  color: var(--icon-brand);
}

.search-kbd {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  font-family: var(--font-family-default);
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  background: var(--bg-overlay-l3);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-2);
  padding: 1px var(--spacer-4);
  line-height: 14px;
  pointer-events: none;
  white-space: nowrap;
}

.left-header-filter {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-4) var(--spacer-8);
  border-radius: var(--radius-4);
  border: 1px solid var(--border-neutral-l2);
  font-size: var(--body-sm-font-size);
  color: var(--text-secondary);
  cursor: pointer;
  transition: background 0.15s, color 0.15s, border-color 0.15s;
}

.left-header-filter:hover {
  background: var(--bg-overlay-l2);
  color: var(--text-default);
  border-color: var(--border-neutral-l3);
}

.left-header-filter:active {
  background: var(--bg-overlay-l3);
}

.left-header-filter svg {
  width: 16px;
  height: 16px;
}
</style>
