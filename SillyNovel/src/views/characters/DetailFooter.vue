<template>
  <div class="detail-footer">
    <template v-if="isEditing">
      <button
        class="btn btn-primary"
        type="button"
        :disabled="isSaving"
        @click="$emit('save')"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M3 13V3l10 10" />
        </svg>
        保存
      </button>
      <button
        class="btn btn-outline"
        type="button"
        @click="$emit('cancel')"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M3 3l10 10M13 3L3 13" />
        </svg>
        取消
      </button>
    </template>
    <template v-else>
      <button
        class="btn btn-primary"
        type="button"
        :disabled="isSaving"
        @click="$emit('save')"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M3 13V3l10 10" />
        </svg>
        保存修改
      </button>
      <button
        class="btn btn-outline"
        type="button"
        @click="$emit('export')"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M6 3v10M3 8h6" />
          <path d="M10 3l3 5-3 5" />
        </svg>
        导出JSON
      </button>
      <button
        class="btn btn-outline"
        type="button"
        @click="$emit('generate-worldbook')"
      >
        <svg
          width="12"
          height="12"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          stroke-width="1.2"
          aria-hidden="true"
        >
          <rect x="1" y="1" width="14" height="14" rx="2" />
          <path
            d="M4 5h8M4 8h8M4 11h5"
            stroke-width="1"
            stroke-linecap="round"
          />
        </svg>
        生成世界书条目
      </button>
    </template>
  </div>
</template>

<script setup lang="ts">
interface Props {
  isEditing?: boolean
  isSaving?: boolean
}

withDefaults(defineProps<Props>(), {
  isEditing: false,
  isSaving: false,
})

defineEmits<{
  save: []
  cancel: []
  export: []
  'generate-worldbook': []
}>()
</script>

<style scoped>
.detail-footer {
  padding: var(--spacer-8) var(--spacer-16);
  border-top: 1px solid var(--border-neutral-l1);
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
  background: var(--bg-base-default);
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: var(--spacer-4);
  padding: var(--spacer-4) var(--spacer-8);
  border-radius: var(--radius-4);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  cursor: pointer;
  border: none;
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out), box-shadow var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
  white-space: nowrap;
}

.btn:hover {
  transform: translateY(var(--button-hover-lift));
}

.btn:disabled {
  cursor: not-allowed;
  opacity: 0.6;
  transform: none;
}

.btn svg {
  flex-shrink: 0;
}

.btn-primary {
  background: var(--bg-brand);
  color: var(--text-onbrand);
}

.btn-primary:hover {
  background: var(--bg-brand-hover);
}

.btn-outline {
  background: none;
  border: 1px solid var(--border-neutral-l2);
  color: var(--text-default);
}

.btn-outline:hover {
  border-color: var(--border-neutral-l3);
  background: var(--bg-overlay-l2);
}
</style>
