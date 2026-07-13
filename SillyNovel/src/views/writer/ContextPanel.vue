<template>
  <div class="context" :class="{ collapsed }">
    <div class="context-header">
      <h3>上下文面板</h3>
      <button type="button" class="context-collapse-btn" title="折叠面板" @click="$emit('collapse')">
        <svg class="icon-16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="m15 18-6-6 6-6" />
        </svg>
      </button>
    </div>
    <div class="context-body">
      <!-- Active World Book Entries -->
      <div class="context-section">
        <div class="context-section-title">活跃世界书条目</div>
        <!-- P1-02: 最近一次续写注入状态(仅续写触发后显示,初始隐藏) -->
        <div
          v-if="worldbookStore.lastInjectionStatus"
          class="wb-injection-status"
          :class="{ 'is-empty': worldbookStore.lastInjectionStatus.count === 0 }"
        >
          <template v-if="worldbookStore.lastInjectionStatus.count > 0">
            本次注入 {{ worldbookStore.lastInjectionStatus.count }} 条世界书条目
          </template>
          <template v-else>
            本次续写未注入世界书条目
          </template>
        </div>
        <div
          v-for="entry in entries"
          :key="entry.id"
          class="wb-entry"
          :class="{ injected: entry.injected, expanded: expandedEntries.includes(entry.id) }"
        >
          <div class="wb-entry-row" @click="toggleEntry(entry.id)">
            <svg class="wb-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
            <div class="wb-entry-title">{{ entry.title }}</div>
            <span v-if="entry.injected" class="injected-dot-static"></span>
          </div>
          <div class="wb-keywords">
            <span v-for="(kw, i) in entry.keywords" :key="i" class="keyword-badge">{{ kw }}</span>
          </div>
          <div class="wb-entry-desc">{{ entry.desc }}</div>
        </div>
      </div>

      <!-- Scene Characters -->
      <div class="context-section">
        <div class="context-section-title">场景角色</div>
        <div class="scene-characters">
          <div v-for="char in characters" :key="char.name" class="char-card">
            <div class="char-avatar" :class="char.cls">{{ char.avatar }}</div>
            <div class="char-info">
              <span class="char-name">{{ char.name }}</span>
              <span class="char-role">{{ char.role }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- Current Style Role -->
      <div class="context-section">
        <div class="context-section-title">当前风格角色</div>
        <div class="style-card">
          <div class="style-card-header">
            <div class="style-icon">
              <svg class="icon-20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
                <path d="m15 5 4 4" />
              </svg>
            </div>
            <span class="style-name">{{ styleRole.name }}</span>
          </div>
          <div class="style-meta">{{ styleRole.meta }}</div>
          <div class="style-tags">
            <span v-for="(tag, i) in styleRole.tags" :key="i" class="style-tag">{{ tag }}</span>
          </div>
        </div>
      </div>

      <!-- C15/C16: 分支结果卡片展示与采用入口（仅在存在分支时渲染） -->
      <BranchPanel />

      <!-- S-04: AI 写作建议面板（分析当前章节的剧情矛盾与角色偏离） -->
      <WritingSuggestionsPanel />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { useWritingStore } from '@/stores/writing'
import { useWorldbookStore } from '@/stores/worldbook'
import { useCharacterStore } from '@/stores/character'
import { useStyleStore } from '@/stores/style'
// C15: 引入分支结果面板组件（仅在存在分支时渲染卡片列表）
import BranchPanel from './BranchPanel.vue'
// S-04: 引入 AI 写作建议面板组件（调用 ai:analyze-writing IPC）
import WritingSuggestionsPanel from './WritingSuggestionsPanel.vue'

interface Props {
  collapsed?: boolean
}

withDefaults(defineProps<Props>(), {
  collapsed: false,
})

defineEmits<{
  collapse: []
}>()

// 写作 store（获取当前章节信息与编辑器内容，用于场景状态展示与角色"在场"判断）
const store = useWritingStore()
// 世界书 store（活跃条目）
const worldbookStore = useWorldbookStore()
// 角色 store（场景角色）
const characterStore = useCharacterStore()
// 风格 store（当前风格角色）
const styleStore = useStyleStore()

interface WbEntry {
  id: string
  title: string
  injected: boolean
  keywords: string[]
  desc: string
}

/**
 * 活跃世界书条目（从 worldbookStore 加载真实数据）
 * 仅展示 triggered=true 的条目，映射字段：injected←triggered, desc←content
 */
const entries = computed<WbEntry[]>(() =>
  worldbookStore.entries
    .filter((e: any) => e.triggered)
    .map((e: any) => ({
      id: e.id,
      title: e.title || '未命名条目',
      injected: !!e.triggered,
      keywords: Array.isArray(e.keywords) ? e.keywords : [],
      desc: e.content || '',
    }))
)

/**
 * 场景角色（从 characterStore 加载真实数据）
 * "在场"判断：角色名出现在当前 editorContent 中视为在场
 * cls 按 index 轮转 char-a/char-b/char-c（与模板中 .char-avatar.char-a/b/c 样式对应）
 */
const characters = computed(() => {
  const content = store.editorContent || ''
  const clsPool = ['char-a', 'char-b', 'char-c']
  return characterStore.characters
    .filter((c: any) => c.name && content.includes(c.name))
    .map((c: any, i: number) => ({
      name: c.name,
      // avatarText 为空时取名字首字作为头像文字
      avatar: c.avatarText || c.name.charAt(0),
      cls: clsPool[i % clsPool.length],
      // role 字段为角色定位（protagonist/supporting/antagonist），转中文展示
      role: roleToLabel(c.role),
    }))
})

/** 角色枚举转中文标签 */
function roleToLabel(role: string | undefined): string {
  switch (role) {
    case 'protagonist': return '主角 · 视角人物'
    case 'supporting': return '配角'
    case 'antagonist': return '反派'
    default: return '角色'
  }
}

/**
 * 当前风格角色（从 styleStore 加载真实数据）
 * 无选中风格卡时返回默认占位对象，确保模板访问 .name/.meta/.tags 不报错
 */
const styleRole = computed(() => {
  const style = styleStore.currentStyle
  if (!style) {
    return {
      name: '默认风格',
      meta: `当前章节：${store.activeChapter}。尚未选择风格卡，请在风格实验室选择或创建风格角色。`,
      tags: [] as string[],
    }
  }
  return {
    name: style.name,
    meta: style.description || `当前章节：${store.activeChapter}。`,
    tags: styleTagsFromParameters(style.parameters),
  }
})

/** 从风格卡参数派生展示标签（temperature/topP 等） */
function styleTagsFromParameters(params: any): string[] {
  if (!params) return []
  const tags: string[] = []
  if (typeof params.temperature === 'number') tags.push(`温度 ${params.temperature}`)
  if (typeof params.topP === 'number') tags.push(`TopP ${params.topP}`)
  return tags
}

const expandedEntries = ref<string[]>([])

function toggleEntry(id: string) {
  if (expandedEntries.value.includes(id)) {
    expandedEntries.value = expandedEntries.value.filter((v) => v !== id)
  } else {
    expandedEntries.value = [...expandedEntries.value, id]
  }
}

// 组件挂载时从 DB 加载真实数据（worldbook/character/style）
// 显式传入当前项目 ID，确保数据与当前项目上下文绑定
// 加载失败时各 store 内部已捕获异常并回退为空数组，不影响面板渲染
onMounted(async () => {
  try {
    const pid = store.currentProjectId
    await Promise.all([
      worldbookStore.loadEntries(pid),
      characterStore.loadCharacters(pid),
      styleStore.loadStyleCards(pid),
    ])
  } catch (e) {
    // 任意加载失败均不影响面板基础渲染，静默处理
    console.error('[ContextPanel] 加载上下文数据失败:', e)
  }
})

// 项目切换时重新加载上下文数据（worldbook/character/style），保证面板与当前项目同步
watch(() => store.currentProjectId, async (newId) => {
  if (newId) {
    try {
      await Promise.all([
        worldbookStore.loadEntries(newId),
        characterStore.loadCharacters(newId),
        styleStore.loadStyleCards(newId),
      ])
    } catch (e) {
      console.error('[ContextPanel] 切换项目后加载上下文数据失败:', e)
    }
  }
})
</script>

<style scoped>
.context {
  display: flex;
  flex-direction: column;
  background: var(--bg-base-secondary);
  border-left: 1px solid var(--border-neutral-l1);
  overflow: hidden;
  transition: width 0.25s ease, padding 0.25s ease, opacity 0.2s ease;
}

.context.collapsed {
  width: 0;
  padding: 0;
  overflow: hidden;
  border-left: none;
  opacity: 0;
}

.context-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-12) var(--spacer-12) var(--spacer-8);
  user-select: none;
}

.context-header h3 {
  font-size: var(--heading-3xs-font-size);
  font-weight: 600;
  color: var(--text-secondary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

.context-collapse-btn {
  width: var(--size-icon-lg);
  height: var(--size-icon-lg);
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-4);
  border: none;
  background: transparent;
  color: var(--icon-tertiary);
  cursor: pointer;
  transition: background 0.15s, color 0.15s;
}

.context-collapse-btn:hover {
  background: var(--bg-overlay-l2);
  color: var(--icon-default);
}

.context-body {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacer-8) var(--spacer-12);
}

.context-body::-webkit-scrollbar {
  width: var(--width-scrollbar);
}

.context-body::-webkit-scrollbar-thumb {
  background: transparent;
  border-radius: var(--radius-scrollbar-thumb);
}

.context-body:hover::-webkit-scrollbar-thumb {
  background: var(--border-neutral-l2);
}

.context-section {
  margin-bottom: var(--spacer-16);
}

.context-section-title {
  font-size: var(--body-xs-font-size);
  font-weight: 600;
  color: var(--text-tertiary);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  margin-bottom: var(--spacer-8);
}

/* P1-02: 最近一次续写注入状态提示(count>0 用 secondary,count=0 用 tertiary 淡化) */
.wb-injection-status {
  font-size: var(--body-xs-font-size);
  color: var(--text-secondary);
  padding: var(--spacer-4) var(--spacer-10);
  margin-bottom: var(--spacer-8);
  border-radius: var(--radius-4);
  background: var(--bg-overlay-l1);
  line-height: var(--body-sm-line-height);
}

.wb-injection-status.is-empty {
  color: var(--text-tertiary);
  opacity: 0.7;
}

/* World book entries — default collapsed */
.wb-entry {
  padding: var(--spacer-8) var(--spacer-10);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-4);
  border-left: var(--border-wb-entry) solid var(--border-neutral-l1);
  margin-bottom: var(--spacer-6);
}

.wb-entry.injected {
  border-left-color: var(--bg-brand);
  background: var(--bg-brand-popup);
}

.wb-entry-row {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
  cursor: pointer;
}

.wb-chevron {
  width: var(--size-icon-xs);
  height: var(--size-icon-xs);
  color: var(--icon-tertiary);
  flex-shrink: 0;
  transition: transform 0.15s ease;
}

.wb-entry.expanded .wb-chevron {
  transform: rotate(180deg);
}

.wb-entry-title {
  font-size: var(--body-sm-strong-font-size);
  color: var(--text-default);
}

.wb-entry-desc {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  line-height: var(--body-sm-line-height);
  margin-bottom: var(--spacer-6);
  max-height: 0;
  overflow: hidden;
  opacity: 0;
  transition: max-height 0.2s ease, opacity 0.2s ease, margin 0.2s ease;
}

.wb-entry.expanded .wb-entry-desc {
  max-height: var(--max-height-collapsed);
  opacity: 1;
  margin-top: var(--spacer-6);
}

.wb-keywords {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacer-4);
  max-height: 0;
  overflow: hidden;
  opacity: 0;
  transition: max-height 0.2s ease, opacity 0.2s ease;
}

.wb-entry.injected .wb-keywords,
.wb-entry.expanded .wb-keywords {
  max-height: var(--max-height-collapsed);
  opacity: 1;
}

.keyword-badge {
  display: inline-flex;
  align-items: center;
  padding: var(--padding-keyword-y) var(--padding-keyword-x);
  border-radius: var(--radius-full);
  font-size: var(--font-size-keyword-badge);
  font-weight: 600;
  background: var(--bg-overlay-l3);
  color: var(--text-secondary);
  border: 1px solid var(--border-neutral-l1);
}

.wb-entry.injected .keyword-badge {
  border-color: var(--bg-brand);
  color: var(--icon-brand);
}

.injected-dot-static {
  width: var(--size-dot);
  height: var(--size-dot);
  border-radius: 50%;
  background: var(--bg-brand);
  flex-shrink: 0;
  margin-left: auto;
}

/* Scene characters */
.scene-characters {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
}

.char-card {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
  padding: var(--spacer-8);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-4);
  cursor: pointer;
  transition: background 0.15s;
}

.char-card:hover {
  background: var(--bg-overlay-l2);
}

.char-avatar {
  width: var(--size-avatar-md);
  height: var(--size-avatar-md);
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--body-sm-strong-font-size);
  font-weight: 600;
  color: var(--text-onbrand);
  flex-shrink: 0;
}

.char-avatar.char-a {
  background: var(--accent-blue);
}

.char-avatar.char-b {
  background: var(--accent-coral);
}

.char-avatar.char-c {
  background: var(--accent-teal);
}

.char-info {
  display: flex;
  flex-direction: column;
}

.char-name {
  font-size: var(--body-sm-strong-font-size);
  color: var(--text-default);
}

.char-role {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
}

/* Style role card */
.style-card {
  padding: var(--spacer-10);
  background: var(--bg-overlay-l1);
  border-radius: var(--radius-6);
  border: 1px solid var(--border-neutral-l1);
}

.style-card-header {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
  margin-bottom: var(--spacer-8);
}

.style-icon {
  width: var(--size-icon-xl);
  height: var(--size-icon-xl);
  border-radius: var(--radius-4);
  background: var(--bg-brand-popup);
  color: var(--icon-brand);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.style-name {
  font-size: var(--body-sm-strong-font-size);
  color: var(--text-default);
}

.style-meta {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  line-height: var(--body-sm-line-height);
}

.style-tags {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacer-4);
  margin-top: var(--spacer-8);
}

.style-tag {
  padding: var(--padding-keyword-y) var(--padding-keyword-x);
  border-radius: var(--radius-full);
  font-size: var(--font-size-keyword-badge);
  background: var(--bg-overlay-l2);
  color: var(--text-secondary);
}

.icon-16 {
  width: var(--size-icon-md);
  height: var(--size-icon-md);
}

.icon-20 {
  width: var(--spacer-20);
  height: var(--spacer-20);
}
</style>
