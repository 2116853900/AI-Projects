<template>
  <div class="god-divider">
    <slot />
  </div>
</template>

<script setup lang="ts">
// God command divider — solid brand-red horizontal lines on both sides via ::before / ::after
import { getCurrentInstance, onMounted } from 'vue'

// 数据驱动文案：父组件可通过 text prop 控制分隔符显示的标签文本
const props = withDefaults(defineProps<{
  text?: string
}>(), {
  text: '上帝指令',
})

const instance = getCurrentInstance()

onMounted(() => {
  if (!props.text) return
  const root = instance?.proxy?.$el as HTMLElement | undefined
  if (!root) return
  // 通过原生 DOM 找到 slot 内的首个非空文本节点（GodPill 内的 "上帝指令"），更新为 props.text
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let textNode = walker.nextNode() as Text | null
  while (textNode) {
    if (textNode.nodeValue && textNode.nodeValue.trim()) {
      textNode.nodeValue = props.text
      break
    }
    textNode = walker.nextNode() as Text
  }
})
</script>

<style scoped>
.god-divider {
  display: flex;
  align-items: center;
  gap: 0;
  padding: var(--spacer-12) 0;
}

.god-divider::before,
.god-divider::after {
  content: '';
  flex: 1;
  border-top: 1px solid var(--bg-brand);
}
</style>
