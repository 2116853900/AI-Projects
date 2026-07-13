import { defineStore } from 'pinia'
import { ref, computed, onScopeDispose } from 'vue'
import type { WorldbookEntry, WorldbookRelation } from '../../electron-main/types'
// O-10: 竞态保护工具
import { createRaceGuard } from '@/utils/raceGuard'
// O-11: 响应式对象深拷贝工具
import { toPlain } from '@/utils/reactive'
// O-12: 统一错误报告工具
import { reportError } from '@/utils/errorReport'
// O-17: projectContext store 静态 import,替代动态 import('@/stores/writing') 获取 currentProjectId
import { useProjectContextStore } from './projectContext'

// P0-04: 请求版本号,用于丢弃项目切换时的过期加载结果(竞态保护)
const loadRequestGuard = createRaceGuard()

export const useWorldbookStore = defineStore('worldbook', () => {
  // 状态
  const entries = ref<WorldbookEntry[]>([])
  // Task 4.2: 关系网络列表(P2 三级架构升级)
  const relations = ref<WorldbookRelation[]>([])
  const currentEntryId = ref<string | null>(null)
  const searchQuery = ref('')
  const triggeredIds = ref<string[]>([])
  // P1-02: 最近一次世界书注入状态(注入条目数 + 条目名称),供组件展示注入提示
  // 初始为 null:仅续写触发后才显示,避免面板加载时误展示"未注入"
  const lastInjectionStatus = ref<{ count: number; names: string[] } | null>(null)

  // 当前选中的条目
  const currentEntry = computed(() =>
    entries.value.find(e => e.id === currentEntryId.value) || null
  )

  // 过滤后的条目列表(按搜索词)
  const filteredEntries = computed(() => {
    if (!searchQuery.value) return entries.value
    const q = searchQuery.value.toLowerCase()
    return entries.value.filter(e =>
      (e.title || '').toLowerCase().includes(q) ||
      (e.content || '').toLowerCase().includes(q) ||
      (e.keywords || []).some((k: string) => k.toLowerCase().includes(q))
    )
  })

  // 从 DB 加载条目列表
  // B-09 修复: projectId 缺失时惰性解析当前活跃项目，绝不加载全量条目
  async function loadEntries(projectId?: string) {
    // P0-04: 请求版本号,用于丢弃项目切换时的过期加载结果
    const reqId = loadRequestGuard.acquire()
    // 重置选中状态，避免切换项目后残留旧项目的选中 ID
    currentEntryId.value = null
    try {
      // 解析 projectId：显式传入优先，否则取当前活跃项目
      let resolvedProjectId = projectId
      if (!resolvedProjectId) {
        // O-17: 静态 import projectContext,替代动态 import writing store
        const projectCtx = useProjectContextStore()
        resolvedProjectId = projectCtx.currentProjectId || undefined
      }
      // 防护：无活跃项目时不加载全量，返回空数组
      if (!resolvedProjectId) {
        // P0-04: 此分支位于 await 之后,丢弃过期请求避免旧失败覆盖新状态
        if (!loadRequestGuard.isValid(reqId)) return
        reportError('WorldbookStore', '加载条目', new Error('缺失 projectId'), false)
        entries.value = []
        return
      }
      const list = await window.silly.db.worldbook.list(resolvedProjectId)
      // P0-04: 丢弃过期结果,避免项目切换竞态导致旧数据覆盖新状态
      if (!loadRequestGuard.isValid(reqId)) return
      entries.value = list
      if (entries.value.length > 0 && !currentEntryId.value) {
        currentEntryId.value = entries.value[0].id
      }
    } catch (e) {
      // P0-04: catch 块首行检查 reqId,避免过期失败覆盖新状态
      if (!loadRequestGuard.isValid(reqId)) return
      reportError('WorldbookStore', '加载条目', e)
      entries.value = []
    }
  }

  // 保存条目(新建或更新)
  async function saveEntry(entry: WorldbookEntry): Promise<void> {
    try {
      // Bug 修复:Vue reactive proxy 无法跨 IPC 序列化,深拷贝为普通对象
      const plain = toPlain(entry)
      await window.silly.db.worldbook.save(plain)
      await loadEntries()
    } catch (e) {
      reportError('WorldbookStore', '保存条目', e)
      throw e
    }
  }

  // 删除条目
  async function deleteEntry(id: string) {
    try {
      await window.silly.db.worldbook.delete(id)
      if (currentEntryId.value === id) {
        // 从旧列表中排除被删除的 id
        currentEntryId.value = entries.value.find(e => e.id !== id)?.id || null
      }
      await loadEntries()
    } catch (e) {
      reportError('WorldbookStore', '删除条目', e)
      throw e
    }
  }

  // 高亮触发的条目(10秒后移除)
  let highlightTimer: ReturnType<typeof setTimeout> | null = null
  function highlightTriggered(ids: string[]) {
    if (highlightTimer) {
      clearTimeout(highlightTimer)
    }
    triggeredIds.value = ids
    highlightTimer = setTimeout(() => {
      triggeredIds.value = []
      highlightTimer = null
    }, 10000)
  }

  // Task 59: store 作用域销毁时清理 highlightTimer,防止定时器泄漏
  onScopeDispose(() => {
    if (highlightTimer) {
      clearTimeout(highlightTimer)
      highlightTimer = null
    }
  })

  // P1-02: 设置最近一次世界书注入状态(注入条目数 + 条目名称),供组件展示注入提示
  function setLastInjectionStatus(count: number, names: string[]) {
    lastInjectionStatus.value = { count, names }
  }

  // ============================================================
  // Task D6.6: 新增 worldbook:* 命名空间的便捷方法
  // ============================================================

  // 按 ID 加载单个世界书条目(使用新 worldbook:load-entry IPC)
  async function loadEntryById(id: string) {
    try {
      const result = await window.silly.worldbook.loadEntry(id)
      if (result.success && result.data) {
        return result.data
      }
      reportError('WorldbookStore', '加载条目', new Error(result.error || '未知错误'), false)
      return null
    } catch (e) {
      reportError('WorldbookStore', '加载条目', e, false)
      return null
    }
  }

  // 创建空条目(使用新 worldbook:create-entry IPC)
  async function createEntry(options?: { title?: string; projectId?: string; priority?: string }) {
    try {
      const result = await window.silly.worldbook.createEntry(options)
      if (result.success && result.id) {
        await loadEntries()
        currentEntryId.value = result.id
        return result.id
      }
      reportError('WorldbookStore', '创建条目', new Error(result.error || '未知错误'), false)
      return null
    } catch (e) {
      reportError('WorldbookStore', '创建条目', e, false)
      return null
    }
  }

  // AI 提取世界书(使用新 worldbook:extract-from-text IPC)
  async function extractFromText(text: string, projectId?: string) {
    try {
      const result = await window.silly.worldbook.extractFromText({ text, projectId })
      if (result.success) {
        // 提取成功后刷新条目列表
        await loadEntries()
        return result.count || 0
      }
      reportError('WorldbookStore', 'AI 提取世界书', new Error(result.error || '未知错误'), false)
      return 0
    } catch (e) {
      reportError('WorldbookStore', 'AI 提取世界书', e)
      throw e
    }
  }

  // 导出世界书为 JSON 文件(使用新 worldbook:export IPC)
  async function exportWorldbook(options?: { projectId?: string; filePath?: string }) {
    try {
      // 修复:若未显式传入 projectId,从 writing store 解析当前活动项目
      // 否则 IPC 层会导出全量条目(跨项目),与用户预期不符
      let resolvedOptions = options
      if (!resolvedOptions?.projectId) {
        // O-17: 静态 import projectContext,替代动态 import writing store
        const projectCtx = useProjectContextStore()
        const currentProjectId = projectCtx.currentProjectId
        if (currentProjectId) {
          resolvedOptions = { ...resolvedOptions, projectId: currentProjectId }
        }
      }
      const result = await window.silly.worldbook.export(resolvedOptions)
      if (!result.success) {
        reportError('WorldbookStore', '导出世界书', new Error(result.error || '未知错误'), false)
      }
      return result
    } catch (e) {
      reportError('WorldbookStore', '导出世界书', e)
      throw e
    }
  }

  // ============================================================
  // Task 4.2: P2 关系网络 actions(三级架构升级)
  // ============================================================

  // 加载关系网络列表(按 projectId 过滤)
  async function loadRelations(projectId?: string) {
    try {
      const result = await window.silly.worldbook.relationList(projectId)
      relations.value = Array.isArray(result) ? result : []
    } catch (err) {
      reportError('WorldbookStore', '加载关系网络', err, false)
      relations.value = []
    }
  }

  // 创建关系网络条目
  async function createRelation(relation: WorldbookRelation): Promise<{ success: boolean; id?: string; error?: string }> {
    // Bug 修复:Vue reactive proxy 无法跨 IPC 序列化,深拷贝为普通对象
    const result = await window.silly.worldbook.createRelation(toPlain(relation))
    if (result?.success) {
      await loadRelations(relation.projectId)
    }
    return result
  }

  // 保存关系网络条目(有 id 则更新,无 id 则创建)
  async function saveRelation(relation: WorldbookRelation): Promise<{ success: boolean; id?: string; error?: string }> {
    if (relation.id) {
      // Bug 修复:Vue reactive proxy 无法跨 IPC 序列化,深拷贝为普通对象
      const result = await window.silly.worldbook.updateRelation(toPlain(relation))
      if (result?.success) {
        await loadRelations(relation.projectId)
      }
      return result
    } else {
      return createRelation(relation)
    }
  }

  // 删除关系网络条目(本地移除,无需重新加载)
  async function deleteRelation(id: string) {
    const result = await window.silly.worldbook.deleteRelation(id)
    if (result?.success) {
      // 从本地数组移除,无需重新加载
      relations.value = relations.value.filter(r => r.id !== id)
    }
    return result
  }

  return {
    entries, currentEntryId, currentEntry, searchQuery, triggeredIds, filteredEntries,
    lastInjectionStatus,
    loadEntries, saveEntry, deleteEntry, highlightTriggered, setLastInjectionStatus,
    // Task D6.6: 新增 worldbook:* 命名空间方法
    loadEntryById, createEntry, extractFromText, exportWorldbook,
    // Task 4.2: P2 关系网络(三级架构升级)
    relations, loadRelations, createRelation, saveRelation, deleteRelation,
  }
})
