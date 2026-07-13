import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { createDiscreteApi } from 'naive-ui'
import type { CharacterCard, Dialogue } from '../../electron-main/types'
// O-09: 类型守卫统一到 electron-main/types/guards
import { isCharacterResult } from '../../electron-main/types/guards'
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

// NaiveUI 离散消息 API（store 中向用户提示成功/失败，与 writing/creation store 一致）
const { message } = createDiscreteApi(['message'])

export const useCharacterStore = defineStore('character', () => {
  // 状态
  const characters = ref<CharacterCard[]>([])
  const currentCharacterId = ref<string | null>(null)
  const distillState = ref<{
    isDistilling: boolean
    progress: number
    previewCharacters: CharacterCard[]
  }>({
    isDistilling: false,
    progress: 0,
    previewCharacters: [],
  })

  // 当前选中的角色
  const currentCharacter = computed(() =>
    characters.value.find(c => c.id === currentCharacterId.value) || null
  )

  // SYNC-0004: 设置当前选中角色 ID 的 action
  // 避免组件直接赋值 store state，统一通过 action 修改，便于后续扩展（如持久化、校验）
  function setCurrentCharacterId(id: string | null) {
    currentCharacterId.value = id
  }

  // 从 DB 加载角色列表
  // 支持按 projectId 过滤,实现项目级角色隔离(与 worldbook.loadEntries 对称)
  async function loadCharacters(projectId?: string) {
    // P0-04: 请求版本号,用于丢弃项目切换时的过期加载结果
    const reqId = loadRequestGuard.acquire()
    // 重置选中状态，避免切换项目后残留旧项目的选中 ID
    currentCharacterId.value = null
    try {
      // 解析 projectId：显式传入优先,否则取当前活跃项目
      let resolvedProjectId = projectId
      if (!resolvedProjectId) {
        // O-17: 静态 import projectContext,替代动态 import writing store
        const projectCtx = useProjectContextStore()
        resolvedProjectId = projectCtx.currentProjectId || undefined
      }
      // 防护：无活跃项目时不加载全量,返回空数组
      if (!resolvedProjectId) {
        // P0-04: 此分支位于 await 之后,丢弃过期请求避免旧失败覆盖新状态
        if (!loadRequestGuard.isValid(reqId)) return
        reportError('CharacterStore', '加载角色列表', new Error('缺失 projectId'), false)
        characters.value = []
        return
      }
      const all = await window.silly.db.character.list(resolvedProjectId)
      // P0-04: 丢弃过期结果,避免项目切换竞态导致旧数据覆盖新状态
      if (!loadRequestGuard.isValid(reqId)) return
      // 双保险：IPC 层已过滤,store 层再次过滤防止边界问题
      characters.value = all.filter(c => !c.projectId || c.projectId === resolvedProjectId)
      if (characters.value.length > 0 && !currentCharacterId.value) {
        currentCharacterId.value = characters.value[0].id
      }
    } catch (e) {
      // P0-04: catch 块首行检查 reqId,避免过期失败覆盖新状态
      if (!loadRequestGuard.isValid(reqId)) return
      reportError('CharacterStore', '加载角色列表', e)
      characters.value = []
    }
  }

  // 保存角色(新建或更新)
  async function saveCharacter(character: CharacterCard): Promise<void> {
    try {
      // Bug 修复:Vue reactive proxy 无法跨 IPC 序列化(structured clone 报错)
      // 深拷贝为普通对象后再传给主进程
      const plain = toPlain(character)
      const result = await window.silly.db.character.save(plain)
      // DYN-0012: 检查 result.success,DB 写入失败时提示并抛出,避免调用方误认为保存成功
      if (!result.success) {
        message.error(result.error || '保存失败')
        throw new Error(result.error || '保存失败')
      }
      await loadCharacters()  // 刷新列表
    } catch (e) {
      // reportError 仅记录日志(showMessage=false),用户提示由上方 message.error 或调用方 catch 处理
      reportError('CharacterStore', '保存角色', e, false)
      throw e
    }
  }

  // 删除角色
  async function deleteCharacter(id: string) {
    try {
      await window.silly.db.character.delete(id)
      if (currentCharacterId.value === id) {
        // 从旧列表中排除被删除的 id,避免选中已删除的角色
        currentCharacterId.value = characters.value.find(c => c.id !== id)?.id || null
      }
      await loadCharacters()
      // SYNC-0001: 通知 theaterStore 清理已删除角色的残留引用,避免剧场模式出现幽灵角色
      // 使用动态 import 避免循环依赖(character → theater → writing → creation → character)
      try {
        const { useTheaterStore } = await import('./theater')
        const theaterStore = useTheaterStore()
        theaterStore.removeCharacterFromActive(id)
      } catch (e) {
        reportError('CharacterStore', '清理剧场角色引用', e, false)
      }
    } catch (e) {
      reportError('CharacterStore', '删除角色', e)
      throw e
    }
  }

  // 导出角色为 JSON
  async function exportCharacter(id: string) {
    try {
      return await window.silly.db.character.export(id)
    } catch (e) {
      reportError('CharacterStore', '导出角色', e)
      throw e
    }
  }

  // 导入角色 JSON
  async function importCharacter(data: CharacterCard): Promise<void> {
    try {
      // 修复:导入的角色数据可能携带原项目 projectId 或缺失,强制覆盖为当前活动项目
      // 否则 IPC 层 saveCharacter 会按 data.projectId 落库,导致角色不在当前项目下
      // O-17: 静态 import projectContext,替代动态 import writing store
      const projectCtx = useProjectContextStore()
      const currentProjectId = projectCtx.currentProjectId
      if (currentProjectId) {
        data.projectId = currentProjectId
      }
      // 修复:Vue reactive proxy 无法跨 IPC 序列化,深拷贝为普通对象
      const plain = toPlain(data)
      await window.silly.db.character.import(plain)
      await loadCharacters()
    } catch (e) {
      reportError('CharacterStore', '导入角色', e)
      throw e
    }
  }

  // 蒸馏角色(使用 distill:run mode='character')
  async function runDistill(text: string): Promise<CharacterCard[]> {
    try {
      distillState.value.isDistilling = true
      // C0002 修复: 超时兜底,120s 后强制释放 isDistilling 锁,防止 IPC 卡死导致蒸馏状态永久卡住
      const distillTimer = setTimeout(() => {
        if (distillState.value.isDistilling) {
          distillState.value.isDistilling = false
          message.error('蒸馏操作超时，已自动释放锁。')
        }
      }, 120_000)
      try {
        distillState.value.progress = 0
        distillState.value.previewCharacters = []
        // Task 2: 透传 currentProjectId,避免蒸馏中切换项目导致结果写入错误项目
        // O-17: 静态 import projectContext,替代动态 import writing store
        const projectCtx = useProjectContextStore()
        const projectId = projectCtx.currentProjectId || undefined
        // O-05: 直接使用 distill:run(mode='character'),返回 { success, mode, result?, error? }
        // DistillResult 是联合类型(CharacterCard[] | WorldbookEntry[] | StyleFingerprint | StyleDistillResult | PresetCard[]),
        // 使用 isCharacterResult 类型守卫收窄后,将 CharacterCard[] 规整为 { characters } 形态
        const res = await window.silly.distill.run(text, { mode: 'character', projectId })
        const distillResult = res?.result
        let result: { characters?: CharacterCard[]; success?: boolean; error?: string }
        if (isCharacterResult(distillResult)) {
          result = { success: res.success, characters: distillResult }
        } else {
          console.warn('[CharacterStore] 蒸馏:distill:run 返回结果非 CharacterCard[]', {
            mode: res?.mode, success: res?.success, error: res?.error,
          })
          result = { success: false, characters: [] }
        }
        const preview = result?.characters || []
        distillState.value.previewCharacters = preview
        distillState.value.progress = 100
        return preview
      } finally {
        clearTimeout(distillTimer)
      }
    } catch (e) {
      reportError('CharacterStore', '蒸馏', e)
      throw e
    } finally {
      distillState.value.isDistilling = false
    }
  }

  // 批量保存预览角色
  async function saveDistillResults(selectedIds: string[]) {
    try {
      const toSave = distillState.value.previewCharacters.filter(c => selectedIds.includes(c.id))
      // Task 2: 主进程 executeDistill 已填充 projectId,直接保存即可
      for (const char of toSave) {
        await saveCharacter(char)
      }
      distillState.value.previewCharacters = []
    } catch (e) {
      reportError('CharacterStore', '保存蒸馏结果', e)
      throw e
    }
  }

  // ============================================================
  // Task D1.7: 新增 character:* 命名空间的便捷方法
  // ============================================================

  // 按 ID 加载单个角色(使用新 character:load IPC)
  async function loadCharacterById(id: string) {
    try {
      const result = await window.silly.character.load(id)
      if (result.success && result.data) {
        return result.data
      }
      reportError('CharacterStore', '加载角色', new Error(result.error || '未知错误'), false)
      return null
    } catch (e) {
      reportError('CharacterStore', '加载角色', e, false)
      return null
    }
  }

  // 创建空角色卡(使用新 character:create IPC)
  async function createCharacter(options?: { name?: string; role?: string; projectId?: string }) {
    try {
      const result = await window.silly.character.create(options)
      if (result.success && result.id) {
        await loadCharacters()
        return result.id
      }
      reportError('CharacterStore', '创建角色', new Error(result.error || '未知错误'), false)
      return null
    } catch (e) {
      reportError('CharacterStore', '创建角色', e, false)
      return null
    }
  }

  // 单字段更新(使用新 character:update-field IPC)
  async function updateCharacterField(data: {
    characterId: string
    fieldKey: string
    content?: string
    preview?: string
    dialogues?: Dialogue[]
  }): Promise<{ success: boolean; error?: string }> {
    try {
      // Bug 修复:Vue reactive proxy(如 dialogues 数组)无法跨 IPC 序列化,深拷贝为普通对象
      const result = await window.silly.character.updateField(toPlain(data))
      if (!result.success) {
        reportError('CharacterStore', '更新字段', new Error(result.error || '未知错误'), false)
      }
      return result
    } catch (e) {
      reportError('CharacterStore', '更新字段', e)
      throw e
    }
  }

  // 保存对话示例(使用新 character:save-dialogue-example IPC)
  async function saveDialogueExample(data: { characterId: string; speaker: string; text: string }): Promise<{ success: boolean; error?: string }> {
    try {
      const result = await window.silly.character.saveDialogueExample(data)
      if (!result.success) {
        reportError('CharacterStore', '保存对话示例', new Error(result.error || '未知错误'), false)
      }
      return result
    } catch (e) {
      reportError('CharacterStore', '保存对话示例', e)
      throw e
    }
  }

  return {
    characters, currentCharacterId, currentCharacter, distillState,
    loadCharacters, saveCharacter, deleteCharacter, exportCharacter, importCharacter,
    runDistill, saveDistillResults,
    // Task D1.7: 新增 character:* 命名空间方法
    loadCharacterById, createCharacter, updateCharacterField, saveDialogueExample,
    // SYNC-0004: 统一通过 action 修改 currentCharacterId
    setCurrentCharacterId,
  }
})
