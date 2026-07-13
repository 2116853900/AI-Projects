<template>
  <div class="msg-row" :class="[variant, charClass]">
    <slot />
  </div>
</template>

<script setup lang="ts">
interface Props {
  variant?: 'author' | 'character'
  charClass?: '' | 'char-linwq' | 'char-chenmo' | 'char-suqing'
}

withDefaults(defineProps<Props>(), {
  variant: 'author',
  charClass: '',
})
</script>

<style scoped>
.msg-row {
  display: flex;
  gap: var(--spacer-8);
  max-width: 85%;
}

.msg-row.author {
  align-self: flex-start;
}

.msg-row.character {
  align-self: flex-end;
  flex-direction: row-reverse;
}

/* ===== Character-colored dialogue borders (3px left) via class modifier ===== */
/* Applied to .msg-bubble which is rendered by child MsgBubble component */
.msg-row.char-linwq :deep(.msg-bubble) {
  border-left: 3px solid var(--accent-blue);
}

.msg-row.char-chenmo :deep(.msg-bubble) {
  border-left: 3px solid var(--accent-teal);
}

.msg-row.char-suqing :deep(.msg-bubble) {
  border-left: 3px solid var(--accent-violet);
}
</style>
