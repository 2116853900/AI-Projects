<template>
  <div class="reaction-timeline">
    <slot />
  </div>
</template>

<script setup lang="ts">
// Reaction timeline container — has ::before vertical line
</script>

<style scoped>
.reaction-timeline {
  display: flex;
  flex-direction: column;
  align-self: flex-end;
  width: 85%;
  padding-left: var(--spacer-16);
  position: relative;
}

.reaction-timeline::before {
  content: '';
  position: absolute;
  left: 15px;
  top: 0;
  bottom: 16px;
  width: 1px;
  background: var(--border-neutral-l2);
}
</style>
