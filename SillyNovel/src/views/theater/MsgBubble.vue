<template>
  <div class="msg-bubble-wrapper" :class="variant">
    <div class="msg-bubble">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
interface Props {
  variant?: 'author' | 'character' | 'plain' | 'narration'
}

withDefaults(defineProps<Props>(), {
  variant: 'plain',
})
</script>

<style scoped>
.msg-bubble {
  padding: var(--spacer-8) var(--spacer-12);
  border-radius: var(--radius-8);
  font-size: var(--body-base-font-size);
  line-height: 20px;
  color: var(--text-default);
  font-family: inherit;
  border: 1px solid transparent;
  background: transparent;
}

/* Author bubble: gray background */
.msg-bubble-wrapper.author .msg-bubble {
  background: var(--bg-overlay-l3);
  border: 1px solid var(--border-neutral-l1);
  border-top-left-radius: var(--radius-4);
}

/* Character bubble: secondary background + serif font */
.msg-bubble-wrapper.character .msg-bubble {
  background: var(--bg-base-secondary);
  border: 1px solid var(--border-neutral-l1);
  border-top-right-radius: var(--radius-4);
  font-family: var(--font-family-serif);
  font-size: var(--body-base-font-size);
}

/* Plain variant (used inside TimelineContent where char-class border is set via parent) */
.msg-bubble-wrapper.plain .msg-bubble {
  background: var(--bg-base-secondary);
  border: 1px solid var(--border-neutral-l1);
  border-top-right-radius: var(--radius-4);
  font-family: var(--font-family-serif);
  font-size: var(--body-base-font-size);
}

/* E11: Narration bubble — 透明背景、斜体,作为旁白段落 */
.msg-bubble-wrapper.narration .msg-bubble {
  background: transparent;
  border: none;
  font-style: italic;
  color: var(--text-secondary);
}
</style>
