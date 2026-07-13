<template>
  <textarea
    class="content-textarea"
    spellcheck="false"
    :value="modelValue"
    @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
  />
</template>

<script setup lang="ts">
import { getCurrentInstance, onMounted, onUnmounted } from 'vue'

interface Props {
  modelValue?: string
}

withDefaults(defineProps<Props>(), {
  modelValue: '',
})

const emit = defineEmits<{
  'update:modelValue': [value: string]
  'autosave': []
}>()

const instance = getCurrentInstance()
let textareaEl: HTMLTextAreaElement | null = null
let debounceTimer: ReturnType<typeof setTimeout> | null = null

// 输入事件处理：防抖 2 秒后触发 autosave（update:modelValue 由模板内 @input 处理）
function handleInput() {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(() => {
    emit('autosave')
    debounceTimer = null
  }, 2000)
}

onMounted(() => {
  textareaEl = instance?.proxy?.$el as HTMLTextAreaElement | null
  if (textareaEl) {
    textareaEl.addEventListener('input', handleInput)
  }
})

onUnmounted(() => {
  if (debounceTimer) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  if (textareaEl) {
    textareaEl.removeEventListener('input', handleInput)
    textareaEl = null
  }
})
</script>

<style scoped>
.content-textarea {
  width: 100%;
  min-height: 320px;
  resize: vertical;
  background: var(--bg-base-default);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-6);
  padding: var(--spacer-16);
  font-family: var(--font-family-serif);
  font-size: var(--body-base-font-size);
  line-height: 24px;
  color: var(--text-default);
  outline: none;
  transition: border-color var(--duration-fast) var(--ease-out), box-shadow var(--duration-fast) var(--ease-out);
}

.content-textarea:hover {
  border-color: var(--border-neutral-l3);
}

.content-textarea:focus {
  border-color: var(--border-brand);
  box-shadow: var(--input-focus-shadow);
}
</style>
