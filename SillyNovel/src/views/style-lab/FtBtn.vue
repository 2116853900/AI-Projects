<template>
  <button
    type="button"
    class="ft-btn"
    :class="variant"
    :title="title"
    @click="$emit('click')"
  >
    <slot name="icon" />
    <slot />
  </button>
</template>

<script setup lang="ts">
interface Props {
  variant?: 'primary' | 'outline' | 'ghost'
  title?: string
}

withDefaults(defineProps<Props>(), {
  variant: 'ghost',
  title: '',
})

defineEmits<{
  click: []
}>()
</script>

<style scoped>
.ft-btn {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  font-family: var(--font-family-default);
  font-size: var(--body-sm-font-size);
  font-weight: 500;
  line-height: 1;
  padding: var(--spacer-4) var(--spacer-10);
  border-radius: var(--radius-4);
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
  white-space: nowrap;
  border: 1px solid transparent;
  background: transparent;
  cursor: pointer;
  color: var(--text-default);
}

.ft-btn:hover {
  transform: translateY(var(--button-hover-lift));
}

.ft-btn svg {
  width: 14px;
  height: 14px;
  flex-shrink: 0;
}

.ft-btn.primary {
  background: var(--bg-brand);
  color: var(--text-onbrand);
}

.ft-btn.primary:hover {
  background: var(--bg-brand-hover);
}

.ft-btn.outline {
  color: var(--text-secondary);
  border-color: var(--border-neutral-l2);
}

.ft-btn.outline:hover {
  background: var(--bg-overlay-l2);
  color: var(--text-default);
  border-color: var(--border-neutral-l3);
}

.ft-btn.ghost {
  color: var(--text-tertiary);
}

.ft-btn.ghost:hover {
  color: var(--text-secondary);
  background: var(--bg-overlay-l1);
}
</style>
