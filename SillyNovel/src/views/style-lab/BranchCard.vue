<template>
  <div class="branch-card">
    <div class="branch-main">
      <span class="branch-id">{{ id }}</span>
      <span class="branch-preview">{{ preview }}</span>
    </div>
    <div class="branch-meta">
      <span class="branch-match">{{ match }}</span>
      <button type="button" class="branch-btn adopt" @click="$emit('adopt')">采用</button>
    </div>
  </div>
</template>

<script setup lang="ts">
interface Props {
  id: string
  preview: string
  match: string
}

defineProps<Props>()

defineEmits<{
  adopt: []
}>()
</script>

<style scoped>
.branch-card {
  background: var(--bg-overlay-l1);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-4);
  padding: var(--spacer-6) var(--spacer-8);
  opacity: 0;
  animation: fade-in-up var(--animation-enter-duration) var(--ease-out) forwards;
  transition: background var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
}

.branch-card:nth-child(1) { animation-delay: 0ms; }
.branch-card:nth-child(2) { animation-delay: calc(var(--animation-stagger-step) * 1); }
.branch-card:nth-child(3) { animation-delay: calc(var(--animation-stagger-step) * 2); }
.branch-card:nth-child(4) { animation-delay: calc(var(--animation-stagger-step) * 3); }
.branch-card:nth-child(5) { animation-delay: calc(var(--animation-stagger-step) * 4); }
.branch-card:nth-child(6) { animation-delay: calc(var(--animation-stagger-step) * 5); }
.branch-card:nth-child(7) { animation-delay: calc(var(--animation-stagger-step) * 6); }
.branch-card:nth-child(8) { animation-delay: calc(var(--animation-stagger-step) * 7); }

.branch-card:hover {
  background: var(--bg-overlay-l2);
  border-color: var(--border-neutral-l2);
  transform: translateY(var(--button-hover-lift));
}

.branch-main {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
  margin-bottom: var(--spacer-2);
}

.branch-id {
  font-family: var(--font-family-mono);
  font-size: var(--body-xs-font-size);
  font-weight: 600;
  line-height: var(--body-xs-line-height);
  color: var(--text-tertiary);
  flex-shrink: 0;
  width: 16px;
}

.branch-preview {
  font-family: var(--font-family-serif);
  font-size: var(--body-xs-font-size);
  font-weight: 400;
  line-height: 14px;
  color: var(--text-tertiary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}

.branch-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.branch-match {
  font-family: var(--font-family-mono);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  line-height: var(--body-xs-line-height);
  color: var(--accent-teal);
}

.branch-btn {
  font-family: var(--font-family-default);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  line-height: var(--body-xs-line-height);
  padding: var(--spacer-2) var(--spacer-6);
  border-radius: var(--radius-4);
  transition: background var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
  color: var(--text-brand);
  border: 1px solid var(--border-brand);
  background: transparent;
  flex-shrink: 0;
  cursor: pointer;
}

.branch-btn.adopt:hover {
  background: var(--bg-brand-popup);
  transform: translateY(var(--button-hover-lift));
}
</style>
