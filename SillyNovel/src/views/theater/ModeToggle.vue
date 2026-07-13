<template>
  <div class="mode-toggle" @click="$emit('click')">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Mode toggle container
defineEmits<{
  click: []
}>()
</script>

<style scoped>
.mode-toggle {
  margin-top: var(--spacer-4);
}
</style>
