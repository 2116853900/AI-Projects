<template>
  <div class="drawer-icons" :class="{ hidden: expanded }">
    <slot />
  </div>
</template>

<script setup lang="ts">
interface Props {
  expanded?: boolean
}

withDefaults(defineProps<Props>(), {
  expanded: false,
})
</script>

<style scoped>
.drawer-icons {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-8) var(--spacer-4);
  flex: 1;
}

.drawer-icons.hidden {
  display: none;
}
</style>
