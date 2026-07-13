<template>
  <div class="stat-value" :class="{ brand: brand }">
    <slot />
  </div>
</template>

<script setup lang="ts">
interface Props {
  brand?: boolean
}

withDefaults(defineProps<Props>(), {
  brand: false,
})
</script>

<style scoped>
.stat-value {
  font-size: var(--heading-md-font-size);
  font-weight: 700;
  color: var(--text-default);
  line-height: 28px;
}

.stat-value.brand {
  color: var(--text-brand);
}
</style>
