<template>
  <div class="output-area" v-if="store.outputContent || store.isGenerating">
    <div class="output-header">
      <span class="output-title">输出区</span>
      <div class="output-actions" v-if="store.outputContent && !store.isGenerating">
        <n-button size="small" type="primary" @click="store.appendToEditor">
          插入到编辑器
        </n-button>
        <n-button size="small" quaternary @click="store.clearOutput">
          清空
        </n-button>
      </div>
    </div>
    <div class="output-content scroll-hover">
      <p v-for="(para, i) in paragraphs" :key="i">{{ para }}</p>
      <span class="streaming-cursor" v-if="store.isGenerating">▋</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { NButton } from 'naive-ui'
import { useCreationStore } from '@/stores/creation'

const store = useCreationStore()

/**
 * Task 78: 按空行分段，与编辑器段落格式一致
 * 添加类型守卫确保 store.outputContent 为有效字符串后再处理，
 * 防止意外类型（undefined/null/object）导致 split 报错
 */
const paragraphs = computed<string[]>(() => {
  const text = store.outputContent
  // 类型守卫：确保 text 是非空字符串
  if (typeof text !== 'string' || !text) return []
  return text
    .split(/\n{2,}/)
    .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
})
</script>

<style scoped>
.output-area {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 200px;
  overflow: hidden;
  border-top: 1px solid var(--border-neutral-l1);
}

.output-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-8) var(--spacer-16);
  flex-shrink: 0;
}

.output-title {
  font-family: var(--font-family-default);
  font-size: var(--heading-xs-font-size);
  font-weight: 600;
  color: var(--text-default);
}

.output-actions {
  display: flex;
  gap: var(--spacer-8);
}

.output-content {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacer-16);
  /* 字号字体与编辑区一致 */
  font-family: var(--editor-font-family, var(--font-family-serif));
  font-size: var(--editor-font-size, var(--font-size-novel-body));
  line-height: var(--editor-line-height, var(--line-height-novel-body));
  color: var(--text-default);
  text-align: justify;
}

.output-content p {
  margin-bottom: var(--spacer-16);
  text-indent: 2em;
}

.streaming-cursor {
  display: inline-block;
  color: var(--text-brand);
  animation: blink 1s step-end infinite;
}

/* ===== 2K 分辨率字号适配 ===== */
@media (min-width: 1920px) and (min-resolution: 1.5dppx) {
  .output-title {
    font-size: var(--heading-sm-font-size);
  }
}
</style>
