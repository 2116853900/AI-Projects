<template>
  <div class="msg-name" :class="`align-${align}`">
    <slot />
  </div>
</template>

<script setup lang="ts">
interface Props {
  align?: 'start' | 'end'
}

withDefaults(defineProps<Props>(), {
  align: 'start',
})
</script>

<style scoped>
.msg-name {
  font-size: var(--body-sm-font-size);
  font-weight: 500;
  color: var(--text-secondary);
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
}

.msg-name.align-start {
  justify-content: flex-start;
}

.msg-name.align-end {
  justify-content: flex-end;
}
</style>
