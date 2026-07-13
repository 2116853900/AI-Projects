<template>
  <NaiveProvider>
    <div class="app-layout">
      <AppRail
        :active="currentRoute"
        @toggle-sidebar="sidebarVisible = !sidebarVisible"
        @toggle-context="contextVisible = !contextVisible"
      />
      <main class="app-content">
        <Transition name="route-fade" mode="out-in">
          <RouterView :sidebar-visible="sidebarVisible" :context-visible="contextVisible" />
        </Transition>
      </main>
      <AppStatusBar
        :variant="statusVariant"
        :items="statusItems"
        :progress="progress"
        :progress-text="progressText"
      />
    </div>
  </NaiveProvider>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter, RouterView } from 'vue-router'
import { createDiscreteApi, darkTheme, type GlobalThemeOverrides } from 'naive-ui'
import NaiveProvider from '@/providers/NaiveProvider.vue'
import AppRail from '@/components/AppRail.vue'
import AppStatusBar from '@/components/AppStatusBar.vue'
import { useWritingStore, getCrashRecoverySnapshot, clearCrashRecoverySnapshot } from '@/stores/writing'
import { useCharacterStore } from '@/stores/character'
import { useWorldbookStore } from '@/stores/worldbook'
import { useTheaterStore } from '@/stores/theater'
import { useSettingsStore } from '@/stores/settings'
// O-12: 全局错误报告工具初始化（注入 message API 供 store 中的 reportError 使用）
import { initErrorReport } from '@/utils/errorReport'
import type { Component } from 'vue'

const sidebarVisible = ref(true)
const contextVisible = ref(true)

interface StatusItem {
  type?: 'item' | 'separator'
  text?: string
  icon?: Component
  dot?: 'saved' | 'ai-active' | 'primary' | 'success' | 'alert' | 'error'
}

const route = useRoute()
const router = useRouter()

// 离散消息/对话框 API（用于快捷键操作反馈与全局搜索）
// 传入 darkTheme + themeOverrides，使离散 API 渲染的 message/dialog 与 NaiveProvider 主题一致
function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}

function buildThemeOverrides(): GlobalThemeOverrides {
  const brand = cssVar('--bg-brand') || '#B83B3B'
  return {
    common: {
      primaryColor: brand,
      primaryColorHover: cssVar('--bg-brand-hover'),
      primaryColorPressed: brand,
      primaryColorSuppl: brand,
      textColorBase: cssVar('--text-default'),
      textColor1: cssVar('--text-default'),
      textColor2: cssVar('--text-default'),
      textColor3: cssVar('--text-secondary'),
      textColorDisabled: cssVar('--text-disabled'),
      placeholderColor: cssVar('--text-tertiary'),
      placeholderColorDisabled: cssVar('--text-disabled'),
      iconColor: cssVar('--icon-default'),
      iconColorHover: cssVar('--icon-default-hover'),
      iconColorPressed: cssVar('--icon-default-active'),
      iconColorDisabled: cssVar('--icon-disabled'),
      borderColor: cssVar('--border-neutral-l2'),
      borderRadius: cssVar('--radius-sm'),
      borderRadiusSmall: cssVar('--radius-xs'),
      fontFamily: cssVar('--font-family-default'),
      fontFamilyMono: cssVar('--font-family-mono'),
    },
  }
}

const themeOverrides = buildThemeOverrides()
const { message, dialog } = createDiscreteApi(['message', 'dialog'], {
  configProviderProps: { theme: darkTheme, themeOverrides },
})

// O-12: 将 message API 注入 errorReport 工具，供各 store 中的 reportError 调用使用
initErrorReport(message)

// 各业务 store（状态栏与全局搜索读取真实数据）
const writingStore = useWritingStore()
const characterStore = useCharacterStore()
const worldbookStore = useWorldbookStore()
const theaterStore = useTheaterStore()
const settingsStore = useSettingsStore()

// 默认目标字数（用于写作进度计算）
const DEFAULT_TARGET_WORDS = 200000

const currentRoute = computed(() => route.name as string)

const statusVariant = computed<'default' | 'brand'>(() =>
  route.name === 'style-lab' ? 'brand' : 'default',
)

const statusItems = computed<StatusItem[]>(() => {
  switch (route.name) {
    case 'writer': {
      // 根据 isDirty/isGenerating 动态显示保存与 AI 状态
      const savedItem: StatusItem = writingStore.isDirty
        ? { text: '未保存', dot: 'alert' }
        : { text: '已保存', dot: 'saved' }
      const aiItem: StatusItem = writingStore.isGenerating
        ? { text: 'AI 生成中', dot: 'ai-active' }
        : { text: 'AI 待命', dot: 'ai-active' }
      const providerText = settingsStore.provider === 'anthropic' ? 'Anthropic' : 'OpenAI 兼容'
      return [
        savedItem,
        { type: 'separator' },
        aiItem,
        { type: 'separator' },
        { text: `模型: ${settingsStore.modelName}` },
        { type: 'separator' },
        { text: `提供商: ${providerText}` },
        { type: 'separator' },
        { text: 'UTF-8' },
        { type: 'separator' },
        { text: 'Markdown' },
      ]
    }
    case 'characters': {
      const chars = characterStore.characters
      // Task 113: 移除 any 注解,TypeScript 从 CharacterCard[] 自动推断 c 类型
      const protagonists = chars.filter(c => c.role === 'protagonist').length
      const supporting = chars.filter(c => c.role === 'supporting').length
      const antagonists = chars.filter(c => c.role === 'antagonist').length
      return [
        { text: `${chars.length} 个角色` },
        { type: 'separator' },
        { text: `主角 ${protagonists} / 配角 ${supporting} / 反派 ${antagonists}` },
      ]
    }
    case 'worldbook': {
      const entries = worldbookStore.entries
      // Task 113: 移除 any 注解,TypeScript 从 WorldbookEntry[] 自动推断 e 类型
      const p0 = entries.filter(e => e.priority === 'p0').length
      const p1 = entries.filter(e => e.priority === 'p1').length
      const p2 = entries.filter(e => e.priority === 'p2').length
      return [
        { text: '已保存', dot: 'saved' },
        { type: 'separator' },
        { text: `${entries.length} 条目` },
        { type: 'separator' },
        { text: `P0: ${p0} / P1: ${p1} / P2: ${p2}` },
      ]
    }
    case 'style-lab':
      return [
        { text: '风格实验室' },
        { type: 'separator' },
        { text: writingStore.isGenerating
            ? (writingStore.generationTotal > 0
                ? `AI: 生成中（${writingStore.generationProgress} / ${writingStore.generationTotal} 字）`
                : 'AI: 生成中')
            : 'AI: 就绪', dot: 'ai-active' },
        { type: 'separator' },
        { text: 'UTF-8' },
      ]
    case 'theater': {
      const msgCount = theaterStore.messages.length
      const charCount = theaterStore.activeCharacters.length
      return [
        { text: theaterStore.isGenerating ? '生成中' : '在线', dot: 'ai-active' },
        { type: 'separator' },
        { text: `${charCount} 个角色参与` },
        { type: 'separator' },
        { text: `${msgCount} 条消息` },
      ]
    }
    default:
      return [{ text: '就绪' }]
  }
})

const progress = computed(() => {
  if (route.name === 'writer') {
    if (DEFAULT_TARGET_WORDS <= 0) return 0
    return Math.min(100, Math.round((writingStore.wordCount / DEFAULT_TARGET_WORDS) * 100))
  }
  return 0
})

const progressText = computed(() => {
  if (route.name === 'writer') {
    return `${writingStore.wordCount.toLocaleString()} / ${DEFAULT_TARGET_WORDS.toLocaleString()} 字 (${progress.value}%)`
  }
  return ''
})

// ============================================================
// 全局快捷键 Ctrl+K/S/Enter/D
// ============================================================

// 全局搜索 overlay DOM 引用
let searchOverlay: HTMLDivElement | null = null
let searchInput: HTMLInputElement | null = null
let searchResultsEl: HTMLDivElement | null = null
let searchSeq = 0
let searchTimer: ReturnType<typeof setTimeout> | null = null

/**
 * 全局键盘事件处理
 * - Ctrl+S：手动保存（输入框聚焦时不拦截，避免干扰用户输入）
 * - Ctrl+D：蒸馏（仅在 /characters 路由，输入框聚焦时不拦截）
 */
function handleKeyDown(e: KeyboardEvent) {
  // 判断当前焦点是否在输入框/文本域中（其他快捷键避免干扰用户输入）
  const target = e.target as HTMLElement | null
  const tag = target?.tagName?.toLowerCase() || ''
  const isEditing = tag === 'input' || tag === 'textarea' || (target?.isContentEditable === true)

  // Ctrl+S：手动保存
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    if (isEditing) return
    e.preventDefault()
    manualSave()
    return
  }

  // Ctrl+D：蒸馏（仅在 /characters 路由）
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
    if (isEditing) return
    if (route.name === 'characters') {
      e.preventDefault()
      triggerDistill()
    }
    return
  }
}

/** 手动保存：根据当前路由调用对应 store 的保存方法 */
async function manualSave() {
  try {
    switch (route.name) {
      case 'writer':
        await writingStore.autoSave()
        message.success('已保存')
        break
      case 'characters':
        if (characterStore.currentCharacter) {
          await characterStore.saveCharacter(characterStore.currentCharacter)
          message.success('角色已保存')
        } else {
          message.info('没有选中的角色')
        }
        break
      case 'worldbook':
        if (worldbookStore.currentEntry) {
          await worldbookStore.saveEntry(worldbookStore.currentEntry)
          message.success('条目已保存')
        } else {
          message.info('没有选中的条目')
        }
        break
      default:
        message.info('当前页面无需保存')
    }
  } catch (e) {
    message.error('保存失败：' + (e instanceof Error ? e.message : String(e)))
  }
}

/** 触发角色蒸馏（从剪贴板读取文本，仅在 /characters 路由） */
async function triggerDistill() {
  if (characterStore.distillState.isDistilling) {
    message.info('正在蒸馏中，请稍候...')
    return
  }
  let text = ''
  try {
    text = await navigator.clipboard.readText()
  } catch {
    message.error('无法读取剪贴板，请先复制文本')
    return
  }
  if (!text || text.trim().length < 10) {
    message.warning('请先复制要蒸馏的文本到剪贴板（至少 10 个字符）')
    return
  }
  message.loading('正在蒸馏角色...', { duration: 0 })
  try {
    const preview = await characterStore.runDistill(text)
    message.destroyAll()
    if (!preview || preview.length === 0) {
      message.info('未从文本中提取到角色')
      return
    }
    dialog.info({
      title: '蒸馏完成',
      content: `从文本中提取了 ${preview.length} 个角色，是否全部保存？`,
      positiveText: '全部保存',
      negativeText: '取消',
      onPositiveClick: async () => {
        try {
          // Task 113: 移除 any 注解,TypeScript 从 runDistill 返回类型自动推断
          const ids = preview.map(c => c.id)
          await characterStore.saveDistillResults(ids)
          message.success(`已保存 ${preview.length} 个角色`)
        } catch (e) {
          message.error('保存蒸馏结果失败：' + (e instanceof Error ? e.message : String(e)))
        }
      },
    })
  } catch (e) {
    message.destroyAll()
    message.error('蒸馏失败：' + (e instanceof Error ? e.message : String(e)))
  }
}

// ============================================================
// 全局搜索（Ctrl+K 触发）
// ============================================================

interface SearchResult {
  type: '章节' | '角色' | '世界书'
  title: string
  preview: string
  route: string
}

/** 打开全局搜索 overlay */
function openGlobalSearch() {
  // Task D3.4: 触发 IPC 通知主进程记录状态（保持现有 UI 结构不变，仅改用 IPC 触发）
  // 即使 IPC 调用失败也不阻塞前端 UI 渲染
  try {
    void window.silly.search.open()
  } catch (e) {
    console.error('[App] search.open IPC 调用失败:', e)
  }
  if (searchOverlay) {
    searchInput?.focus()
    return
  }

  // 创建 overlay 容器（半透明遮罩）
  searchOverlay = document.createElement('div')
  searchOverlay.setAttribute('data-silly-search', '')
  searchOverlay.style.cssText = [
    'position: fixed',
    'inset: 0',
    'z-index: 9999',
    'display: flex',
    'align-items: flex-start',
    'justify-content: center',
    'padding-top: var(--spacer-80)',
    'background: var(--bg-overlay-l3)',
  ].join(';')

  // 搜索面板
  const panel = document.createElement('div')
  panel.style.cssText = [
    'width: 560px',
    'max-width: 90vw',
    'background: var(--bg-base-secondary)',
    'border: 1px solid var(--border-neutral-l2)',
    'border-radius: var(--radius-8)',
    'box-shadow: var(--shadow-lg)',
    'overflow: hidden',
  ].join(';')

  // 搜索输入框
  searchInput = document.createElement('input')
  searchInput.type = 'text'
  searchInput.placeholder = '搜索章节、角色、世界书条目...（ESC 关闭）'
  searchInput.style.cssText = [
    'width: 100%',
    'box-sizing: border-box',
    'padding: var(--spacer-12) var(--spacer-16)',
    'background: transparent',
    'border: none',
    'border-bottom: 1px solid var(--border-neutral-l1)',
    'color: var(--text-default)',
    'font-family: var(--body-base-font-family)',
    'font-size: var(--body-base-font-size)',
    'outline: none',
  ].join(';')

  // 结果列表容器
  searchResultsEl = document.createElement('div')
  searchResultsEl.setAttribute('role', 'listbox')
  searchResultsEl.setAttribute('aria-label', '搜索结果')
  searchResultsEl.style.cssText = [
    'max-height: 400px',
    'overflow-y: auto',
    'padding: var(--spacer-4)',
  ].join(';')

  panel.appendChild(searchInput)
  panel.appendChild(searchResultsEl)
  searchOverlay.appendChild(panel)
  document.body.appendChild(searchOverlay)

  searchInput.focus()

  // 输入时实时搜索（150ms 防抖 + requestId 守卫，避免快速输入触发竞态）
  searchInput.addEventListener('input', () => {
    if (!searchInput) return
    const query = searchInput.value
    if (searchTimer) clearTimeout(searchTimer)
    searchTimer = setTimeout(() => {
      ++searchSeq
      renderSearchResults(query)
    }, 150)
  })

  // ESC 关闭 / ArrowDown 导航到首个结果
  searchInput.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      closeGlobalSearch()
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      const first = searchResultsEl?.querySelector('[role="option"]') as HTMLElement | null
      if (first) first.focus()
    }
  })

  // 点击遮罩区域关闭
  searchOverlay.addEventListener('click', (e: MouseEvent) => {
    if (e.target === searchOverlay) closeGlobalSearch()
  })

  renderSearchResults('')
}

/** 关闭全局搜索 overlay */
function closeGlobalSearch() {
  if (searchOverlay && searchOverlay.parentNode) {
    searchOverlay.parentNode.removeChild(searchOverlay)
  }
  if (searchTimer) { clearTimeout(searchTimer); searchTimer = null }
  searchOverlay = null
  searchInput = null
  searchResultsEl = null
}

/** 执行搜索：跨章节、角色、世界书条目 */
async function performSearch(query: string): Promise<SearchResult[]> {
  const results: SearchResult[] = []
  const q = query.trim().toLowerCase()
  if (!q) return results

  // Task D3.4: 优先使用 search:query IPC,从 DB 聚合查询章节/角色/世界书条目
  // 主进程返回的 results 已包含 type/id/title/preview/route 字段
  try {
    const ipcResult = await window.silly.search.query(query)
    if (ipcResult.success && Array.isArray(ipcResult.results)) {
      for (const r of ipcResult.results) {
        results.push({
          type: r.type as SearchResult['type'],
          title: r.title,
          preview: r.preview,
          route: r.route,
        })
      }
    }
  } catch (e) {
    console.error('[App] search.query IPC 调用失败,回退到本地搜索:', e)
  }

  // 若 IPC 返回结果为空,回退到本地 store 内存搜索(保持向后兼容)
  if (results.length === 0) {
    // 搜索写作内容（当前章节）
    const content = writingStore.editorContent || ''
    if (content.toLowerCase().includes(q)) {
      results.push({
        type: '章节',
        title: writingStore.activeChapter || '当前章节',
        preview: content.slice(0, 60) + (content.length > 60 ? '...' : ''),
        route: '/writer',
      })
    }

    // 搜索角色（按名称和关键词匹配）
    for (const c of characterStore.characters) {
      const name = (c.name || '').toLowerCase()
      const keywords = Array.isArray(c.keywords) ? c.keywords.join(' ').toLowerCase() : ''
      if (name.includes(q) || keywords.includes(q)) {
        results.push({
          type: '角色',
          title: c.name || '未命名角色',
          preview: c.role || '',
          route: '/characters',
        })
      }
    }

    // 搜索世界书条目（按标题、内容、关键词匹配）
    for (const entry of worldbookStore.entries) {
      const title = (entry.title || '').toLowerCase()
      const entryContent = (entry.content || '').toLowerCase()
      const keywords = Array.isArray(entry.keywords) ? entry.keywords.join(' ').toLowerCase() : ''
      if (title.includes(q) || entryContent.includes(q) || keywords.includes(q)) {
        results.push({
          type: '世界书',
          title: entry.title || '未命名条目',
          preview: (entry.content || '').slice(0, 60) + ((entry.content || '').length > 60 ? '...' : ''),
          route: '/worldbook',
        })
      }
    }
  }

  return results
}

/** 渲染搜索结果列表 */
function renderSearchResults(query: string) {
  if (!searchResultsEl) return
  const seq = searchSeq
  searchResultsEl.innerHTML = ''

  // 空查询时显示提示
  if (!query.trim()) {
    const hint = document.createElement('div')
    hint.textContent = '输入关键词以搜索章节、角色和世界书条目'
    hint.style.cssText = [
      'padding: var(--spacer-12) var(--spacer-16)',
      'color: var(--text-tertiary)',
      'font-size: var(--body-sm-font-size)',
    ].join(';')
    searchResultsEl.appendChild(hint)
    return
  }

  // 显示加载中提示(异步搜索)
  const loading = document.createElement('div')
  loading.textContent = '搜索中...'
  loading.style.cssText = [
    'padding: var(--spacer-12) var(--spacer-16)',
    'color: var(--text-tertiary)',
    'font-size: var(--body-sm-font-size)',
  ].join(';')
  searchResultsEl.appendChild(loading)

  // Task D3.4: 异步调用 performSearch(IPC 优先,本地回退)
  void performSearch(query).then(results => {
    if (seq !== searchSeq) return  // 已有新请求，丢弃旧结果
    if (!searchResultsEl) return
    searchResultsEl.innerHTML = ''

    // 无结果时显示空状态
    if (results.length === 0) {
      const empty = document.createElement('div')
      empty.textContent = '未找到匹配结果'
      empty.style.cssText = [
        'padding: var(--spacer-12) var(--spacer-16)',
        'color: var(--text-tertiary)',
        'font-size: var(--body-sm-font-size)',
      ].join(';')
      searchResultsEl.appendChild(empty)
      return
    }

    // 渲染结果项
    for (const r of results) {
      const item = document.createElement('div')
      item.setAttribute('tabindex', '0')
      item.setAttribute('role', 'option')
      item.setAttribute('aria-label', `${r.type}: ${r.title}`)
      item.style.cssText = [
        'display: flex',
        'flex-direction: column',
        'gap: var(--spacer-2)',
        'padding: var(--spacer-8) var(--spacer-16)',
        'cursor: pointer',
        'border-radius: var(--radius-4)',
      ].join(';')

      item.addEventListener('mouseenter', () => {
        item.style.background = 'var(--bg-overlay-l2)'
      })
      item.addEventListener('mouseleave', () => {
        item.style.background = 'transparent'
      })
      item.addEventListener('click', () => {
        router.push(r.route)
        closeGlobalSearch()
      })
      item.addEventListener('keydown', (e: KeyboardEvent) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          router.push(r.route)
          closeGlobalSearch()
        } else if (e.key === 'ArrowDown') {
          e.preventDefault()
          const next = item.nextElementSibling as HTMLElement | null
          if (next) next.focus()
        } else if (e.key === 'ArrowUp') {
          e.preventDefault()
          const prev = item.previousElementSibling as HTMLElement | null
          if (prev) {
            prev.focus()
          } else {
            searchInput?.focus()
          }
        }
      })

      // 标题行（类型徽章 + 标题）
      const titleRow = document.createElement('div')
      titleRow.style.cssText = 'display: flex; align-items: center; gap: var(--spacer-8);'

      const badge = document.createElement('span')
      badge.textContent = r.type
      badge.style.cssText = [
        'font-size: var(--body-xs-font-size)',
        'color: var(--text-onbrand)',
        'background: var(--bg-brand)',
        'padding: var(--spacer-2) var(--spacer-6)',
        'border-radius: var(--radius-4)',
        'flex-shrink: 0',
      ].join(';')

      const title = document.createElement('span')
      title.textContent = r.title
      title.style.cssText = [
        'color: var(--text-default)',
        'font-size: var(--body-base-font-size)',
        'font-weight: var(--body-base-strong-font-weight)',
        'overflow: hidden',
        'text-overflow: ellipsis',
        'white-space: nowrap',
      ].join(';')

      titleRow.appendChild(badge)
      titleRow.appendChild(title)

      // 预览文本
      const preview = document.createElement('div')
      preview.textContent = r.preview
      preview.style.cssText = [
        'color: var(--text-secondary)',
        'font-size: var(--body-sm-font-size)',
        'overflow: hidden',
        'text-overflow: ellipsis',
        'white-space: nowrap',
      ].join(';')

      item.appendChild(titleRow)
      item.appendChild(preview)
      searchResultsEl.appendChild(item)
    }
  }).catch(e => console.error('[app] search failed:', e))
}

// Task D3.4 / D4.4: IPC 事件监听器取消函数(用于 onUnmounted 清理)
let offSearchOpen: (() => void) | null = null
let offShortcutTriggered: (() => void) | null = null
// S-02: window:check-dirty 监听器取消函数
let offCheckDirty: (() => void) | null = null
// Task 9: beforeunload 处理函数引用（用于 onUnmounted 时移除监听）
let beforeUnloadHandler: (() => void) | null = null

/**
 * Task DYN-0033: 从崩溃恢复快照恢复编辑器内容
 * autoSave 成功后才清除快照，失败时保留快照允许用户重试
 * @returns 是否恢复成功
 */
async function restoreFromSnapshot(): Promise<boolean> {
  try {
    const snapshot = getCrashRecoverySnapshot()
    if (!snapshot) return false
    // 恢复编辑器内容
    await writingStore.restoreFromSnapshot(snapshot)
    // autoSave 成功后才清除快照（autoSave 返回 false 表示保存失败）
    const ok = await writingStore.autoSave()
    if (!ok) {
      // autoSave 失败时不清除快照，允许用户重试
      message.error('恢复失败，可重试')
      return false
    }
    clearCrashRecoverySnapshot()
    message.success('已恢复未保存的内容')
    return true
  } catch (e) {
    // autoSave 失败时不清除快照，允许用户重试
    message.error('恢复失败，可重试')
    console.error('[App] restoreFromSnapshot 失败:', e)
    return false
  }
}

onMounted(() => {
  document.addEventListener('keydown', handleKeyDown)

  // 预加载设置：在 App 挂载时就从主进程加载全部配置到 store，
  // 避免 SettingsView 首次渲染时 store 仍为默认值（false）→ 异步加载完成后跳变为 true
  void settingsStore.loadFromIPC().catch(e => {
    console.error('[App] 预加载设置失败:', e)
  })

  // Task D3.4: 监听主进程推送的 search:open 事件(由其他窗口或系统触发)
  try {
    offSearchOpen = window.silly.search.onOpen(() => {
      openGlobalSearch()
    })
  } catch (e) {
    console.error('[App] 注册 search.onOpen 监听器失败:', e)
  }

  // Task D4.4: 可选注册全局快捷键(保持现有 keydown 监听作为后备)
  // 注册 Ctrl+K 全局快捷键,触发时打开搜索 overlay
  // Task 96: 添加 .catch 捕获 Promise rejection(try-catch 无法捕获异步 rejection)
  try {
    void window.silly.shortcut.register('CommandOrControl+K').then(result => {
      if (!result.success) {
        console.warn('[App] 全局快捷键注册失败:', result.error)
      }
    }).catch(e => {
      console.error('[App] shortcut.register Promise 失败:', e)
    })
  } catch (e) {
    console.error('[App] shortcut.register IPC 调用失败:', e)
  }

  // 监听全局快捷键触发事件
  try {
    offShortcutTriggered = window.silly.shortcut.onTriggered((accelerator: string) => {
      if (accelerator === 'CommandOrControl+K') {
        openGlobalSearch()
      }
    })
  } catch (e) {
    console.error('[App] 注册 shortcut.onTriggered 监听器失败:', e)
  }

  // S-02: 监听主进程的脏数据检查请求（关闭窗口前触发）
  // 渲染进程检查 writingStore.isDirty，弹 dialog 让用户选择保存/不保存/取消
  try {
    offCheckDirty = window.silly.window.onCheckDirty(async () => {
      // 1. 无未保存内容，直接允许关闭
      if (!writingStore.isDirty) return 'close'

      // 2. 智能风险感知：少量修改（≤50字符）自动保存，不弹窗
      const pendingInfo = writingStore.getPendingChangesInfo
      if (pendingInfo.isMinor) {
        // 无当前章节时，无法自动保存，直接允许关闭（默认文本无需保存）
        if (!writingStore.currentChapterId) {
          return 'close'
        }
        // autoSave 返回 boolean 表示成功/失败，错误消息由 autoSave 内部显示
        const ok = await writingStore.autoSave()
        return ok ? 'close' : 'cancel'
      }

      // 3. 大量修改：弹出三选项确认对话框
      return new Promise<'close' | 'save' | 'cancel'>(resolve => {
        let resolved = false
        let fallbackTimer: ReturnType<typeof setTimeout> | null = null

        const finish = (result: 'save' | 'close' | 'cancel') => {
          if (resolved) return
          resolved = true
          if (fallbackTimer) clearTimeout(fallbackTimer)
          document.removeEventListener('keydown', onKeydown)  // 立即移除，防止动画期间重复触发
          resolve(result)
        }

        // 键盘事件处理器：Enter 触发保存，Esc 触发继续写作
        const onKeydown = (e: KeyboardEvent) => {
          if (e.key === 'Enter' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
            // 仅当焦点不在按钮上时拦截 Enter，避免重复触发
            const activeTag = (document.activeElement?.tagName || '').toLowerCase()
            if (activeTag !== 'button') {
              e.preventDefault()
              // 触发保存逻辑
              void handleSaveAndClose()
            }
          } else if (e.key === 'Escape') {
            e.preventDefault()
            finish('cancel')
          }
        }

        // 保存并关闭处理函数
        async function handleSaveAndClose() {
          // autoSave 返回 boolean，错误消息由 autoSave 内部显示
          const ok = await writingStore.autoSave()
          if (ok) {
            finish('close')
          }
          // 保存失败时不 resolve Promise，保持对话框可用，让用户重新选择
          // 用户可以重试"保存并关闭"，或选择"放弃修改"/"继续写作"
        }

        // 兜底超时：60 秒后若 Promise 未 resolve，自动 resolve 'cancel'
        fallbackTimer = setTimeout(() => {
          if (!resolved) {
            console.warn('[App] 关闭确认对话框超时未响应，自动取消')
            finish('cancel')
          }
        }, 60_000)

        const d = dialog.create({
          title: '保存修改？',
          content: `您有未保存的修改（约 ${pendingInfo.charCount} 字新增内容），要保存后再关闭吗？`,
          positiveText: '保存并关闭',
          negativeText: '放弃修改',
          closable: true,
          onPositiveClick: () => {
            void handleSaveAndClose()
            return false  // 阻止默认关闭行为，等待异步保存完成
          },
          onNegativeClick: () => {
            finish('close')
          },
          onClose: () => {
            finish('cancel')
          },
          onMaskClick: () => {
            finish('cancel')
          },
          // NaiveUI dialog 的 onAfterEnter 在对话框渲染后触发，用于注册键盘监听
          onAfterEnter: () => {
            document.addEventListener('keydown', onKeydown, { once: false })
            // 不主动聚焦任何按钮，让 NaiveUI 使用默认焦点行为
            // 用户可通过 Tab 键导航，Enter 触发当前焦点按钮
          },
          onAfterLeave: () => {
            // finish 中已移除 keydown，这里做二次保险
            document.removeEventListener('keydown', onKeydown)
          },
        })

        // 兜底：若对话框意外被销毁但未触发 finish
        void d
      })
    })
  } catch (e) {
    console.error('[App] 注册 window:check-dirty 监听器失败:', e)
  }

  // Task 9: 崩溃恢复检测
  // 读取上次启动时设置的 bootTime，若存在且未在 beforeunload 中清除，说明上次未正常关闭
  const lastBootTime = localStorage.getItem('crashRecovery:bootTime')
  const snapshot = getCrashRecoverySnapshot()
  if (lastBootTime && snapshot) {
    const elapsed = Date.now() - parseInt(lastBootTime, 10)
    // 若上次启动时间 > 2 秒前且快照存在，判定为崩溃
    if (elapsed > 2000 && snapshot.timestamp > parseInt(lastBootTime, 10)) {
      dialog.warning({
        title: '检测到未保存的内容',
        content: `检测到上次未正常关闭，是否恢复 ${snapshot.content.length} 字的未保存内容？`,
        positiveText: '恢复',
        negativeText: '放弃',
        onPositiveClick: () => {
          void restoreFromSnapshot()
        },
        onNegativeClick: () => {
          clearCrashRecoverySnapshot()
        },
      })
    }
  }
  // 设置本次启动时间标记（beforeunload 中会清除，崩溃时保留）
  localStorage.setItem('crashRecovery:bootTime', Date.now().toString())
  // 注册 beforeunload 监听器：正常关闭时清除崩溃恢复标记
  beforeUnloadHandler = () => {
    // 正常退出时清除崩溃恢复快照
    clearCrashRecoverySnapshot()
    // 清除 bootTime 标记
    localStorage.removeItem('crashRecovery:bootTime')
  }
  window.addEventListener('beforeunload', beforeUnloadHandler)
})

onUnmounted(() => {
  // Task 9: 移除 beforeunload 监听器
  if (beforeUnloadHandler) {
    window.removeEventListener('beforeunload', beforeUnloadHandler)
    beforeUnloadHandler = null
  }
  document.removeEventListener('keydown', handleKeyDown)
  closeGlobalSearch()
  // 清理 IPC 监听器
  if (offSearchOpen) {
    offSearchOpen()
    offSearchOpen = null
  }
  if (offShortcutTriggered) {
    offShortcutTriggered()
    offShortcutTriggered = null
  }
  // S-02: 移除 window:check-dirty 监听器
  if (offCheckDirty) {
    offCheckDirty()
    offCheckDirty = null
  }
  // 注销全局快捷键
  try {
    void window.silly.shortcut.unregister('CommandOrControl+K').catch(e => console.error('[app] shortcut unregister failed:', e))
  } catch (e) {
    console.error('[App] shortcut.unregister IPC 调用失败:', e)
  }
})
</script>

<style scoped>
.app-layout {
  display: grid;
  grid-template-rows: 1fr var(--height-statusbar);
  grid-template-columns: var(--width-rail) 1fr;
  width: 100vw;
  height: 100vh;
}

.app-content {
  grid-column: 2;
  grid-row: 1;
  overflow: hidden;
  background: var(--bg-base-default);
}

.route-fade-enter-active,
.route-fade-leave-active {
  transition: opacity var(--duration-fast) var(--ease-out);
}

.route-fade-enter-from,
.route-fade-leave-to {
  opacity: 0;
}
</style>
