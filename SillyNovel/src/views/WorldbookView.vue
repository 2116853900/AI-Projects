<template>
  <div class="main-content">
    <!-- LEFT PANEL — TREE -->
    <div class="left-panel">
      <LeftHeader v-model="searchValue" @filter="onFilter" />

      <div class="left-actions">
        <button class="ui-btn-primary" type="button" @click="onNewEntry">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
            <path d="M8 2v12M2 8h12" />
          </svg>
          新建条目
        </button>
        <!-- SubTask 5.1: P2 关系新建按钮 -->
        <button class="ui-btn-ghost" type="button" @click="onNewRelation">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
            <path d="M5 4h8M5 8h8M5 12h8" />
            <circle cx="3" cy="4" r="1" />
            <circle cx="3" cy="8" r="1" />
            <circle cx="3" cy="12" r="1" />
          </svg>
          新建关系
        </button>
        <!-- Task 13: AI 提取条目按钮 -->
        <button class="ui-btn-ghost" type="button" :disabled="isExtracting" @click="onExtractFromText">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
            <path d="M14 2v4M14 2h-4M14 2l-5 5M2 14v-4M2 14h4M2 14l5-5" />
          </svg>
          {{ isExtracting ? '提取中...' : 'AI 提取条目' }}
        </button>
      </div>

      <div class="left-tree scrollable">
        <!-- Task 69: 加载/错误/空 三态 -->
        <div v-if="treeLoading" class="tree-loading">
          <n-spin size="medium" />
        </div>
        <div v-else-if="treeError" class="tree-error">
          <span class="tree-error-text">{{ treeError }}</span>
          <n-button size="small" @click="retryLoadEntries">重试</n-button>
        </div>
        <template v-else>
          <div v-if="tree.length === 0" class="ui-empty-state">
            暂无世界书条目，点击工具栏创建新条目
          </div>
          <template v-for="group in tree" :key="group.label">
            <TreeDivider :label="group.label" :count="group.count" :priority="group.priority" />
            <div class="tree-children">
              <TreeEntry
                v-for="entry in group.children"
                :key="entry.id"
                :id="entry.id"
                :label="entry.label"
                :priority="entry.priority"
                :selected="entry.selected"
                :triggered="entry.triggered"
                :badge="entry.badge"
                @select="onSelectChild(entry)"
              />
            </div>
          </template>
        </template>
      </div>
    </div>

    <!-- RIGHT PANEL — DETAIL -->
    <!-- SubTask 5.4: P2 关系编辑器(选中关系时显示) -->
    <div v-if="currentRelation" class="right-panel">
      <div class="right-header">
        <div class="relation-title">{{ relationTitle }}</div>
      </div>

      <div class="right-body scrollable">
        <!-- 角色 A -->
        <div class="section">
          <div class="section-label">角色 A</div>
          <select
            class="ui-select"
            aria-label="角色 A"
            :value="currentRelation.charAId"
            @change="onRelationCharChange('A', $event)"
          >
            <option value="">— 请选择 —</option>
            <option v-for="c in characterOptions" :key="c.id" :value="c.id">{{ c.label }}</option>
          </select>
        </div>

        <!-- 角色 B -->
        <div class="section">
          <div class="section-label">角色 B</div>
          <select
            class="ui-select"
            aria-label="角色 B"
            :value="currentRelation.charBId"
            @change="onRelationCharChange('B', $event)"
          >
            <option value="">— 请选择 —</option>
            <option v-for="c in characterOptions" :key="c.id" :value="c.id">{{ c.label }}</option>
          </select>
        </div>

        <!-- 公众互动模式 -->
        <div class="section">
          <div class="section-label">公众互动模式</div>
          <textarea
            v-model="relationPublicPattern"
            class="ui-textarea"
            aria-label="公众互动模式"
            rows="3"
            placeholder="例：表面客气、公开场合的互动方式..."
          ></textarea>
        </div>

        <!-- 私人互动模式 -->
        <div class="section">
          <div class="section-label">私人互动模式</div>
          <textarea
            v-model="relationPrivatePattern"
            class="ui-textarea"
            aria-label="私人互动模式"
            rows="3"
            placeholder="例：私下真实互动方式..."
          ></textarea>
        </div>

        <!-- 历史惯性动作 -->
        <div class="section">
          <div class="section-label">
            历史惯性动作
            <span class="section-label-note">不可违背的连线惯性</span>
          </div>
          <textarea
            v-model="relationInertiaAction"
            class="ui-textarea"
            aria-label="历史惯性动作"
            rows="2"
            placeholder="例：遇到对方时下意识退后一步..."
          ></textarea>
        </div>
      </div>

      <RightFooter @save="onSaveRelation" @delete="onDeleteRelation" @export="onExportRelation" />
    </div>

    <!-- 条目编辑器(未选中关系时显示) -->
    <div v-else class="right-panel">
      <div class="right-header">
        <RightTitleInput v-model="entryTitle" />
        <RightTriggeredBadge text="注入中" :triggered="triggered" />
      </div>

      <div class="right-meta">
        <div class="meta-field">
          <span class="meta-label">优先级</span>
          <MetaSelect v-model="priority" :options="priorityOptions" />
        </div>
        <div class="separator-v"></div>
        <div class="meta-field">
          <span class="meta-label">注入位置</span>
          <MetaSelect v-model="injectPos" :options="injectPosOptions" />
        </div>
        <div class="separator-v"></div>
        <div class="meta-field">
          <span class="meta-label">生效范围</span>
          <MetaSelect v-model="scope" :options="scopeOptions" />
        </div>
      </div>

      <div class="right-body scrollable">
        <!-- Keywords -->
        <div class="section">
          <div class="section-label">触发关键词</div>
          <KeywordChips
            :keywords="keywords"
            @remove="onRemoveKeyword"
            @add="onAddKeyword"
          />
        </div>

        <!-- Content -->
        <div class="section">
          <div class="section-label">条目内容</div>
          <ContentTextarea v-model="content" @autosave="onAutosave" />
        </div>

        <!-- SubTask 5.3: P0 典型环境典型行为 -->
        <div v-if="isP0" class="section">
          <div class="section-label">
            典型环境典型行为
            <span class="section-label-note">恩格斯式社会逻辑</span>
          </div>
          <textarea
            v-model="typicalBehavior"
            class="ui-textarea"
            aria-label="典型环境典型行为"
            rows="3"
            placeholder="例：在该环境中人物必然表现出的典型行为模式..."
          ></textarea>
        </div>

        <!-- SubTask 5.2: P1 场景标签 -->
        <div v-if="isP1" class="section">
          <div class="section-label">场景标签</div>
          <input
            v-model="sceneTag"
            class="ui-input"
            aria-label="场景标签"
            placeholder="例：腐败的医院"
          />
        </div>

        <!-- SubTask 5.2: P1 触发行为列表编辑器 -->
        <div v-if="isP1" class="section">
          <div class="section-label">触发行为</div>
          <div class="behavior-list">
            <div
              v-for="(_, i) in triggerBehaviors"
              :key="i"
              class="behavior-row"
            >
              <input
                v-model="triggerBehaviors[i]"
                class="ui-input behavior-input"
                :aria-label="`触发行为 ${i + 1}`"
                placeholder="例：进入场景时触发咳嗽"
              />
              <button class="behavior-remove" type="button" @click="onRemoveBehavior(i)">×</button>
            </div>
            <button class="behavior-add" type="button" @click="onAddBehavior">+ 添加行为</button>
          </div>
        </div>

        <!-- deep-style-engine Task 7: 氛围 / 叙事功能 / 隐喻 -->
        <div class="section">
          <div class="section-label">氛围</div>
          <textarea
            v-model="atmosphere"
            class="ui-textarea"
            aria-label="氛围"
            rows="2"
            placeholder="例：阴郁、潮湿、压抑..."
          ></textarea>
        </div>

        <div class="section">
          <div class="section-label">叙事功能</div>
          <textarea
            v-model="narrativeFunction"
            class="ui-textarea"
            aria-label="叙事功能"
            rows="2"
            placeholder="例：推动情节、塑造氛围、交代背景..."
          ></textarea>
        </div>

        <div class="section">
          <div class="section-label">
            隐喻
            <span class="section-label-note">仅用于作者参考，不注入 AI 上下文</span>
          </div>
          <textarea
            v-model="metaphor"
            class="ui-textarea"
            aria-label="隐喻"
            rows="2"
            placeholder="例：雨水象征洗刷与重生..."
          ></textarea>
        </div>

        <!-- 深度创作资产提取器 Task 15: 文明逻辑(可选,仅异质文明设定填写) -->
        <div class="section">
          <div class="section-label">
            文明逻辑
            <span class="section-label-note">可选，仅异质文明设定填写</span>
          </div>
          <textarea
            v-model="civilizationLogic"
            class="ui-textarea"
            aria-label="文明逻辑"
            rows="2"
            placeholder="例：异质文明的底层运作逻辑、技术原理与社会组织方式..."
          ></textarea>
        </div>

        <!-- Inject Counter — Mini Bar Chart -->
        <div class="section">
          <div class="section-label">注入统计</div>
          <InjectChart :bars="injectStats" :labels="chapterLabels" />
        </div>
      </div>

      <RightFooter @save="onSave" @delete="onDelete" @export="onExport" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, h, onMounted, onUnmounted, ref, watch } from 'vue'
import { useMessage, useDialog, NInput, NSpin, NButton } from 'naive-ui'
import { useWorldbookStore } from '@/stores/worldbook'
import { useWritingStore } from '@/stores/writing'
import { useCharacterStore } from '@/stores/character'
import { reportError } from '@/utils/errorReport'
// Task 115: 导入 WorldbookRelation 类型,替代 draftRelation 的 any
import type { WorldbookRelation } from '../../electron-main/types/worldbook'
import LeftHeader from './worldbook/LeftHeader.vue'
import TreeDivider from './worldbook/TreeDivider.vue'
import TreeEntry from './worldbook/TreeEntry.vue'
import RightTitleInput from './worldbook/RightTitleInput.vue'
import RightTriggeredBadge from './worldbook/RightTriggeredBadge.vue'
import MetaSelect from './worldbook/MetaSelect.vue'
import KeywordChips from './worldbook/KeywordChips.vue'
import ContentTextarea from './worldbook/ContentTextarea.vue'
import InjectChart from './worldbook/InjectChart.vue'
import RightFooter from './worldbook/RightFooter.vue'

// === 类型定义 ===
type Priority = 'p0' | 'p1' | 'p2'
type InjectPos = 'system' | 'author_note'
type Scope = 'global' | 'chapters'

interface TreeChildEntry {
  id: string
  label: string
  priority: Priority
  // SubTask 5.1: 区分条目与关系,决定点击时调用 onSelectEntry 还是 onSelectRelation
  kind?: 'entry' | 'relation'
  selected?: boolean
  triggered?: boolean
  badge?: string
}

interface TreeGroup {
  label: string
  count: number | string
  // §7 阶段 3 任务 3:分组对应的优先级,作为拖拽分组的目标值传给 TreeDivider
  priority: Priority
  children: TreeChildEntry[]
}

// NaiveUI 离散 API（无需 Provider 组件即可在任意位置使用 message/dialog）
const message = useMessage()
const dialog = useDialog()

// 世界书 store
const store = useWorldbookStore()
const writingStore = useWritingStore()
// SubTask 5.5: 角色卡 store — 为 P2 关系编辑器提供角色下拉选择
const characterStore = useCharacterStore()

// 当前项目 ID（新建条目时填充 projectId）
const currentProjectId = ref<string>('')

// Task 13: AI 提取条目 loading 状态
const isExtracting = ref(false)

// Task 69: 左侧树加载/错误三态
const treeLoading = ref(false)
const treeError = ref('')

// SubTask 5.1/5.4: 当前选中的关系 ID(与 currentEntryId 互斥)
const selectedRelationId = ref<string | null>(null)
// SubTask 5.4: 草稿关系(新建关系尚未持久化时使用,因 IPC 要求角色信息完整才允许创建)
// Task 115: 替换 any 为 WorldbookRelation | null
const draftRelation = ref<WorldbookRelation | null>(null)

// === 显示文字 ↔ 存储值 的映射表 ===

// 优先级映射
const priorityLabelMap: Record<Priority, string> = {
  p0: 'P0 — 核心',
  p1: 'P1 — 重要',
  p2: 'P2 — 参考',
}
const labelToPriorityMap: Record<string, Priority> = {
  'P0 — 核心': 'p0',
  'P1 — 重要': 'p1',
  'P2 — 参考': 'p2',
}

// 注入位置映射
const injectPosLabelMap: Record<InjectPos, string> = {
  author_note: "Author's Note",
  system: 'System Prompt',
}
const labelToInjectPosMap: Record<string, InjectPos> = {
  "Author's Note": 'author_note',
  'System Prompt': 'system',
}

// 生效范围映射
const scopeLabelMap: Record<Scope, string> = {
  global: '全局',
  chapters: '指定章节',
}
const labelToScopeMap: Record<string, Scope> = {
  '全局': 'global',
  '指定章节': 'chapters',
}

// === 数据绑定（从 store 派生） ===

// 搜索词 — 双向绑定到 store.searchQuery
const searchValue = computed({
  get: () => store.searchQuery,
  set: (val: string) => { store.searchQuery = val },
})

// 树状分组结构 — 从 store.filteredEntries 派生，按优先级分组
// SubTask 5.1: P2 分区改为显示关系连线列表(从 store.relations 读取),而非 worldbook entries
const tree = computed<TreeGroup[]>(() => {
  const groups: Record<Priority, TreeChildEntry[]> = { p0: [], p1: [], p2: [] }
  // P0/P1: 来自 worldbook entries
  for (const entry of store.filteredEntries) {
    const priority = (entry.priority as Priority) || 'p2'
    // P2 条目不再在左侧树显示(P2 分区改为关系列表),仅处理 p0/p1
    if (priority === 'p2') continue
    if (!groups[priority]) continue
    groups[priority].push({
      id: entry.id,
      label: entry.title || '(未命名)',
      priority,
      kind: 'entry',
      selected: entry.id === store.currentEntryId,
      triggered: store.triggeredIds.includes(entry.id),
      badge: `${(entry.keywords || []).length} 词`,
    })
  }
  // P2: 来自 store.relations(关系连线),每条显示 {charAName} ↔ {charBName}
  for (const rel of store.relations) {
    groups.p2.push({
      id: rel.id,
      label: `${rel.charAName || '(未选)'} ↔ ${rel.charBName || '(未选)'}`,
      priority: 'p2',
      kind: 'relation',
      selected: rel.id === selectedRelationId.value,
    })
  }
  // 草稿关系(尚未持久化)也加入 P2 分区,确保新建后立即可见可编辑
  if (draftRelation.value) {
    groups.p2.push({
      id: '__draft__',
      label: `${draftRelation.value.charAName || '(未选)'} ↔ ${draftRelation.value.charBName || '(未选)'}`,
      priority: 'p2',
      kind: 'relation',
      selected: true,
    })
  }
  return (['p0', 'p1', 'p2'] as Priority[]).map(p => ({
    label: priorityLabelMap[p],
    count: groups[p].length,
    priority: p,
    children: groups[p],
  })).filter(g => g.children.length > 0)
})

// 标题 — 双向绑定到 store.currentEntry.title
const entryTitle = computed({
  get: () => store.currentEntry?.title ?? '',
  set: (val: string) => {
    if (store.currentEntry) store.currentEntry.title = val
  },
})

// 优先级选项与双向绑定
const priorityOptions = ['P0 — 核心', 'P1 — 重要', 'P2 — 参考']
const priority = computed({
  get: () => priorityLabelMap[(store.currentEntry?.priority as Priority) || 'p2'] || 'P2 — 参考',
  set: (val: string) => {
    if (store.currentEntry) {
      store.currentEntry.priority = labelToPriorityMap[val] || 'p2'
    }
  },
})

// 注入位置选项与双向绑定
const injectPosOptions = ["Author's Note", 'System Prompt']
const injectPos = computed({
  get: () => injectPosLabelMap[(store.currentEntry?.injectPos as InjectPos) || 'system'] || 'System Prompt',
  set: (val: string) => {
    if (store.currentEntry) {
      store.currentEntry.injectPos = labelToInjectPosMap[val] || 'system'
    }
  },
})

// 生效范围选项与双向绑定
const scopeOptions = ['全局', '指定章节']
const scope = computed({
  get: () => scopeLabelMap[(store.currentEntry?.scope as Scope) || 'global'] || '全局',
  set: (val: string) => {
    if (store.currentEntry) {
      store.currentEntry.scope = labelToScopeMap[val] || 'global'
    }
  },
})

// 关键词列表（从 store.currentEntry 派生，由事件处理函数直接修改）
const keywords = computed(() => store.currentEntry?.keywords ?? [])

// 内容 — 双向绑定到 store.currentEntry.content
const content = computed({
  get: () => store.currentEntry?.content ?? '',
  set: (val: string) => {
    if (store.currentEntry) store.currentEntry.content = val
  },
})

// deep-style-engine Task 7: 氛围 / 叙事功能 / 隐喻 双向绑定
// 注：function 是 JS 保留字，故 computed 名使用 narrativeFunction
const atmosphere = computed({
  get: () => store.currentEntry?.atmosphere ?? '',
  set: (val: string) => {
    if (store.currentEntry) store.currentEntry.atmosphere = val
  },
})

const narrativeFunction = computed({
  get: () => store.currentEntry?.function ?? '',
  set: (val: string) => {
    if (store.currentEntry) store.currentEntry.function = val
  },
})

const metaphor = computed({
  get: () => store.currentEntry?.metaphor ?? '',
  set: (val: string) => {
    if (store.currentEntry) store.currentEntry.metaphor = val
  },
})

// 深度创作资产提取器 Task 15: 文明逻辑双向绑定(可选,仅异质文明设定填写)
// 序列化到数据库 civilization_logic 列(由 db:worldbook:save IPC 自动映射)
const civilizationLogic = computed({
  get: () => store.currentEntry?.civilizationLogic ?? '',
  set: (val: string) => {
    if (store.currentEntry) store.currentEntry.civilizationLogic = val
  },
})

// === SubTask 5.2/5.3: P0/P1 三级架构新增字段双向绑定 ===

// P0 典型环境典型行为(恩格斯式社会逻辑)
const typicalBehavior = computed({
  get: () => store.currentEntry?.typicalBehavior ?? '',
  set: (val: string) => {
    if (store.currentEntry) store.currentEntry.typicalBehavior = val
  },
})

// P1 场景标签(强制形容词+地点,如"腐败的医院")
const sceneTag = computed({
  get: () => store.currentEntry?.sceneTag ?? '',
  set: (val: string) => {
    if (store.currentEntry) store.currentEntry.sceneTag = val
  },
})

// P1 触发行为列表(数组,支持增删改)
const triggerBehaviors = computed({
  get: () => store.currentEntry?.triggerBehaviors ?? [],
  set: (val: string[]) => {
    if (store.currentEntry) store.currentEntry.triggerBehaviors = val
  },
})

// 当前条目优先级判断 — 驱动 P0/P1 字段的条件渲染
const isP0 = computed(() => (store.currentEntry?.priority as Priority) === 'p0')
const isP1 = computed(() => (store.currentEntry?.priority as Priority) === 'p1')

// === SubTask 5.4: P2 关系编辑器状态 ===

// 当前选中的关系(草稿优先,其次按 selectedRelationId 查找)
const currentRelation = computed(() => {
  if (draftRelation.value) return draftRelation.value
  if (selectedRelationId.value) {
    // Task 115: 移除 any 注解,TypeScript 从 WorldbookRelation[] 自动推断 r 类型
    return store.relations.find(r => r.id === selectedRelationId.value) || null
  }
  return null
})

// 关系编辑器标题
const relationTitle = computed(() => {
  const r = currentRelation.value
  if (!r) return ''
  return `${r.charAName || '(未选)'} ↔ ${r.charBName || '(未选)'}`
})

// 角色下拉选项(从 characterStore.characters 派生)
const characterOptions = computed(() =>
  // Task 115: 移除 any 注解,TypeScript 从 CharacterCard[] 自动推断 c 类型
  characterStore.characters.map(c => ({ id: c.id, label: c.name || '(未命名)' }))
)

// 关系字段双向绑定(直接读写 currentRelation)
const relationPublicPattern = computed({
  get: () => currentRelation.value?.publicPattern ?? '',
  set: (val: string) => {
    if (currentRelation.value) currentRelation.value.publicPattern = val
  },
})

const relationPrivatePattern = computed({
  get: () => currentRelation.value?.privatePattern ?? '',
  set: (val: string) => {
    if (currentRelation.value) currentRelation.value.privatePattern = val
  },
})

const relationInertiaAction = computed({
  get: () => currentRelation.value?.inertiaAction ?? '',
  set: (val: string) => {
    if (currentRelation.value) currentRelation.value.inertiaAction = val
  },
})

// 触发态 — 当前条目是否处于注入触发状态（驱动 RightTriggeredBadge 脉冲）
const triggered = computed(() =>
  store.currentEntry ? store.triggeredIds.includes(store.currentEntry.id) : false
)

// 注入统计柱状图数据 — 从 store.currentEntry.injectStats 派生
const injectStats = computed(() => {
  const stats = store.currentEntry?.injectStats
  if (!Array.isArray(stats) || stats.length === 0) return []
  const max = Math.max(...stats.map((s: { chapter: string | number; count: number }) => Number(s.count) || 0), 1)
  return stats.map((s: { chapter: string | number; count: number }) => ({
    height: `${Math.round((Number(s.count) || 0) / max * 100)}%`,
    opacity: 0.35 + (Number(s.count) || 0) / max * 0.65,
    title: `第${s.chapter}章: ${s.count} 次`,
  }))
})

// 章节标签 — 与注入统计一一对应的章节序号
const chapterLabels = computed(() => {
  const stats = store.currentEntry?.injectStats
  if (!Array.isArray(stats)) return []
  return stats.map((s: { chapter: string | number; count: number }) => String(s.chapter))
})

// === 事件处理 ===

// 选中条目（TreeEntry 点击时触发）— 同时清除关系选中,保持互斥
function onSelectEntry(id: string) {
  selectedRelationId.value = null
  draftRelation.value = null
  store.currentEntryId = id
}

// SubTask 5.1: 选中关系(P2 分区点击时触发) — 同时清除条目选中,保持互斥
function onSelectRelation(id: string) {
  // 点击草稿项时保持草稿编辑态
  if (id === '__draft__') return
  draftRelation.value = null
  store.currentEntryId = null
  selectedRelationId.value = id
}

// SubTask 5.1: 统一处理树节点点击,根据 kind 分发到 entry 或 relation
function onSelectChild(child: TreeChildEntry) {
  if (child.kind === 'relation') {
    onSelectRelation(child.id)
  } else {
    onSelectEntry(child.id)
  }
}

// SubTask 5.2: 添加触发行为(在 triggerBehaviors 数组末尾追加空字符串)
function onAddBehavior() {
  if (!store.currentEntry) return
  if (!Array.isArray(store.currentEntry.triggerBehaviors)) {
    store.currentEntry.triggerBehaviors = []
  }
  store.currentEntry.triggerBehaviors.push('')
}

// SubTask 5.2: 删除指定索引的触发行为
function onRemoveBehavior(index: number) {
  if (!store.currentEntry?.triggerBehaviors) return
  store.currentEntry.triggerBehaviors.splice(index, 1)
}

// SubTask 5.4: 角色下拉变更 — 同步更新 charAId/charAName(或 B 侧)
function onRelationCharChange(side: 'A' | 'B', e: Event) {
  if (!currentRelation.value) return
  const charId = (e.target as HTMLSelectElement).value
  // Task 115: 移除 any 注解,TypeScript 从 CharacterCard[] 自动推断 c 类型
  const char = characterStore.characters.find(c => c.id === charId)
  if (side === 'A') {
    currentRelation.value.charAId = charId
    currentRelation.value.charAName = char?.name || ''
  } else {
    currentRelation.value.charBId = charId
    currentRelation.value.charBName = char?.name || ''
  }
}

// SubTask 5.4: 新建关系 — 进入草稿模式(不立即持久化,因 IPC 要求角色信息完整)
function onNewRelation() {
  draftRelation.value = {
    id: '',
    projectId: currentProjectId.value || '',
    charAId: '',
    charBId: '',
    charAName: '',
    charBName: '',
    publicPattern: '',
    privatePattern: '',
    inertiaAction: '',
    keywords: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  }
  selectedRelationId.value = null
  store.currentEntryId = null
}

// SubTask 5.4: 保存关系(草稿走 create,已存在走 update)
async function onSaveRelation() {
  const rel = currentRelation.value
  if (!rel) {
    message.warning('请先选择关系')
    return
  }
  // IPC 要求角色 ID 与名称均非空
  if (!rel.charAId || !rel.charBId || !rel.charAName || !rel.charBName) {
    message.warning('请先选择角色 A 和角色 B')
    return
  }
  const isDraft = !!draftRelation.value
  try {
    const result = await store.saveRelation(rel)
    if (result?.success === false) {
      message.error(result.error || '保存关系失败')
      return
    }
    if (isDraft) {
      // 草稿创建成功:退出草稿模式,选中刚创建的关系
      // Task 115: saveRelation 返回类型为 update({success,error?}) | create({success,id?,error?}) 联合,
      // id 仅存在于 create 分支,用 'id' in result 类型守卫安全读取,替代 (result as any)?.id
      const createdId = 'id' in result ? result.id : undefined
      if (createdId) {
        selectedRelationId.value = createdId
      }
      draftRelation.value = null
      message.success('关系已创建')
    } else {
      message.success('关系已保存')
    }
  } catch {
    message.error('保存关系失败')
  }
}

// SubTask 5.4: 删除关系(草稿直接丢弃,已持久化的二次确认后删除)
function onDeleteRelation() {
  // 草稿模式:直接丢弃
  if (draftRelation.value) {
    draftRelation.value = null
    selectedRelationId.value = null
    return
  }
  if (!selectedRelationId.value) {
    message.warning('请先选择要删除的关系')
    return
  }
  const rel = currentRelation.value
  dialog.warning({
    title: '确认删除',
    content: `确定要删除关系"${rel?.charAName || ''} ↔ ${rel?.charBName || ''}"吗？此操作不可撤销。`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      if (!selectedRelationId.value) return
      try {
        await store.deleteRelation(selectedRelationId.value)
        selectedRelationId.value = null
        message.success('关系已删除')
      } catch {
        message.error('删除关系失败')
      }
    },
  })
}

// SubTask 5.4: 关系导出暂不支持
function onExportRelation() {
  message.info('关系暂不支持导出')
}

// 移除关键词
function onRemoveKeyword(index: number) {
  if (store.currentEntry?.keywords) {
    store.currentEntry.keywords.splice(index, 1)
  }
}

// 添加关键词（弹出输入框）
function onAddKeyword() {
  if (!store.currentEntry) return
  let inputValue = ''
  dialog.create({
    title: '添加关键词',
    content: () => h(NInput, {
      placeholder: '请输入关键词',
      autofocus: true,
      'onUpdate:value': (val: string) => { inputValue = val },
      onKeyup: (e: KeyboardEvent) => {
        const entry = store.currentEntry
        if (!entry) return
        if (e.key === 'Enter') {
          const trimmed = inputValue.trim()
          if (trimmed) {
            if (!entry.keywords) {
              entry.keywords = []
            }
            entry.keywords.push(trimmed)
          }
        }
      }
    }),
    positiveText: '添加',
    negativeText: '取消',
    onPositiveClick: () => {
      const entry = store.currentEntry
      if (!entry) return false
      const trimmed = inputValue.trim()
      if (!trimmed) return false
      if (!entry.keywords) {
        entry.keywords = []
      }
      entry.keywords.push(trimmed)
    }
  })
}

// 筛选按钮（占位，保留以备后续扩展）
function onFilter() {
  // 筛选按钮暂无具体逻辑
}

// Task 13: AI 提取条目 — 弹出对话框供用户输入文本,确认后调用 store.extractFromText
function onExtractFromText() {
  if (isExtracting.value) return
  let textValue = ''
  dialog.create({
    title: 'AI 提取世界书条目',
    content: () => h(NInput, {
      type: 'textarea',
      placeholder: '粘贴小说文本，AI 将自动提取世界书条目（地点、物品、设定等）...',
      rows: 8,
      autofocus: true,
      'onUpdate:value': (val: string) => { textValue = val },
    }),
    positiveText: '提取',
    negativeText: '取消',
    onPositiveClick: () => {
      const text = textValue.trim()
      if (!text) {
        message.warning('请输入待提取的文本')
        return false
      }
      // 关闭对话框后异步提取,避免阻塞 UI
      void extractEntriesFromText(text)
    },
  })
}

// Task 13: 异步调用 store.extractFromText 提取世界书条目
async function extractEntriesFromText(text: string) {
  isExtracting.value = true
  try {
    const projectId = currentProjectId.value || writingStore.currentProjectId
    const count = await store.extractFromText(text, projectId)
    if (count > 0) {
      message.success(`已提取 ${count} 个世界书条目`)
    } else {
      message.info('未提取到世界书条目，请尝试更换文本')
    }
  } catch (e) {
    message.error('AI 提取条目失败：' + (e instanceof Error ? e.message : String(e)))
  } finally {
    isExtracting.value = false
  }
}

// 新建条目
async function onNewEntry() {
  const now = Date.now()
  const newEntry = {
    id: `wb-${now}-${Math.random().toString(36).slice(2, 8)}`,
    projectId: currentProjectId.value || '',
    title: '新条目',
    content: '',
    keywords: [] as string[],
    priority: 'p2' as Priority,
    injectPos: 'system' as InjectPos,
    scope: 'global' as Scope,
    createdAt: now,
    updatedAt: now,
  }
  try {
    await store.saveEntry(newEntry)
    store.currentEntryId = newEntry.id
    message.success('新条目已创建')
  } catch {
    message.error('创建条目失败')
  }
}

// 保存条目
async function onSave() {
  if (!store.currentEntry) {
    message.warning('请先选择条目')
    return
  }
  try {
    await store.saveEntry(store.currentEntry)
    message.success('条目已保存')
  } catch {
    message.error('保存条目失败')
  }
}

// 自动保存（ContentTextarea 防抖 2 秒后触发）
// Task 70: 使用 reportError 替代 console.error,统一错误报告
async function onAutosave() {
  if (!store.currentEntry) return
  try {
    await store.saveEntry(store.currentEntry)
  } catch (e) {
    // 防抖保存静默失败,避免频繁打扰用户(showMessage=false)
    reportError('WorldbookView', '自动保存条目', e, false)
  }
}

// Task 19: 导出世界书为 JSON 文件 — 改用 IPC 后端（worldbook:export）
// IPC handler 会在未提供 filePath 时自动弹出"另存为"对话框
// 返回 { success, count, filePath, error }，用户取消时 error='用户取消导出'
async function onExport() {
  const projectId = currentProjectId.value || writingStore.currentProjectId
  if (!projectId) {
    message.warning('未找到当前项目，无法导出')
    return
  }
  try {
    const result = await store.exportWorldbook({ projectId })
    if (result.success) {
      message.success(`已导出 ${result.count || 0} 个世界书条目`)
    } else if (result.error && result.error !== '用户取消导出') {
      message.error('导出失败：' + result.error)
    }
  } catch (e) {
    message.error('导出失败：' + (e instanceof Error ? e.message : String(e)))
  }
}

// 删除条目（二次确认）
function onDelete() {
  if (!store.currentEntryId) {
    message.warning('请先选择要删除的条目')
    return
  }
  dialog.warning({
    title: '确认删除',
    content: `确定要删除条目"${store.currentEntry?.title || ''}"吗？删除后可在设置页回收站中恢复。`,
    positiveText: '删除',
    negativeText: '取消',
    onPositiveClick: async () => {
      if (!store.currentEntryId) return
      try {
        await store.deleteEntry(store.currentEntryId)
        message.success('条目已删除')
      } catch {
        message.error('删除条目失败')
      }
    },
  })
}

// 世界书触发事件取消监听函数(Task B5)
let unsubscribeWorldbookTriggered: (() => void) | null = null

// §7 阶段 3 任务 3:拖拽分组事件处理函数引用(onUnmounted 时移除监听)
const wbInstance = getCurrentInstance()
let wbDragoverHandler: ((e: DragEvent) => void) | null = null
let wbDropHandler: ((e: DragEvent) => void) | null = null
let wbDragstartHandler: ((e: DragEvent) => void) | null = null
let leftTreeEl: HTMLElement | null = null

// 组件挂载时加载当前项目和世界书条目
onMounted(async () => {
  // 首次进入世界书房时显示引导提示
  const guideKey = 'silly-guide-worldbook'
  if (!localStorage.getItem(guideKey)) {
    message.info('提示：世界书条目会在 AI 生成时根据关键词自动注入上下文')
    localStorage.setItem(guideKey, '1')
  }

  // 项目 ID 与条目加载由 watch(currentProjectId, immediate: true) 统一处理,
  // 此处不再重复获取项目与 loadEntries,避免双重加载

  // 注册 worldbook:triggered 事件监听,收到事件后高亮触发的条目
  unsubscribeWorldbookTriggered = window.silly.onWorldbookTriggered((entryIds: string[]) => {
    if (Array.isArray(entryIds) && entryIds.length > 0) {
      store.highlightTriggered(entryIds)
    }
  })

  // §7 阶段 3 任务 3:在 .left-tree 上注册事件委托,实现拖拽条目到不同优先级分组
  // TreeEntry 已设置 draggable=true 和 dataset.entryId
  // TreeDivider 已设置 dataset.priority
  leftTreeEl = (wbInstance?.proxy?.$el as HTMLElement | undefined)?.querySelector('.left-tree') as HTMLElement | null
  if (leftTreeEl) {
    // dragstart: 事件委托,从 .tree-entry 读取 entryId 写入 dataTransfer
    wbDragstartHandler = (e: DragEvent) => {
      if (!e.dataTransfer) return
      const target = e.target as HTMLElement
      const entryEl = target.closest('.tree-entry') as HTMLElement | null
      if (!entryEl) return
      const entryId = entryEl.dataset.entryId
      if (!entryId) return
      e.dataTransfer.setData('application/x-worldbook-entry', entryId)
      e.dataTransfer.effectAllowed = 'move'
    }
    // dragover: 检查是否拖到 .tree-divider 上,preventDefault 允许 drop
    wbDragoverHandler = (e: DragEvent) => {
      if (!e.dataTransfer) return
      // dragover 期间无法读取数据内容,只能检查类型
      if (!e.dataTransfer.types.includes('application/x-worldbook-entry')) return
      const target = e.target as HTMLElement
      const dividerEl = target.closest('.tree-divider') as HTMLElement | null
      if (dividerEl && dividerEl.dataset.priority) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
      }
    }
    // drop: 读取 entryId 和目标 priority,调用 store 更新条目优先级
    wbDropHandler = (e: DragEvent) => {
      if (!e.dataTransfer) return
      const entryId = e.dataTransfer.getData('application/x-worldbook-entry')
      if (!entryId) return
      const target = e.target as HTMLElement
      const dividerEl = target.closest('.tree-divider') as HTMLElement | null
      if (!dividerEl) return
      const targetPriority = dividerEl.dataset.priority as Priority | undefined
      if (!targetPriority) return
      e.preventDefault()
      // 查找条目并更新优先级
      // Task 115: 移除 any 注解,TypeScript 从 WorldbookEntry[] 自动推断 en 类型
      const entry = store.entries.find(en => en.id === entryId)
      if (!entry) return
      if (entry.priority === targetPriority) return  // 同分组无需操作
      entry.priority = targetPriority
      entry.updatedAt = Date.now()
      store.saveEntry(entry).then(() => {
        message.success(`已移动到 ${priorityLabelMap[targetPriority]}`)
      }).catch(() => {
        message.error('移动分组失败')
      })
    }
    leftTreeEl.addEventListener('dragstart', wbDragstartHandler)
    leftTreeEl.addEventListener('dragover', wbDragoverHandler)
    leftTreeEl.addEventListener('drop', wbDropHandler)
  }
})

// Task 69: 重试加载世界书条目
async function retryLoadEntries() {
  const projectId = currentProjectId.value || writingStore.currentProjectId
  if (!projectId) return
  treeLoading.value = true
  treeError.value = ''
  try {
    await store.loadEntries(projectId)
  } catch (e) {
    reportError('WorldbookView', '加载世界书条目', e)
    treeError.value = e instanceof Error ? e.message : '加载世界书条目失败'
  } finally {
    treeLoading.value = false
  }
}

// 项目切换时自动刷新世界书条目（项目上下文绑定）
// immediate: true 使首次挂载时也触发加载，替代 onMounted 中的重复调用
// SubTask 5.1/5.5: 同时加载 P2 关系列表与角色卡列表(供关系编辑器下拉)
// Task 69: 添加 loading/error 三态管理
watch(() => writingStore.currentProjectId, (newId) => {
  if (newId) {
    currentProjectId.value = newId
    // Task 69: 设置加载状态
    treeLoading.value = true
    treeError.value = ''
    store.loadEntries(newId).then(() => {
      treeLoading.value = false
    }).catch((e) => {
      treeLoading.value = false
      reportError('WorldbookView', '切换项目后加载世界书条目', e)
      treeError.value = e instanceof Error ? e.message : '加载世界书条目失败'
    })
    // SubTask 5.1: 加载 P2 关系连线列表
    store.loadRelations(newId).catch((e) => {
      reportError('WorldbookView', '切换项目后加载关系列表', e, false)
    })
    // SubTask 5.5: 加载角色卡列表供 P2 关系编辑器下拉选择
    characterStore.loadCharacters(newId).catch((e) => {
      reportError('WorldbookView', '切换项目后加载角色列表', e, false)
    })
  }
}, { immediate: true })

// 组件卸载时取消监听,避免内存泄漏
onUnmounted(() => {
  if (unsubscribeWorldbookTriggered) {
    unsubscribeWorldbookTriggered()
    unsubscribeWorldbookTriggered = null
  }
  // §7 阶段 3 任务 3:移除拖拽分组事件监听
  if (leftTreeEl) {
    if (wbDragstartHandler) {
      leftTreeEl.removeEventListener('dragstart', wbDragstartHandler)
      wbDragstartHandler = null
    }
    if (wbDragoverHandler) {
      leftTreeEl.removeEventListener('dragover', wbDragoverHandler)
      wbDragoverHandler = null
    }
    if (wbDropHandler) {
      leftTreeEl.removeEventListener('drop', wbDropHandler)
      wbDropHandler = null
    }
    leftTreeEl = null
  }
})
</script>

<style scoped>
.main-content {
  display: grid;
  grid-template-columns: 35% 1fr;
  height: 100%;
  overflow: hidden;
}

/* ========== LEFT PANEL — TREE ========== */
.left-panel {
  display: flex;
  flex-direction: column;
  background: var(--bg-base-default);
  border-right: 1px solid var(--border-neutral-l1);
  overflow: hidden;
}

.left-actions {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
  padding: 0 var(--spacer-16) var(--spacer-12);
  flex-shrink: 0;
}

/* 按钮基础样式由共享类 .ui-btn-primary / .ui-btn-ghost 提供，此处仅保留图标尺寸 */
.ui-btn-primary svg {
  width: 16px;
  height: 16px;
}

.ui-btn-ghost svg {
  width: 16px;
  height: 16px;
}

.left-tree {
  flex: 1;
  overflow-y: auto;
  position: relative;
  padding: 0 var(--spacer-8) var(--spacer-16);
  scrollbar-width: thin;
  scrollbar-color: var(--bg-overlay-l3) transparent;
}

/* Task 69: 加载/错误三态样式 */
.tree-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--spacer-24);
}

.tree-error {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacer-8);
  padding: var(--spacer-24);
  color: var(--status-error-default);
}

.tree-error-text {
  font-size: var(--body-sm-font-size);
}

.left-tree::-webkit-scrollbar {
  width: var(--width-scrollbar);
}

.left-tree::-webkit-scrollbar-track {
  background: transparent;
}

.left-tree::-webkit-scrollbar-thumb {
  background: var(--bg-overlay-l3);
  border-radius: var(--radius-4);
}

/* ========== SCROLLABLE ========== */
.scrollable {
  overflow-y: auto;
  scrollbar-width: thin;
  scrollbar-color: var(--bg-overlay-l3) transparent;
}

.scrollable::-webkit-scrollbar {
  width: var(--width-scrollbar);
}

.scrollable::-webkit-scrollbar-track {
  background: transparent;
}

.scrollable::-webkit-scrollbar-thumb {
  background: var(--bg-overlay-l3);
  border-radius: var(--radius-4);
}

.tree-children {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-2);
}

/* ========== RIGHT PANEL — DETAIL ========== */
.right-panel {
  display: flex;
  flex-direction: column;
  background: var(--bg-base-secondary);
  overflow: hidden;
}

.right-header {
  display: flex;
  align-items: center;
  padding: var(--spacer-16) var(--spacer-24) var(--spacer-12);
  flex-shrink: 0;
  gap: var(--spacer-12);
}

.right-meta {
  display: flex;
  align-items: center;
  gap: var(--spacer-20);
  padding: 0 var(--spacer-24) var(--spacer-16);
  flex-shrink: 0;
}

.meta-field {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
}

.meta-label {
  font-size: var(--body-sm-font-size);
  color: var(--text-tertiary);
}

.separator-v {
  width: 1px;
  height: 16px;
  background: var(--border-neutral-l2);
}

.right-body {
  flex: 1;
  overflow-y: auto;
  padding: 0 var(--spacer-24) var(--spacer-24);
  scrollbar-width: thin;
  scrollbar-color: var(--bg-overlay-l3) transparent;
}

.right-body::-webkit-scrollbar {
  width: var(--width-scrollbar);
}

.right-body::-webkit-scrollbar-track {
  background: transparent;
}

.right-body::-webkit-scrollbar-thumb {
  background: var(--bg-overlay-l3);
  border-radius: var(--radius-4);
}

.section {
  margin-bottom: var(--spacer-24);
}

.section-label {
  font-size: var(--body-sm-font-size);
  font-weight: 600;
  color: var(--text-secondary);
  margin-bottom: var(--spacer-8);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}

/* deep-style-engine Task 7: 氛围 / 叙事功能 / 隐喻 textarea */
.section-label-note {
  font-size: var(--body-xs-font-size);
  font-weight: 400;
  color: var(--text-tertiary);
  margin-left: var(--spacer-8);
  text-transform: none;
  letter-spacing: 0;
}

/* ========== SubTask 5.4: P2 关系编辑器 ========== */
.relation-title {
  font-size: var(--body-base-strong-font-size);
  font-weight: 600;
  color: var(--text-default);
  line-height: 22px;
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

/* ========== SubTask 5.2: P1 触发行为列表编辑器 ========== */
.behavior-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
}

.behavior-row {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
}

.behavior-input {
  /* 仅保留 flex 布局相关声明;其余样式由共享类 .ui-input 覆盖 */
  flex: 1;
}

.behavior-remove {
  flex-shrink: 0;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--radius-4);
  background: transparent;
  color: var(--text-tertiary);
  border: 1px solid var(--border-neutral-l2);
  cursor: pointer;
  font-size: var(--body-base-strong-font-size);
  line-height: 1;
  padding: 0;
  transition: background var(--duration-fast) var(--ease-out), color var(--duration-fast) var(--ease-out), border-color var(--duration-fast) var(--ease-out);
  font-family: var(--font-family-default);
}

.behavior-remove:hover {
  background: var(--status-error-surface-l1);
  color: var(--status-error-default);
  border-color: var(--status-error-default);
}

.behavior-add {
  align-self: flex-start;
  display: flex;
  align-items: center;
  padding: var(--spacer-6) var(--spacer-12);
  border-radius: var(--radius-4);
  background: transparent;
  color: var(--text-brand);
  font-size: var(--body-md-font-size);
  font-weight: 500;
  cursor: pointer;
  border: 1px dashed var(--border-brand);
  transition: background var(--duration-fast) var(--ease-out);
  font-family: var(--font-family-default);
}

.behavior-add:hover {
  background: var(--bg-brand-popup);
}
</style>
