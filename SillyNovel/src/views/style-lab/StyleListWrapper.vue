<template>
  <div class="style-list-wrapper">
    <PanelSectionHeader title="风格角色">
      <template #actions>
        <BtnNewStyle />
      </template>
    </PanelSectionHeader>
    <!-- D14: 风格卡搜索输入框,实时过滤风格卡列表(按 name/description/sampleText 匹配) -->
    <div class="style-search">
      <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
        <circle cx="11" cy="11" r="8" />
        <path d="m21 21-4.35-4.35" />
      </svg>
      <input
        v-model="searchKeyword"
        type="text"
        placeholder="搜索风格卡..."
        class="search-input"
      />
    </div>
    <div class="style-list">
      <StyleCard
        v-for="style in computedStyles"
        :key="style.name"
        :name="style.name"
        :excerpt="style.excerpt"
        :active="style.active"
        @click="activeName = style.name"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch, nextTick, getCurrentInstance, ref } from 'vue'
import { useMessage } from 'naive-ui'
import PanelSectionHeader from './PanelSectionHeader.vue'
import BtnNewStyle from './BtnNewStyle.vue'
import StyleCard from './StyleCard.vue'
import { useStyleStore } from '@/stores/style'
import { useWritingStore } from '@/stores/writing'

// 风格卡 store（读取列表、切换当前选中）
const styleStore = useStyleStore()
// 写作 store（读取当前项目 ID,用于导入时指定 projectId）
const writingStore = useWritingStore()
// naive-ui 消息提示(用于导入/导出成功/失败反馈)
const message = useMessage()
// 当前组件实例(用于 onMounted 中访问根 DOM 节点)
const instance = getCurrentInstance()

/**
 * activeName 作为 computed get/set 与 store 同步：
 * - get: 返回当前选中风格卡的 name（供模板 active 比较使用）
 * - set: 模板 @click="activeName = style.name" 触发，按 name 查找并设置 currentStyleId
 *
 * 由于模板不可修改，activeName 必须保持 string 语义（用 name 而非 id），
 * 内部通过 name → id 映射完成 store 状态同步。
 */
const activeName = computed<string>({
  get: () => styleStore.currentStyle?.name || '',
  set: (name: string) => {
    const card = styleStore.styleCards.find(c => c.name === name)
    if (card) {
      // SYNC-0003: 通过 store action 设置 currentStyleId，避免组件直接赋值 store state
      styleStore.setCurrentStyleId(card.id)
    }
  },
})

/**
 * D14: searchKeyword 作为本地 ref,通过 300ms 防抖写回 store.searchQuery
 * - Task 75: 添加 300ms 防抖,避免每次按键都触发 computedStyles 重新计算
 * - 初始化时从 store 读取当前值,保持双向同步
 */
const searchKeyword = ref(styleStore.searchQuery)
let searchDebounceTimer: number | undefined
watch(searchKeyword, (val: string) => {
  window.clearTimeout(searchDebounceTimer)
  searchDebounceTimer = window.setTimeout(() => {
    styleStore.searchQuery = val
  }, 300)
})

/**
 * computedStyles: 将 store 中的 StyleCard 映射为模板所需的 { name, excerpt, active } 结构
 * - excerpt 优先使用 description，为空时取 sampleText 前 30 字作为预览
 * - D14: 按 searchQuery 过滤(匹配 name/description/sampleText,大小写不敏感)
 */
const computedStyles = computed(() => {
  const q = styleStore.searchQuery.trim().toLowerCase()
  return styleStore.styleCards
    .filter(s => {
      if (!q) return true
      // 按 name/description/sampleText 匹配搜索关键字
      return (
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.sampleText.toLowerCase().includes(q)
      )
    })
    .map(s => ({
      name: s.name,
      excerpt: s.description || s.sampleText.slice(0, 30) || '（暂无示例文本）',
      active: s.name === activeName.value,
    }))
})

/**
 * D12: 导入风格卡
 * 点击后弹出文件选择对话框,选择 JSON 文件后调用 style.import IPC 导入
 */
async function handleImport() {
  try {
    // 弹出文件选择对话框(使用现有的 dialog.showOpenDialog IPC)
    const result = await window.silly.dialog.showOpenDialog({
      title: '导入风格卡',
      filters: [{ name: 'JSON 文件', extensions: ['json'] }],
      properties: ['openFile'],
    })
    if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
      return
    }
    const filePath = result.filePaths[0]
    // 调用 IPC 导入风格卡(传入当前项目 ID)
    const importResult = await window.silly.style.import(filePath, writingStore.currentProjectId)
    if (!importResult.success) {
      message.error('导入失败: ' + (importResult.error || '未知错误'))
      return
    }
    message.success('风格卡导入成功')
    // 刷新风格卡列表
    await styleStore.loadStyleCards()
  } catch (err) {
    message.error('导入风格卡失败: ' + (err instanceof Error ? err.message : String(err)))
  }
}

/**
 * D13: 导出风格卡
 * @param styleId 风格卡 ID
 * @param styleName 风格卡名称(用于默认文件名)
 */
async function handleExport(styleId: string, styleName: string) {
  try {
    // 弹出保存对话框(使用现有的 dialog.showSaveDialog IPC)
    const result = await window.silly.dialog.showSaveDialog({
      title: '导出风格卡',
      defaultPath: `${styleName}-${Date.now()}.json`,
      filters: [{ name: 'JSON 文件', extensions: ['json'] }],
    })
    if (result.canceled || !result.filePath) {
      return
    }
    // 调用 IPC 导出风格卡
    const exportResult = await window.silly.style.export(styleId, result.filePath)
    if (!exportResult.success) {
      message.error('导出失败: ' + (exportResult.error || '未知错误'))
      return
    }
    message.success('风格卡已导出到: ' + result.filePath)
  } catch (err) {
    message.error('导出风格卡失败: ' + (err instanceof Error ? err.message : String(err)))
  }
}

// 使用 AbortController 统一管理原生 DOM 监听器
// addExportButtons 被 watch 反复调用,每次调用都绑定同一个 signal,abort() 时统一移除
const abortController = new AbortController()

/**
 * D13: 为每张风格卡添加导出按钮(通过 DOM 操作,不修改模板)
 * 遍历 .style-card 元素,在删除按钮左侧添加导出按钮
 */
function addExportButtons() {
  // 使用 nextTick 确保 DOM 更新完成后再查询
  nextTick(() => {
    const rootEl = instance?.proxy?.$el as HTMLElement | undefined
    if (!rootEl) return
    const cardEls = rootEl.querySelectorAll<HTMLElement>('.style-card')
    cardEls.forEach((cardEl) => {
      // 检查是否已有导出按钮(避免重复添加)
      if (cardEl.querySelector('.style-card-export')) return
      // 通过 .style-card-name 文本找到对应的风格卡 ID
      const nameEl = cardEl.querySelector<HTMLElement>('.style-card-name')
      const name = nameEl?.textContent || ''
      const styleCard = styleStore.styleCards.find(c => c.name === name)
      if (!styleCard) return

      // 创建导出按钮(放在删除按钮左侧,删除按钮位于 right:4px)
      const exportBtn = document.createElement('button')
      exportBtn.type = 'button'
      exportBtn.className = 'style-card-export'
      exportBtn.title = '导出该风格卡'
      // 下载箭头图标
      exportBtn.innerHTML = '<svg width="10" height="10" viewBox="0 0 12 12" fill="none"><path d="M6 1v7M3 5l3 3 3-3M2 10h8" stroke="currentColor" stroke-width="1" stroke-linecap="round" stroke-linejoin="round"/></svg>'
      // 使用 design tokens 设置内联样式(与删除按钮风格一致,位置在其左侧)
      exportBtn.style.cssText = [
        'position: absolute',
        'top: 4px',
        'right: 26px',
        'width: 18px',
        'height: 18px',
        'display: flex',
        'align-items: center',
        'justify-content: center',
        'background: var(--bg-base-default)',
        'border: 1px solid var(--border-neutral-l1)',
        'border-radius: var(--radius-4)',
        'color: var(--text-secondary)',
        'cursor: pointer',
        'padding: 0',
        'opacity: 0',
        'transition: opacity var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out), background var(--duration-fast) var(--ease-out)',
        'z-index: 1',
      ].join(';')

      // hover 时显示导出按钮(与删除按钮同步显示)
      cardEl.addEventListener('mouseenter', () => { exportBtn.style.opacity = '1' }, { signal: abortController.signal })
      cardEl.addEventListener('mouseleave', () => { exportBtn.style.opacity = '0' }, { signal: abortController.signal })
      // 导出按钮自身的 hover 效果(变为品牌色)
      exportBtn.addEventListener('mouseenter', () => {
        exportBtn.style.color = 'var(--text-brand)'
        exportBtn.style.background = 'var(--bg-overlay-l3)'
      }, { signal: abortController.signal })
      exportBtn.addEventListener('mouseleave', () => {
        exportBtn.style.color = 'var(--text-secondary)'
        exportBtn.style.background = 'var(--bg-base-default)'
      }, { signal: abortController.signal })
      // 点击导出:阻止冒泡(避免触发风格卡 @click 选中),调用导出逻辑
      exportBtn.addEventListener('click', (e) => {
        e.stopPropagation()
        void handleExport(styleCard.id, styleCard.name)
      }, { signal: abortController.signal })

      cardEl.appendChild(exportBtn)
    })
  })
}

/**
 * D12/D13: onMounted 中通过 DOM 操作新增导入按钮和导出按钮
 * 约束:不修改现有模板结构和 CSS 样式,仅通过 DOM 操作新增元素
 */
onMounted(() => {
  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) return

  // ===== D12: 在 PanelSectionHeader 中添加"导入"按钮(位于"新建"按钮旁) =====
  const headerEl = rootEl.querySelector<HTMLElement>('.panel-section-header')
  const newBtn = rootEl.querySelector<HTMLElement>('.btn-new-style')
  if (headerEl) {
    const importBtn = document.createElement('button')
    importBtn.type = 'button'
    importBtn.className = 'btn-import-style'
    importBtn.title = '从 JSON 文件导入风格卡'
    // 导入图标(上传箭头)+ 文字
    importBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg><span>导入</span>'
    // 样式与 .btn-new-style 保持一致(内联样式,因不修改 <style scoped>)
    importBtn.style.cssText = [
      'display: flex',
      'align-items: center',
      'gap: var(--spacer-4)',
      'font-family: var(--font-family-default)',
      'font-size: var(--body-xs-font-size)',
      'font-weight: 500',
      'line-height: var(--body-xs-line-height)',
      'color: var(--text-brand)',
      'padding: var(--spacer-4) var(--spacer-8)',
      'border: 1px solid var(--border-brand)',
      'border-radius: var(--radius-4)',
      'background: transparent',
      'cursor: pointer',
      'transition: background 0.15s ease, border-color 0.15s ease',
      'margin-left: var(--spacer-4)',
    ].join(';')
    // 设置 SVG 尺寸
    const svg = importBtn.querySelector('svg')
    if (svg) {
      svg.setAttribute('width', '12')
      svg.setAttribute('height', '12')
      svg.style.flexShrink = '0'
    }
    // hover 效果(与 .btn-new-style 一致)
    importBtn.addEventListener('mouseenter', () => {
      importBtn.style.background = 'var(--bg-brand-popup)'
    }, { signal: abortController.signal })
    importBtn.addEventListener('mouseleave', () => {
      importBtn.style.background = 'transparent'
    }, { signal: abortController.signal })
    // 点击触发导入
    importBtn.addEventListener('click', () => {
      void handleImport()
    }, { signal: abortController.signal })
    // 将"新建"按钮推到右侧(通过 margin-left:auto),导入按钮紧随其后
    if (newBtn) {
      newBtn.style.marginLeft = 'auto'
    }
    headerEl.appendChild(importBtn)
  }

  // ===== D13: 为现有风格卡添加导出按钮 =====
  addExportButtons()
})

// D13: 监听风格卡列表变化(搜索过滤、导入、删除等),为新增卡片添加导出按钮
watch(computedStyles, () => {
  addExportButtons()
})

onUnmounted(() => {
  abortController.abort()
  // Task 75: 清理搜索防抖定时器
  window.clearTimeout(searchDebounceTimer)
})
</script>

<style scoped>
.style-list-wrapper {
  display: flex;
  flex-direction: column;
  border-bottom: 1px solid var(--border-neutral-l1);
  flex-shrink: 0;
  max-height: 45%;
}

/* D14: 搜索输入框样式 */
.style-search {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
  margin: 0 var(--spacer-8) var(--spacer-8);
  padding: var(--spacer-4) var(--spacer-8);
  background: var(--bg-overlay-l1);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-4);
  transition: border-color var(--duration-fast) var(--ease-out);
}

.style-search:focus-within {
  border-color: var(--border-neutral-l2);
}

.search-icon {
  width: 14px;
  height: 14px;
  color: var(--text-tertiary);
  flex-shrink: 0;
}

.search-input {
  flex: 1;
  width: 100%;
  border: none;
  outline: none;
  background: none;
  font-size: var(--body-sm-font-size);
  color: var(--text-default);
  font-family: var(--font-family-default);
}

.search-input::placeholder {
  color: var(--text-tertiary);
}

.style-list {
  flex: 1;
  overflow-y: auto;
  padding: 0 var(--spacer-8) var(--spacer-8);
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
}

.style-list::-webkit-scrollbar {
  width: 5px;
}

.style-list::-webkit-scrollbar-thumb {
  background: transparent;
  border-radius: var(--radius-full);
}

.style-list:hover::-webkit-scrollbar-thumb {
  background: var(--border-neutral-l2);
}
</style>
