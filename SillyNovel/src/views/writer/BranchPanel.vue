<template>
  <!-- C15: 分支结果卡片展示区（仅在存在分支时渲染） -->
  <div v-if="store.branches.length > 0" class="context-section">
    <div class="context-section-title">分支结果</div>
    <div class="branch-list">
      <div
        v-for="(branch, idx) in store.branches"
        :key="branch.id"
        class="branch-item"
      >
        <div class="branch-item-header">
          <span class="branch-item-title">{{ branch.title }}</span>
          <!-- C16: 点击"采用"按钮调用 store.insertBranch 插入到编辑器正文 -->
          <button type="button" class="branch-adopt-btn" @click="handleAdopt(idx)">采用</button>
        </div>
        <div class="branch-item-preview">{{ previewContent(branch.content) }}</div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useMessage } from 'naive-ui'
import { useWritingStore } from '@/stores/writing'

// NaiveUI 离散消息 API（用于显示采用成功提示）
const message = useMessage()

// 写作 store（读取 branches 分支列表、调用 insertBranch 插入正文）
const store = useWritingStore()

/**
 * 截取分支内容前 100 字作为预览
 * 超过 100 字时追加省略号
 */
function previewContent(content: string): string {
  if (content.length <= 100) return content
  return content.slice(0, 100) + '...'
}

/**
 * 采用分支：调用 store.insertBranch 将分支内容插入编辑器正文末尾
 * 插入后该分支会从 branches 列表中移除（store 内部已处理）
 */
function handleAdopt(index: number) {
  store.insertBranch(index)
  message.success('已采用该分支并插入到正文末尾')
}
</script>

<style scoped>
.branch-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
}

/* 分支卡片：复用 ContextPanel 中 .wb-entry 的视觉风格 */
.branch-item {
  padding: var(--spacer-8) var(--spacer-10);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-4);
  border-left: var(--border-wb-entry) solid var(--border-neutral-l1);
  transition: background var(--duration-fast) var(--ease-out);
}

.branch-item:hover {
  background: var(--bg-overlay-l2);
}

.branch-item-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: var(--spacer-4);
}

.branch-item-title {
  font-size: var(--body-sm-strong-font-size);
  color: var(--text-default);
}

/* 采用按钮：复用 style-lab/BranchCard.vue 的 .branch-btn 视觉风格 */
.branch-adopt-btn {
  font-family: var(--font-family-default);
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  line-height: var(--body-xs-line-height);
  padding: var(--spacer-2) var(--spacer-6);
  border-radius: var(--radius-4);
  color: var(--text-brand);
  border: 1px solid var(--border-brand);
  background: transparent;
  flex-shrink: 0;
  cursor: pointer;
  transition: background var(--duration-fast) var(--ease-out);
}

.branch-adopt-btn:hover {
  background: var(--bg-brand-popup);
}

.branch-item-preview {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  line-height: var(--body-sm-line-height);
}
</style>
