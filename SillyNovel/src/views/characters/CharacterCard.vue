<template>
  <div
    class="character-card"
    :class="{ selected: selected }"
    tabindex="0"
    role="button"
    :aria-label="`角色卡：${name}，按回车或空格复制角色占位符到剪贴板`"
  >
    <div class="card-hover-actions">
      <button
        class="card-action-btn"
        type="button"
        title="编辑"
        @click="$emit('edit')"
      >
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path
            d="M8.5 1.5l2 2-7 7H1.5v-2l7-7z"
            stroke="currentColor"
            stroke-width="1"
          />
        </svg>
      </button>
      <button
        class="card-action-btn"
        type="button"
        title="复制"
        @click="$emit('duplicate')"
      >
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <rect
            x="4"
            y="4"
            width="7"
            height="7"
            rx="1"
            stroke="currentColor"
            stroke-width="1"
          />
          <path
            d="M8 4V2.5A1.5 1.5 0 006.5 1h-4A1.5 1.5 0 001 2.5v4A1.5 1.5 0 002.5 8H4"
            stroke="currentColor"
            stroke-width="1"
          />
        </svg>
      </button>
      <button
        class="card-action-btn danger"
        type="button"
        title="删除"
        @click="$emit('delete')"
      >
        <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path
            d="M2 3h8M5 3V2h2v1M3 3l.5 7h5L9 3"
            stroke="currentColor"
            stroke-width="1"
            stroke-linecap="round"
          />
        </svg>
      </button>
    </div>
    <div class="card-top">
      <div class="card-avatar" :class="role">{{ avatarText }}</div>
      <div class="card-info">
        <div class="card-name">{{ name }}</div>
        <span class="role-chip" :class="`role-${role}`">{{ roleLabel }}</span>
      </div>
    </div>
    <div class="card-keywords">
      <span v-for="kw in keywords" :key="kw" class="keyword-tag">{{ kw }}</span>
    </div>
    <div class="card-status-row">
      <span v-if="tags.includes('distilled')" class="card-tag tag-distilled"
        >已蒸馏</span
      >
      <span v-if="tags.includes('worldbook')" class="card-tag tag-worldbook"
        >有世界书条目</span
      >
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, getCurrentInstance } from 'vue'

type Role = 'protagonist' | 'supporting' | 'antagonist' | 'group'
type TagKind = 'distilled' | 'worldbook'

interface Props {
  // §7 阶段 4 任务 7:角色卡拖入正文入口,需 id 构造 {{char:ID}} 占位符
  id: string
  name: string
  avatarText: string
  role: Role
  keywords: string[]
  tags: TagKind[]
  selected?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  selected: false,
})

const emit = defineEmits<{
  edit: []
  duplicate: []
  delete: []
}>()

const roleLabel = computed(() => {
  switch (props.role) {
    case 'protagonist':
      return '主角'
    case 'supporting':
      return '配角'
    case 'antagonist':
      return '反派'
    case 'group':
      return '群体'
    default:
      return ''
  }
})

// 在 setup 顶层捕获实例
const instance = getCurrentInstance()

// 使用 AbortController 统一管理原生 DOM 监听器
const abortController = new AbortController()

onMounted(() => {
  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) return
  // 整卡点击选中：通过原生 DOM 监听器给卡片根 div 绑定 click 事件
  rootEl.addEventListener('click', (e: MouseEvent) => {
    // 忽略来自操作按钮（编辑/复制/删除）的点击，避免重复触发 edit
    const target = e.target as HTMLElement
    if (target.closest('.card-action-btn')) return
    emit('edit')
  }, { signal: abortController.signal })
  // §7 阶段 4 任务 7:角色卡拖入正文入口
  // 设置 draggable=true,dragstart 时写入角色 id 与 name 到 dataTransfer
  // EditorSurface 监听 dragover/drop 接收并在光标位置插入 {{char:ID}} 占位符
  rootEl.draggable = true
  rootEl.addEventListener('dragstart', (e: DragEvent) => {
    if (!e.dataTransfer) return
    // 忽略来自操作按钮的拖拽(按钮无 draggable,事件源仍为卡片,但保留点击优先)
    const target = e.target as HTMLElement
    if (target.closest('.card-action-btn')) {
      e.preventDefault()
      return
    }
    const payload = JSON.stringify({ id: props.id, name: props.name })
    e.dataTransfer.setData('application/x-character', payload)
    e.dataTransfer.effectAllowed = 'copy'
  }, { signal: abortController.signal })

  // Task 66: 键盘替代方案 - Enter/Space 复制 {{char:ID}} 占位符到剪贴板
  // 为无法使用拖拽的用户(键盘导航/辅助技术)提供等价操作
  rootEl.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      // 忽略来自操作按钮的键盘事件,避免冲突
      const target = e.target as HTMLElement
      if (target.closest('.card-action-btn')) return
      e.preventDefault()
      const placeholder = `{{char:${props.id}}}`
      try {
        navigator.clipboard.writeText(placeholder)
        emit('edit')
      } catch {
        // clipboard API 不可用时静默降级到 edit 事件
        emit('edit')
      }
    }
  }, { signal: abortController.signal })
})

onUnmounted(() => {
  abortController.abort()
})
</script>

<style scoped>
.character-card {
  background: var(--bg-base-tertiary);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-6);
  /* --spacer-10 未在 tokens 中定义，等价于 spacer-8 + spacer-4/2 = 10px */
  padding: calc(var(--spacer-8) + var(--spacer-4) / 2) var(--spacer-12);
  cursor: pointer;
  position: relative;
  min-height: 0;
  opacity: 0;
  animation: fade-in-up var(--animation-enter-duration) var(--ease-out) forwards;
  transition: border-color var(--duration-normal) var(--ease-out), background var(--duration-normal) var(--ease-out), box-shadow var(--duration-normal) var(--ease-out), transform var(--duration-normal) var(--ease-out);
}

.character-card:nth-child(1) { animation-delay: 0ms; }
.character-card:nth-child(2) { animation-delay: calc(var(--animation-stagger-step) * 1); }
.character-card:nth-child(3) { animation-delay: calc(var(--animation-stagger-step) * 2); }
.character-card:nth-child(4) { animation-delay: calc(var(--animation-stagger-step) * 3); }
.character-card:nth-child(5) { animation-delay: calc(var(--animation-stagger-step) * 4); }
.character-card:nth-child(6) { animation-delay: calc(var(--animation-stagger-step) * 5); }
.character-card:nth-child(7) { animation-delay: calc(var(--animation-stagger-step) * 6); }
.character-card:nth-child(8) { animation-delay: calc(var(--animation-stagger-step) * 7); }

.character-card:hover {
  border-color: var(--border-neutral-l2);
  background: var(--bg-overlay-l3);
  transform: translateY(var(--card-hover-lift));
  box-shadow: 0 4px 12px var(--border-neutral-l3);
}

.character-card.selected {
  border-color: var(--border-brand);
  border-left: 3px solid var(--bg-brand);
  background: var(--bg-overlay-l3);
}

/* Task 66: 键盘聚焦视觉反馈 */
.character-card:focus-visible {
  outline: 2px solid var(--bg-brand);
  outline-offset: 2px;
}

.card-top {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
  margin-bottom: var(--spacer-6);
}

.card-avatar {
  width: 32px;
  height: 32px;
  border-radius: var(--radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--heading-3xs-font-size);
  font-weight: 600;
  color: var(--text-onbrand);
  flex-shrink: 0;
}

.card-avatar.protagonist {
  background: var(--bg-brand);
}

.card-avatar.supporting {
  background: var(--status-primary-default);
}

.card-avatar.antagonist {
  background: var(--accent-violet);
}

.card-avatar.group {
  background: var(--accent-amber);
}

.card-info {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
}

.card-name {
  font-size: var(--body-md-strong-font-size);
  font-weight: 500;
  color: var(--text-default);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.role-chip {
  display: inline-block;
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  padding: 1px var(--spacer-6);
  border-radius: var(--radius-full);
  line-height: 14px;
  flex-shrink: 0;
}

.role-protagonist {
  background: color-mix(in srgb, var(--bg-brand) 15%, transparent);
  color: var(--accent-coral);
}

.role-supporting {
  background: var(--status-primary-surface-l1);
  color: var(--accent-blue);
}

.role-antagonist {
  background: color-mix(in srgb, var(--accent-violet) 15%, transparent);
  color: var(--accent-violet);
}

.role-group {
  background: color-mix(in srgb, var(--accent-amber) 15%, transparent);
  color: var(--accent-amber);
}

.card-keywords {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacer-4);
  margin-bottom: var(--spacer-6);
}

.keyword-tag {
  font-size: var(--body-xs-font-size);
  color: var(--text-secondary);
  background: var(--bg-overlay-l2);
  padding: 1px var(--spacer-6);
  border-radius: var(--radius-full);
  line-height: 14px;
  white-space: nowrap;
}

.card-status-row {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacer-4);
}

.card-tag {
  font-size: var(--font-size-wc-badge);
  padding: 0 var(--spacer-4);
  border-radius: var(--radius-full);
  line-height: 14px;
}

.tag-distilled {
  background: var(--status-success-surface-l1);
  color: var(--status-success-default);
}

.tag-worldbook {
  background: color-mix(in srgb, var(--accent-blue) 15%, transparent);
  color: var(--accent-blue);
}

.card-hover-actions {
  position: absolute;
  top: var(--spacer-6);
  right: var(--spacer-6);
  display: flex;
  /* --spacer-2 未在 tokens 中定义，等价于 spacer-4/2 = 2px */
  gap: calc(var(--spacer-4) / 2);
  opacity: 0;
  transition: opacity var(--duration-normal) var(--ease-out), transform var(--duration-normal) var(--ease-out);
  transform: translateY(-4px);
}

.character-card:hover .card-hover-actions {
  opacity: 1;
  transform: translateY(0);
}

.card-action-btn {
  background: var(--bg-base-default);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-4);
  padding: calc(var(--spacer-4) / 2) var(--spacer-4);
  color: var(--text-secondary);
  font-size: 0;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  transition: color var(--duration-fast) var(--ease-out), background var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out), transform var(--duration-fast) var(--ease-out);
}

.card-action-btn:hover {
  background: var(--bg-overlay-l3);
  color: var(--text-default);
  transform: scale(1.1) translateY(var(--button-hover-lift));
}

.card-action-btn.danger:hover {
  color: var(--status-error-default);
}
</style>
