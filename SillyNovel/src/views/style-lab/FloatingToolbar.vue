<template>
  <div class="floating-toolbar">
    <FtBtn variant="primary">
      <template #icon>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M5 12h14" />
          <path d="M12 5l7 7-7 7" />
        </svg>
      </template>
      <span>续写</span>
    </FtBtn>
    <FtBtn variant="outline">
      <template #icon>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z" />
        </svg>
      </template>
      <span>仿写</span>
    </FtBtn>
    <FtBtn variant="outline">
      <template #icon>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="1" />
          <circle cx="19" cy="12" r="1" />
          <circle cx="5" cy="12" r="1" />
        </svg>
      </template>
      <span>分支探索</span>
    </FtBtn>
    <div class="ft-sep"></div>
    <FtBtn variant="ghost" title="更多">
      <template #icon>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="1" />
          <circle cx="12" cy="5" r="1" />
          <circle cx="12" cy="19" r="1" />
        </svg>
      </template>
    </FtBtn>
  </div>
</template>

<script setup lang="ts">
import FtBtn from './FtBtn.vue'
</script>

<style scoped>
.floating-toolbar {
  position: absolute;
  top: 40px;
  left: 160px;
  display: flex;
  gap: var(--spacer-2);
  align-items: center;
  background: var(--bg-menu);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-8);
  padding: var(--spacer-4) var(--spacer-4);
  box-shadow: 0 4px 16px var(--border-neutral-l3);
  z-index: 10;
}

.floating-toolbar::after {
  content: '';
  position: absolute;
  bottom: -5px;
  left: 40px;
  width: 10px;
  height: 10px;
  background: var(--bg-menu);
  border-right: 1px solid var(--border-neutral-l2);
  border-bottom: 1px solid var(--border-neutral-l2);
  transform: rotate(45deg);
}

.ft-sep {
  width: 1px;
  height: 16px;
  background: var(--border-neutral-l2);
  margin: 0 2px;
  flex-shrink: 0;
}
</style>
