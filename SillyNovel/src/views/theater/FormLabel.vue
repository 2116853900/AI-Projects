<template>
  <label class="form-label">
    <slot />
  </label>
</template>

<script setup lang="ts">
// Form label
</script>

<style scoped>
.form-label {
  display: block;
  font-size: var(--body-sm-font-size);
  font-weight: 500;
  color: var(--text-secondary);
  margin-bottom: var(--spacer-4);
}
</style>
