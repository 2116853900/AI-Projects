<template>
  <div class="msg-action" :class="`align-${align}`">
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
.msg-action {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
  margin-top: var(--spacer-4);
}

.msg-action.align-start {
  justify-content: flex-start;
}

.msg-action.align-end {
  justify-content: flex-end;
}
</style>
