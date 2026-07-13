<template>
  <div
    class="tree-entry"
    :class="[`priority-${priority}`, { selected, triggered }]"
    @click="$emit('select')"
  >
    <span class="tree-entry-label">{{ label }}</span>
    <BadgeKeyword v-if="badge">{{ badge }}</BadgeKeyword>
  </div>
</template>

<script setup lang="ts">
import { getCurrentInstance, onMounted } from 'vue'
import BadgeKeyword from './BadgeKeyword.vue'

type Priority = 'p0' | 'p1' | 'p2'

interface Props {
  // §7 阶段 3 任务 3:拖拽分组所需,设置到 dataset.entryId 供父级事件委托读取
  id: string
  label: string
  priority?: Priority
  selected?: boolean
  triggered?: boolean
  badge?: string
}

const props = withDefaults(defineProps<Props>(), {
  priority: 'p0',
  selected: false,
  triggered: false,
  badge: '',
})

defineEmits<{
  select: []
}>()

const instance = getCurrentInstance()

onMounted(() => {
  // §7 阶段 3 任务 3:设置 draggable 与 dataset,供 WorldbookView 事件委托实现拖拽分组
  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) return
  rootEl.draggable = true
  rootEl.dataset.entryId = props.id
})
</script>

<style scoped>
.tree-entry {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
  padding: var(--spacer-8) var(--spacer-12) var(--spacer-8) var(--spacer-12);
  border-radius: var(--radius-4);
  cursor: pointer;
  transition: background 0.15s;
  position: relative;
  border-left: 4px solid transparent;
}

.tree-entry:hover {
  background: var(--bg-overlay-l1);
}

.tree-entry.selected {
  background: var(--bg-overlay-l3);
  border-left-color: var(--border-neutral-l3);
}

/* === Priority Bars — 4px left border, color-coded === */
.tree-entry.priority-p0 {
  border-left-color: var(--bg-brand);
}

.tree-entry.priority-p1 {
  border-left-color: var(--status-alert-default);
}

.tree-entry.priority-p2 {
  border-left-color: var(--accent-slate);
}

/* === Triggered entry — animated opacity pulse on the border === */
.tree-entry.triggered {
  border-left-color: var(--bg-brand);
  animation: triggerBorderPulse 2.5s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
}

.tree-entry.triggered.selected {
  border-left-color: var(--bg-brand);
  animation: triggerBorderPulse 2.5s cubic-bezier(0.45, 0.05, 0.55, 0.95) infinite;
}

@keyframes triggerBorderPulse {
  0%, 100% { border-left-color: color-mix(in srgb, var(--bg-brand) 40%, transparent); }
  50% { border-left-color: var(--bg-brand); }
}

.tree-entry-label {
  font-size: var(--body-base-font-size);
  color: var(--text-default);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
  line-height: 20px;
}
</style>
