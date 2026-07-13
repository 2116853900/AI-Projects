<template>
  <button type="button" class="send-btn" :disabled="disabled" @click="$emit('send')">
    <slot />
  </button>
</template>

<script setup lang="ts">
interface Props {
  disabled?: boolean
}

withDefaults(defineProps<Props>(), {
  disabled: false,
})

// Send button — brand background + "发送"; 生成期间禁用
defineEmits<{
  send: []
}>()
</script>

<style scoped>
.send-btn {
  padding: var(--spacer-4) var(--spacer-12);
  background: var(--bg-brand);
  border: none;
  border-radius: var(--radius-6);
  font-size: var(--body-md-font-size);
  font-weight: 500;
  color: var(--text-onbrand);
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  transition: background var(--duration-normal) var(--ease-out), transform var(--duration-normal) var(--ease-out);
  cursor: pointer;
}

.send-btn:hover {
  background: var(--bg-brand-hover);
  transform: translateY(var(--button-hover-lift));
}

.send-btn :deep(svg) {
  width: 20px;
  height: 20px;
}
</style>
