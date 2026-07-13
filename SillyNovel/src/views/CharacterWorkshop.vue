<template>
  <div class="character-workshop">
    <div class="character-grid-panel">
      <CharacterToolbar
        :count="characters.length"
        @new-character="handleNewCharacter"
        @import-character="handleImportCharacter"
      />
      <CharacterGrid
        :characters="characters"
        :selected-id="selectedCharacterId"
        @edit="handleEdit"
        @duplicate="handleDuplicate"
        @delete="handleDelete"
      />
    </div>
    <button
      class="detail-toggle"
      :class="{ collapsed: isDetailCollapsed }"
      type="button"
      :title="isDetailCollapsed ? '展开详情面板' : '收起详情面板'"
      @click="isDetailCollapsed = !isDetailCollapsed"
    >
      <svg
        aria-hidden="true"
        width="12"
        height="12"
        viewBox="0 0 12 12"
        fill="none"
        stroke="currentColor"
        stroke-width="1.5"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M7.5 2l-4 4 4 4" />
      </svg>
    </button>
    <DetailPanel
      ref="detailPanelRef"
      class="detail-panel"
      :class="{ collapsed: isDetailCollapsed }"
      :character="selectedCharacter"
      :field-groups="selectedFieldGroups"
      :legacy-appearance-text="selectedLegacyAppearanceText"
      :is-saving="isSaving"
      @save="handleSave"
      @export="handleExport"
      @generate-worldbook="handleGenerateWorldbook"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { useMessage, useDialog } from 'naive-ui'
import { useCharacterStore } from '@/stores/character'
import { useWritingStore } from '@/stores/writing'
import type { CharacterCard, CharacterFieldGroup, CharacterFieldKey, SecretExposure } from '../../electron-main/types'
import CharacterToolbar from './characters/CharacterToolbar.vue'
import CharacterGrid from './characters/CharacterGrid.vue'
import DetailPanel from './characters/DetailPanel.vue'

// 类型定义（与子组件 props 接口保持一致）
type Role = 'protagonist' | 'supporting' | 'antagonist' | 'group'
type TagKind = 'distilled' | 'worldbook'

interface Dialogue {
  speaker: string
  text: string
}

interface FieldGroupData {
  id?: string
  fieldKey?: CharacterFieldKey
  label: string
  preview: string
  content: string
  type: 'text' | 'dialogue'
  dialogues: Dialogue[]
}

// NaiveUI 离散 API（无需 NMessageProvider/NDialogProvider 包裹即可使用）
const message = useMessage()
const dialog = useDialog()

// 角色 store
const store = useCharacterStore()

// 写作 store（用于读取当前项目 ID，实现项目级角色隔离）
const writingStore = useWritingStore()

// 从 store 获取响应式角色列表（重命名为 storeCharacters 以便创建过滤后的 computed）
const { characters: storeCharacters } = storeToRefs(store)

// 在 setup 顶层捕获实例（onMounted 回调中 getCurrentInstance 不可靠）
const instance = getCurrentInstance()

// 搜索关键词（由 CharacterToolbar 通过 DOM CustomEvent 触发更新）
const searchQuery = ref('')

// 右侧面板折叠状态
const isDetailCollapsed = ref(false)

// Task 8: DetailPanel 组件 ref,用于在 handleEdit 时调用子组件暴露的 enterEdit 方法
// DYN-0013/DYN-0015: 同时读取 isEditing / hasUnsavedChanges 以在切换/新建角色前检查未保存修改
// DYN-0014: 调用 onSaved 在保存成功后清除 localStorage 草稿
const detailPanelRef = ref<{
  enterEdit: () => void
  isEditing: boolean
  hasUnsavedChanges: boolean
  onSaved: () => void
} | null>(null)

// DYN-0016: 保存中状态锁，防止快速连击触发多次保存
const isSaving = ref(false)

// 过滤后的角色列表（供模板 :characters 使用，按名称和关键词过滤）
const characters = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  if (!q) return storeCharacters.value
  return storeCharacters.value.filter(
    (c: CharacterCard) =>
      (c.name || '').toLowerCase().includes(q) ||
      (Array.isArray(c.keywords) &&
        c.keywords.some((k: string) => (k || '').toLowerCase().includes(q))),
  )
})

// 当前选中角色 ID（store.currentCharacterId 可能为 null，模板需要 string）
const selectedCharacterId = computed(() => store.currentCharacterId || '')

// 默认空角色（无选中角色时的回退值，避免 DetailPanel 访问 null 报错）
const defaultCharacter = {
  id: '',
  name: '',
  avatarText: '',
  role: 'supporting' as Role,
  keywords: [] as string[],
  tags: [] as TagKind[],
  fieldGroups: [] as CharacterFieldGroup[],
}

// 当前选中角色（带空回退，确保 DetailPanel 始终拿到有效对象）
const selectedCharacter = computed(() => store.currentCharacter || defaultCharacter)

// 当前角色的字段组（映射为 DetailPanel 期望的 FieldGroupData 格式）
// Task 2: 保留 id 和 fieldKey,确保 handleSave 能匹配到原字段组,避免触发 UNIQUE 约束冲突
const selectedFieldGroups = computed<FieldGroupData[]>(() => {
  const groups: CharacterFieldGroup[] = store.currentCharacter?.fieldGroups || []
  return groups.map((g) => ({
    id: g.id,
    fieldKey: g.fieldKey,
    label: g.label || '',
    preview: g.preview || '',
    content: g.content || '',
    type: g.type || 'text',
    dialogues: g.dialogues || [],
  }))
})

// 深度创作资产提取器 Task 14: 旧 fieldGroup appearance 字符串
// 当 character.appearanceJson 为 undefined 时，DetailPanel 展示该字符串作为只读提示
const selectedLegacyAppearanceText = computed<string>(() => {
  const groups: CharacterFieldGroup[] = store.currentCharacter?.fieldGroups || []
  const appearanceGroup = groups.find((g) => g.fieldKey === 'appearance')
  return (appearanceGroup && appearanceGroup.content) || ''
})

// 组件挂载时显示首次使用引导提示（角色列表加载由 watch immediate 处理）
onMounted(() => {
  // 首次进入角色工坊时显示引导提示
  const guideKey = 'silly-guide-characters'
  if (!localStorage.getItem(guideKey)) {
    message.info('提示：左侧选择角色卡，右侧编辑角色详情；角色关系请到世界书查看')
    localStorage.setItem(guideKey, '1')
  }
})

// 项目切换时自动刷新角色列表（项目上下文绑定）
// immediate: true 使首次挂载时也触发加载，替代 onMounted 中的重复调用
watch(() => writingStore.currentProjectId, (newId) => {
  if (newId) {
    store.loadCharacters(newId).catch((err) => { message.error('加载角色列表失败：' + (err instanceof Error ? err.message : String(err))) })
  }
}, { immediate: true })

// ============================================================
// 事件处理函数
// ============================================================

// 新建角色：通过 character:create IPC 创建角色和 7 个默认字段组
// Task 3: 改用 store.createCharacter（内部调用 window.silly.character.create IPC），
// 由后端创建角色记录并初始化 7 个默认字段组，避免 saveCharacter 传入空 fieldGroups
// 导致保存时缺少默认字段组数据。
// DYN-0015: 新建前检查当前是否有未保存的修改
async function handleNewCharacter() {
  // 检查是否有未保存的修改
  if (detailPanelRef.value?.isEditing && detailPanelRef.value?.hasUnsavedChanges) {
    const confirmed = await new Promise<boolean>(resolve => {
      dialog.warning({
        title: '确认丢弃修改',
        content: '当前角色有未保存的修改，是否丢弃？',
        positiveText: '丢弃修改',
        negativeText: '取消',
        onPositiveClick: () => resolve(true),
        onNegativeClick: () => resolve(false),
      })
    })
    if (!confirmed) return
  }
  if (!writingStore.currentProjectId) {
    message.warning('请先选择一个项目')
    return
  }
  try {
    const newId = await store.createCharacter({ projectId: writingStore.currentProjectId })
    if (!newId) {
      message.error('创建角色失败，请稍后重试')
      return
    }
    // SYNC-0004: 通过 action 设置 currentCharacterId，避免直接赋值 store state
    store.setCurrentCharacterId(newId)
    message.success('已创建新角色')
  } catch (e) {
    message.error('创建角色失败，请稍后重试')
  }
}

// 导入角色：通过隐藏 file input 读取 JSON 文件并导入
function handleImportCharacter() {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = '.json'
  input.style.display = 'none'
  document.body.appendChild(input)

  input.onchange = async () => {
    const file = input.files?.[0]
    document.body.removeChild(input)
    if (!file) return

    try {
      const text = await file.text()
      const data = JSON.parse(text)
      await store.importCharacter(data)
      message.success('角色导入成功')
    } catch (e) {
      message.error('导入角色失败，请检查文件格式')
    }
  }

  input.click()
}

// 编辑角色：切换当前选中角色并进入编辑模式
// Task 8: 通过 nextTick 等待 DetailPanel 的 props 更新后,调用子组件暴露的 enterEdit 方法
// DYN-0013: 切换角色前检查当前是否有未保存的修改
async function handleEdit(id: string) {
  // 检查是否有未保存的修改（且不是切换到同一个角色）
  if (id !== store.currentCharacterId &&
      detailPanelRef.value?.isEditing && detailPanelRef.value?.hasUnsavedChanges) {
    const confirmed = await new Promise<boolean>(resolve => {
      dialog.warning({
        title: '确认丢弃修改',
        content: '当前角色有未保存的修改，是否丢弃？',
        positiveText: '丢弃修改',
        negativeText: '取消',
        onPositiveClick: () => resolve(true),
        onNegativeClick: () => resolve(false),
      })
    })
    if (!confirmed) return
  }
  // SYNC-0004: 通过 action 设置 currentCharacterId，避免直接赋值 store state
  store.setCurrentCharacterId(id)
  await nextTick()
  detailPanelRef.value?.enterEdit()
}

// 复制角色：深拷贝并生成新 ID 后保存
async function handleDuplicate(id: string) {
  const original = store.characters.find((c: CharacterCard) => c.id === id)
  if (!original) {
    message.error('未找到要复制的角色')
    return
  }

  const now = Date.now()
  // 深拷贝避免修改原对象
  const copy = JSON.parse(JSON.stringify(original))
  copy.id = `char-${now}`
  copy.name = `${original.name} (副本)`
  copy.createdAt = now
  copy.updatedAt = now

  // 字段组生成新 ID
  if (Array.isArray(copy.fieldGroups)) {
    copy.fieldGroups = copy.fieldGroups.map((fg: CharacterFieldGroup, i: number) => ({
      ...fg,
      id: `fg-${now}-${i}`,
      characterId: copy.id,
    }))
  }

  try {
    await store.saveCharacter(copy)
    // SYNC-0004: 通过 action 设置 currentCharacterId，避免直接赋值 store state
    store.setCurrentCharacterId(copy.id)
    message.success('角色已复制')
  } catch (e) {
    message.error('复制角色失败，请稍后重试')
  }
}

// 删除角色：二次确认后删除
function handleDelete(id: string) {
  dialog.warning({
    title: '确认删除',
    content: '确定要删除这个角色吗？删除后可在设置页回收站中恢复。',
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      try {
        await store.deleteCharacter(id)
        message.success('角色已删除')
      } catch (e) {
        message.error('删除角色失败，请稍后重试')
      }
    },
  })
}

// 保存当前角色到 DB（编辑模式下携带名称与字段组变更）
// deep-style-engine Task 7: payload 扩展 secrets/sceneSlices/ambiguities 深层字段
// 深度创作资产提取器 Task 14: payload 进一步扩展 7 个深度字段
// DYN-0016: isSaving 锁防止快速连击触发多次保存
async function handleSave(payload?: {
  name?: string
  role?: Role
  fieldGroups?: FieldGroupData[]
  secrets?: Array<{ content: string; exposure: SecretExposure; impact: string }>
  sceneSlices?: Array<{ trigger: string; behavior: string; language: string }>
  ambiguities?: string[]
  alias?: string
  corePersona?: string
  hiddenPersona?: string
  realPersona?: string
  thoughtFragment?: string
  reactionPattern?: string
  // null 表示用户未升级旧外貌数据，应保持 undefined 语义
  appearanceJson?: { age: string; face: string; hair: string; clothing: string; shoes: string; accessories: string; posture: string } | null
}) {
  // DYN-0016: 防止重复点击
  if (isSaving.value) return
  if (!store.currentCharacter) {
    message.warning('请先选择一个角色')
    return
  }
  isSaving.value = true
  try {
    // OMNI-H0014: 先构建草稿对象进行 IPC 保存，成功后再变更 store.currentCharacter，避免保存失败时无回滚
    const draft: CharacterCard = JSON.parse(JSON.stringify(store.currentCharacter))
    if (payload?.name !== undefined) {
      draft.name = payload.name
    }
    if (payload?.role !== undefined) {
      draft.role = payload.role
    }
    if (payload?.fieldGroups !== undefined) {
      // 捕获 charId 避免 map 闭包内使用非空断言(顶部 guard 已确保 currentCharacter 存在)
      const charId = draft?.id
      if (!charId) return
      // 保留原字段组的 id/fieldKey/characterId 等元数据，仅更新内容
      draft.fieldGroups = payload.fieldGroups.map((g) => {
        const original = (draft.fieldGroups || []).find(
          (og: CharacterFieldGroup) => og.id === g.id || og.fieldKey === g.fieldKey,
        )
        if (original) {
          return { ...original, content: g.content, preview: g.preview, dialogues: g.dialogues }
        }
        // 新字段组:补全数据库元数据字段(与 CharacterFieldGroup 类型对齐)
        const now = Date.now()
        return {
          id: g.id || `field-${now}-${Math.random().toString(36).slice(2, 8)}`,
          characterId: charId,
          fieldKey: (g.fieldKey as CharacterFieldKey) || 'coreSetting',
          label: g.label,
          preview: g.preview,
          content: g.content,
          type: g.type,
          dialogues: g.dialogues,
          createdAt: now,
          updatedAt: now,
        }
      })
    }
    // deep-style-engine Task 7: 写入深层字段（仅当 payload 携带时覆盖）
    if (payload?.secrets !== undefined) {
      draft.secrets = payload.secrets
    }
    if (payload?.sceneSlices !== undefined) {
      draft.sceneSlices = payload.sceneSlices
    }
    if (payload?.ambiguities !== undefined) {
      draft.ambiguities = payload.ambiguities
    }
    // 深度创作资产提取器 Task 14: 写入 7 个深度字段
    // 字符串字段直接覆盖；appearanceJson 为 null 时保持 undefined（旧数据未升级）
    if (payload?.alias !== undefined) {
      draft.alias = payload.alias
    }
    if (payload?.corePersona !== undefined) {
      draft.corePersona = payload.corePersona
    }
    if (payload?.hiddenPersona !== undefined) {
      draft.hiddenPersona = payload.hiddenPersona
    }
    if (payload?.realPersona !== undefined) {
      draft.realPersona = payload.realPersona
    }
    if (payload?.thoughtFragment !== undefined) {
      draft.thoughtFragment = payload.thoughtFragment
    }
    if (payload?.reactionPattern !== undefined) {
      draft.reactionPattern = payload.reactionPattern
    }
    if (payload?.appearanceJson !== undefined) {
      draft.appearanceJson =
        payload.appearanceJson === null ? undefined : payload.appearanceJson
    }
    // 先 IPC 保存，成功后再变更 store
    await store.saveCharacter(draft)
    // 保存成功，将变更同步到 store.currentCharacter
    Object.assign(store.currentCharacter, draft)
    // DYN-0014: 保存成功后清除 localStorage 草稿
    detailPanelRef.value?.onSaved?.()
    message.success('角色已保存')
  } catch (e) {
    message.error('保存角色失败，请稍后重试')
  } finally {
    isSaving.value = false
  }
}

// 导出当前角色为 JSON 文件（使用 Blob 触发浏览器下载）
async function handleExport() {
  if (!store.currentCharacterId) {
    message.warning('请先选择一个角色')
    return
  }
  try {
    const result = await store.exportCharacter(store.currentCharacterId)
    if (!result.success || !result.data) {
      message.error(result.error || '导出失败')
      return
    }

    // 使用 Blob + <a download> 触发浏览器下载（无需文件系统写入权限）
    const blob = new Blob([JSON.stringify(result.data, null, 2)], {
      type: 'application/json',
    })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${result.data.name || 'character'}.json`
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    message.success('角色已导出')
  } catch (e) {
    message.error('导出角色失败，请稍后重试')
  }
}

// 生成世界书条目（保存角色时已自动生成，此处仅提示用户）
function handleGenerateWorldbook() {
  message.info('保存角色时已自动生成对应的世界书条目')
}

// 搜索框输入：更新 searchQuery 以过滤角色列表
function handleToolbarSearch(detail: { query: string }) {
  searchQuery.value = detail.query || ''
}

// 通过原生 DOM 监听 CharacterToolbar 冒泡的 CustomEvent
const onToolbarSearch = (e: Event) => {
  const detail = (e as CustomEvent).detail as { query: string }
  handleToolbarSearch(detail)
}

// 使用 AbortController 统一管理原生 DOM 监听器
const abortController = new AbortController()

onMounted(() => {
  const rootEl = instance?.proxy?.$el as HTMLElement | undefined
  if (!rootEl) return
  rootEl.addEventListener('toolbar-search', onToolbarSearch, {
    signal: abortController.signal,
  })
})

onUnmounted(() => {
  abortController.abort()
})
</script>

<style scoped>
.character-workshop {
  display: flex;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--bg-base-default);
}

.character-grid-panel {
  /* 左侧角色卡列表：单列，宽度容纳卡片+合适留白 */
  width: var(--width-character-grid-panel);
  flex-shrink: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
}

.detail-toggle {
  width: var(--size-icon-md);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: var(--bg-base-tertiary);
  border-left: 1px solid var(--border-neutral-l1);
  border-right: 1px solid var(--border-neutral-l1);
  color: var(--icon-secondary);
  cursor: pointer;
  padding: 0;
  transition: background var(--duration-fast) var(--ease-out),
    color var(--duration-fast) var(--ease-out);
  z-index: 1;
}

.detail-toggle:hover {
  background: var(--bg-overlay-l2);
  color: var(--icon-default);
}

.detail-toggle svg {
  transition: transform var(--duration-normal) var(--ease-out);
}

.detail-toggle.collapsed svg {
  transform: rotate(180deg);
}

.detail-panel {
  /* 详情面板占据剩余空间，展开角色卡详细内容 */
  flex: 1;
  min-width: 0;
  transition: flex var(--duration-normal) var(--ease-out),
    opacity var(--duration-normal) var(--ease-out);
  overflow: hidden;
}

.detail-panel.collapsed {
  flex: 0;
  opacity: 0;
}
</style>
