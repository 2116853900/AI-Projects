<template>
  <div class="char-card-desc" :class="{ limited: limited }">
    <slot />
  </div>
</template>

<script setup lang="ts">
interface Props {
  limited?: boolean
}

withDefaults(defineProps<Props>(), {
  limited: false,
})
</script>

<style scoped>
.char-card-desc {
  font-size: var(--body-sm-font-size);
  color: var(--text-tertiary);
  margin-top: var(--spacer-4);
  line-height: 16px;
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.char-card-desc.limited {
  -webkit-line-clamp: 1;
}
</style>
