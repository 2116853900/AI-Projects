<template>
  <div class="tree-divider">
    <span class="tree-divider-label">{{ label }}</span>
    <span v-if="count !== undefined" class="tree-divider-count">{{ count }}</span>
    <span class="tree-divider-line"></span>
  </div>
</template>

<script setup lang="ts">
import { getCurrentInstance, onMounted } from 'vue'

type Priority = 'p0' | 'p1' | 'p2'

interface Props {
  label: string
  count?: number | string
  // §7 阶段 3 任务 3:拖拽分组目标优先级,设置到 dataset.priority 供父级事件委托读取
  priority?: Priority
}

const props = withDefaults(defineProps<Props>(), {
  priority: 'p2',
})

const instance = getCurrentInstance()

onMounted(() => {
  // §7 阶段 3 任务 3:将 priority 写入 dataset,WorldbookView 在 drop 事件中读取作为分组目标
  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) return
  rootEl.dataset.priority = props.priority
})
</script>

<style scoped>
.tree-divider {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
  padding: var(--spacer-12) var(--spacer-8) var(--spacer-4);
  user-select: none;
}

.tree-divider:first-child {
  padding-top: var(--spacer-4);
}

.tree-divider-label {
  font-size: var(--body-sm-font-size);
  font-weight: 500;
  color: var(--text-tertiary);
  white-space: nowrap;
  letter-spacing: 0.2px;
}

.tree-divider-count {
  font-size: var(--body-xs-font-size);
  color: var(--text-disabled);
  white-space: nowrap;
}

.tree-divider-line {
  flex: 1;
  height: 1px;
  background: var(--border-neutral-l1);
  min-width: 20px;
}
</style>
