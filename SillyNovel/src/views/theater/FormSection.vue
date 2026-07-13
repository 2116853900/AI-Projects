<template>
  <div class="form-section" :class="{ compact: compact }">
    <slot />
  </div>
</template>

<script setup lang="ts">
interface Props {
  compact?: boolean
}

withDefaults(defineProps<Props>(), {
  compact: false,
})
</script>

<style scoped>
.form-section {
  padding: 0 var(--spacer-12) var(--spacer-12);
}

.form-section.compact {
  padding-bottom: var(--spacer-8);
}
</style>
