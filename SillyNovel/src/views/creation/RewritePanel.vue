<template>
  <div class="rewrite-panel">
    <div class="panel-section-header">
      <span class="panel-section-title">待仿写文本</span>
      <span class="panel-section-desc">粘贴外部文本，AI 将以当前项目风格和设定进行改写</span>
    </div>
    <n-input
      v-model:value="store.rewriteSourceText"
      type="textarea"
      :rows="10"
      placeholder="请粘贴需要被改写的外部文本"
      :disabled="store.isGenerating"
    />
    <OutputArea />
    <div class="panel-bottom">
      <div v-if="store.isGenerating" class="generation-status">
        <span class="status-text">正在生成…（已生成 {{ store.generatedWordCount }} 字）</span>
      </div>
      <div v-if="store.showEvaluation && store.generatingMode === 'rewrite' && !store.isGenerating" class="evaluation-bar">
        <span class="evaluation-label">生成结果评估：</span>
        <n-button size="small" :type="store.evaluationResult === 'satisfied' ? 'primary' : 'default'" @click="store.evaluateResult('satisfied')">满意</n-button>
        <n-button size="small" :type="store.evaluationResult === 'neutral' ? 'primary' : 'default'" @click="store.evaluateResult('neutral')">一般</n-button>
        <n-button size="small" :type="store.evaluationResult === 'unsatisfied' ? 'primary' : 'default'" @click="store.evaluateResult('unsatisfied')">不满意</n-button>
      </div>
      <div v-if="store.evaluationResult === 'unsatisfied' && store.evaluationSuggestion" class="evaluation-suggestion">
        <span class="suggestion-label">优化建议：</span>
        <span class="suggestion-text">{{ store.evaluationSuggestion }}</span>
      </div>
      <div v-if="store.showEvaluation && store.generatingMode === 'rewrite' && !store.isGenerating" class="refine-section">
        <n-input
          v-model:value="refineInstruction"
          size="small"
          placeholder="输入微调指令，如：增加更多环境描写细节"
          :disabled="store.isRefining"
        />
        <n-button
          size="small"
          type="primary"
          :loading="store.isRefining"
          :disabled="store.isRefining || !refineInstruction.trim()"
          @click="onRefine"
        >
          微调
        </n-button>
      </div>
      <div class="panel-actions">
        <n-button
          type="primary"
          :loading="store.isGenerating"
          :disabled="store.isGenerating"
          @click="onGenerate"
        >
          {{ store.isGenerating ? '仿写中...' : '仿写' }}
        </n-button>
        <n-button
          v-if="store.isGenerating"
          type="error"
          @click="store.cancelGeneration"
        >
          取消
        </n-button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { NInput, NButton, useMessage } from 'naive-ui'
import { useCreationStore } from '@/stores/creation'
import OutputArea from './OutputArea.vue'

const store = useCreationStore()
const message = useMessage()

const refineInstruction = ref('')

async function onGenerate() {
  try {
    await store.generateRewrite()
  } catch (err) {
    message.error('仿写失败，请重试')
    console.error('[RewritePanel] generateRewrite 失败:', err)
  }
}

function onRefine() {
  store.refineResult(refineInstruction.value)
  refineInstruction.value = ''
}
</script>

<style scoped>
.rewrite-panel {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-12);
  height: 100%;
  padding: var(--spacer-16);
}

.panel-section-header {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-2);
}

.panel-section-title {
  font-family: var(--font-family-default);
  font-size: var(--heading-xs-font-size);
  font-weight: 600;
  color: var(--text-default);
}

.panel-section-desc {
  font-size: var(--body-sm-font-size);
  color: var(--text-tertiary);
}

.panel-bottom {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-12);
  flex-shrink: 0;
}

.generation-status .status-text {
  color: var(--text-brand);
}

.evaluation-bar {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
  padding: var(--spacer-12);
  background: var(--bg-overlay-l1);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-6);
}

.evaluation-suggestion {
  color: var(--text-secondary);
}

.refine-section {
  display: flex;
  gap: var(--spacer-8);
}

.panel-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--spacer-8);
}
</style>
