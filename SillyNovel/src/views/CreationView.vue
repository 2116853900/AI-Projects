<template>
  <div class="main-body">
    <!-- 左侧：控制面板（所有模式共享） -->
    <ControlPanel />

    <!-- 右侧：模式标签页 + 核心输入区域 -->
    <div class="panel-right">
      <n-tabs
        :value="store.currentMode"
        type="line"
        size="small"
        class="mode-tabs"
        @update:value="onTabChange"
      >
        <n-tab-pane name="writing" tab="写作">
          <WritingPanel />
        </n-tab-pane>
        <n-tab-pane name="continue" tab="续写">
          <ContinuePanel />
        </n-tab-pane>
        <n-tab-pane name="rewrite" tab="仿写">
          <RewritePanel />
        </n-tab-pane>
      </n-tabs>
    </div>
  </div>
</template>

<script setup lang="ts">
import { NTabs, NTabPane } from 'naive-ui'
import { useCreationStore, type CreationMode } from '@/stores/creation'
import ControlPanel from './creation/ControlPanel.vue'
import WritingPanel from './creation/WritingPanel.vue'
import ContinuePanel from './creation/ContinuePanel.vue'
import RewritePanel from './creation/RewritePanel.vue'

const store = useCreationStore()

// 标签页切换时调用 store.setMode
function onTabChange(name: string | number) {
  store.setMode(name as CreationMode)
}
</script>

<style scoped>
.main-body {
  display: grid;
  grid-template-columns: 30% 1fr;
  height: 100%;
  overflow: hidden;
}

/* ===== 右侧面板 ===== */
.panel-right {
  display: flex;
  flex-direction: column;
  background: var(--bg-base-default);
  overflow: hidden;
}

/* ===== 模式标签页 ===== */
.mode-tabs {
  display: flex;
  flex-direction: column;
  height: 100%;
}

/* n-tabs 内部填充与对齐 */
.mode-tabs :deep(.n-tabs-nav) {
  padding: var(--spacer-8) var(--spacer-16) 0;
  border-bottom: 1px solid var(--border-neutral-l1);
  flex-shrink: 0;
}

.mode-tabs :deep(.n-tabs-tab) {
  font-size: var(--body-base-font-size);
  font-weight: 500;
}

.mode-tabs :deep(.n-tabs-content) {
  flex: 1;
  overflow: hidden;
}

.mode-tabs :deep(.n-tab-pane) {
  height: 100%;
  overflow-y: auto;
}

/* ===== 2K 分辨率字号适配 ===== */
@media (min-width: 1920px) and (min-resolution: 1.5dppx) {
  .mode-tabs :deep(.n-tabs-tab) {
    font-size: var(--body-base-strong-font-size);
  }
}
</style>
