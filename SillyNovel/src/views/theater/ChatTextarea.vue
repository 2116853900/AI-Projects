<template>
  <textarea
    class="chat-textarea"
    :placeholder="placeholder"
    :value="modelValue"
    rows="2"
    @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
    @keydown.enter.exact.prevent="$emit('send')"
  ></textarea>
</template>

<script setup lang="ts">
interface Props {
  placeholder?: string
  modelValue?: string
}

withDefaults(defineProps<Props>(), {
  placeholder: '',
  modelValue: '',
})

// v-model 绑定输入内容; Enter 键发送消息
defineEmits<{
  'update:modelValue': [value: string]
  send: []
}>()
</script>

<style scoped>
.chat-textarea {
  width: 100%;
  padding: var(--spacer-8) var(--spacer-12);
  background: transparent;
  border: none;
  outline: none;
  color: var(--text-default);
  font-size: var(--body-base-font-size);
  line-height: 20px;
  font-family: inherit;
  resize: none;
  min-height: 56px;
}

.chat-textarea::placeholder {
  color: var(--text-tertiary);
}
</style>
