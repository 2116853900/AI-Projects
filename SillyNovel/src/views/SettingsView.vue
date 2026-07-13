<template>
  <div class="settings-view">
    <!-- Task 2.3: 导入成功横幅 -->
    <div class="import-banner" v-if="writingStore.importBanner">
      <span>{{ writingStore.importBanner }}</span>
      <button type="button" class="banner-close" @click="writingStore.importBanner = null">×</button>
    </div>
    <h1 class="settings-title">设置</h1>
    <p class="settings-subtitle">配置 API 连接与个性化参数</p>

    <!-- API 配置表单 -->
    <div class="settings-form">
      <!-- API 端点 -->
      <div class="form-field">
        <label class="field-label" for="settings-api-endpoint">API 端点</label>
        <n-input
          v-model:value="store.apiEndpoint"
          :input-props="{ id: 'settings-api-endpoint' }"
          placeholder="https://api.deepseek.com/v1"
        />
      </div>

      <!-- API 密钥（密码模式，可切换显示） -->
      <div class="form-field">
        <label class="field-label" for="settings-api-key">API 密钥</label>
        <n-input
          v-model:value="store.apiKey"
          type="password"
          show-password-on="click"
          :input-props="{ id: 'settings-api-key' }"
          placeholder="请输入 API 密钥"
        />
      </div>

      <!-- S-03: 模型提供者切换（云端模型 / 本地模型） -->
      <div class="form-field">
        <label class="field-label">模型提供者</label>
        <n-radio-group v-model:value="modelProviderProxy" aria-label="模型提供者">
          <n-radio value="cloud">云端模型</n-radio>
          <n-radio value="local">本地模型（Ollama）</n-radio>
        </n-radio-group>
      </div>

      <!-- 云端模型选择（仅当 modelProvider === 'cloud' 时显示） -->
      <template v-if="store.modelProvider === 'cloud'">
        <div class="form-field">
          <label class="field-label">云端模型</label>
          <n-select
            v-model:value="store.modelName"
            :options="cloudModelOptions"
            aria-label="云端模型"
            placeholder="请选择云端模型"
          />
        </div>
      </template>

      <!-- S-03: 本地模型配置区（仅当 modelProvider === 'local' 时显示） -->
      <template v-if="store.modelProvider === 'local'">
        <div class="form-field">
          <label class="field-label" for="settings-local-endpoint">本地端点地址</label>
          <n-input
            v-model:value="store.localEndpoint"
            :input-props="{ id: 'settings-local-endpoint' }"
            placeholder="http://localhost:11434"
          />
        </div>
        <div class="form-field">
          <label class="field-label" for="settings-local-model-name">本地模型名称</label>
          <n-input
            v-model:value="store.localModelName"
            :input-props="{ id: 'settings-local-model-name' }"
            placeholder="qwen2.5:7b"
          />
        </div>
      </template>

      <!-- 人性化强度 -->
      <div class="form-field">
        <label class="field-label">人性化强度</label>
        <n-select
          v-model:value="humanityLevelProxy"
          :options="humanityOptions"
          aria-label="人性化强度"
        />
      </div>

      <!-- 文档资源库目录 -->
      <div class="form-field">
        <label class="field-label" for="settings-library-path">文档资源库目录</label>
        <div class="path-field">
          <n-input
            v-model:value="store.libraryPath"
            readonly
            :input-props="{ id: 'settings-library-path' }"
            placeholder="请选择文档资源库目录"
          />
          <n-button @click="handleBrowseLibraryPath">浏览...</n-button>
        </div>
      </div>

      <!-- 日志输出目录 -->
      <div class="form-field">
        <label class="field-label" for="settings-log-path">日志输出目录</label>
        <div class="path-field">
          <n-input
            v-model:value="store.logPath"
            readonly
            :input-props="{ id: 'settings-log-path' }"
            placeholder="请选择日志输出目录"
          />
          <n-button @click="handleBrowseLogPath">浏览...</n-button>
        </div>
      </div>

      <!-- 自定义系统前缀 -->
      <div class="form-field">
        <label class="field-label" for="settings-custom-prefix">自定义系统前缀</label>
        <div class="prefix-row">
          <n-switch v-model:value="store.customPrefixEnabled" aria-label="自定义系统前缀开关" />
          <span class="prefix-hint">{{ store.customPrefixEnabled ? '已启用' : '已关闭' }}</span>
        </div>
        <n-input
          v-model:value="store.customSystemPrefix"
          type="textarea"
          :rows="4"
          :input-props="{ id: 'settings-custom-prefix' }"
          placeholder="输入自定义系统前缀文本，开启后将作为第一条 system 消息注入到所有 LLM 请求中"
          :disabled="!store.customPrefixEnabled"
        />
      </div>

      <!-- 操作按钮 -->
      <div class="form-actions">
        <n-button type="primary" :loading="saving" @click="handleSave">
          保存设置
        </n-button>
        <n-button :loading="exporting" @click="handleExportErrorReport">
          导出错误报告
        </n-button>
        <n-button :loading="exportingProject" @click="handleExportProject">
          导出项目
        </n-button>
        <n-button :loading="importingProject" @click="handleImportProject">
          导入项目
        </n-button>
      </div>

      <!-- Task 92: 自动保存间隔字段（声明式渲染，替代原 document.createElement） -->
      <div class="form-field">
        <label class="field-label" for="settings-auto-save-interval">自动保存间隔（毫秒）</label>
        <input
          id="settings-auto-save-interval"
          type="number"
          min="1000"
          step="1000"
          class="native-form-input"
          :value="store.autoSaveInterval"
          @input="onAutoSaveIntervalInput"
        />
      </div>

      <!-- Task 92: LLM 服务提供商选择（声明式渲染，替代原 document.createElement） -->
      <div class="form-field">
        <label class="field-label" for="settings-llm-provider">LLM 服务提供商</label>
        <select
          id="settings-llm-provider"
          class="native-form-input native-form-select"
          :value="store.provider"
          @change="onProviderChange"
        >
          <option value="openai">OpenAI 兼容（默认）</option>
          <option value="anthropic">Anthropic 原生</option>
        </select>
      </div>
    </div>

    <!-- Task 2.2: 导出项目预览模态框 -->
    <!-- DYN-0022 修复：导出过程中禁止点击遮罩关闭，避免 IPC 继续执行但 UI 已关闭 -->
    <n-modal v-model:show="showExportPreview" preset="card" title="导出项目预览" style="width: 520px;" :mask-closable="!exportingProject" :close-on-esc="!exportingProject">
      <div class="export-preview">
        <div class="preview-item"><span class="preview-label">项目名称</span><span class="preview-value">{{ exportPreviewData.projectName }}</span></div>
        <div class="preview-item"><span class="preview-label">总字数</span><span class="preview-value">{{ exportPreviewData.wordCount.toLocaleString() }} 字</span></div>
        <div class="preview-item"><span class="preview-label">章节数</span><span class="preview-value">{{ exportPreviewData.chapterCount }}</span></div>
        <div class="preview-item"><span class="preview-label">角色卡</span><span class="preview-value">{{ exportPreviewData.characterCount }} 个</span></div>
        <div class="preview-item"><span class="preview-label">世界书条目</span><span class="preview-value">{{ exportPreviewData.worldbookCount }} 条</span></div>
        <div class="preview-item"><span class="preview-label">风格卡</span><span class="preview-value">{{ exportPreviewData.styleCount }} 个</span></div>
        <div class="preview-item"><span class="preview-label">剧场消息</span><span class="preview-value">{{ exportPreviewData.theaterCount }} 条</span></div>
        <div class="preview-item"><span class="preview-label">预计文件大小</span><span class="preview-value">约 {{ exportPreviewData.estimatedSizeMB.toFixed(2) }} MB</span></div>
        <div class="export-mode-section">
          <div class="preview-label">保存方式</div>
          <n-radio-group v-model:value="exportMode" class="export-mode-group">
            <n-radio value="default">保存到默认目录（C:\Users\heor\Documents\AI\SillyNovel\储存）</n-radio>
            <n-radio value="custom">另存为其他目录...</n-radio>
          </n-radio-group>
        </div>
      </div>
      <template #footer>
        <div class="modal-actions">
          <n-button :disabled="exportingProject" @click="showExportPreview = false">取消</n-button>
          <n-button type="primary" :loading="exportingProject" :disabled="exportingProject" @click="confirmExportProject">开始导出</n-button>
        </div>
      </template>
    </n-modal>

    <!-- Task 2.3: 导入项目预览/冲突解决模态框 -->
    <n-modal v-model:show="showImportPreview" preset="card" title="导入项目" style="width: 560px;">
      <div class="import-preview" v-if="importPreviewData">
        <div class="preview-item"><span class="preview-label">导入项目名称</span><span class="preview-value">{{ importPreviewData.projectName }}</span></div>
        <div class="preview-item"><span class="preview-label">项目 ID</span><span class="preview-value">{{ importPreviewData.projectId }}</span></div>
        <div class="conflict-warning" v-if="importPreviewData.conflict">
          ⚠ 检测到项目 ID 冲突，已存在同 ID 项目，请选择导入方式：
        </div>
        <!-- 冲突对比表：展示双方名称、字数、角色数 -->
        <div class="conflict-comparison" v-if="importPreviewData.conflict && existingProjectInfo">
          <table class="comparison-table">
            <thead>
              <tr>
                <th></th>
                <th>现有项目</th>
                <th>导入项目</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td class="cmp-label">名称</td>
                <td class="cmp-value">{{ existingProjectInfo.name }}</td>
                <td class="cmp-value">{{ importPreviewData.projectName }}</td>
              </tr>
              <tr>
                <td class="cmp-label">字数</td>
                <td class="cmp-value">{{ existingProjectInfo.wordCount.toLocaleString() }}</td>
                <td class="cmp-value">—</td>
              </tr>
              <tr>
                <td class="cmp-label">角色数</td>
                <td class="cmp-value">{{ existingProjectInfo.characterCount }}</td>
                <td class="cmp-value">—</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div class="no-conflict-hint" v-if="!importPreviewData.conflict">
          无冲突，可直接导入。
        </div>
      </div>
      <template #footer>
        <div class="modal-actions">
          <n-button @click="handleCancelImport">取消</n-button>
          <template v-if="importPreviewData?.conflict">
            <n-button :loading="importingProject" @click="confirmImportProject('overwrite')">覆盖已有项目</n-button>
            <n-button type="primary" :loading="importingProject" @click="confirmImportProject('new')">作为新项目导入</n-button>
          </template>
          <n-button v-else type="primary" :loading="importingProject" @click="confirmImportProject('overwrite')">确认导入</n-button>
        </div>
      </template>
    </n-modal>

    <!-- Task 6: 回收站面板（声明式渲染，替代原 document.createElement） -->
    <div class="settings-form trash-section" v-if="showTrash">
      <h2 class="trash-title">回收站</h2>
      <p class="trash-subtitle">查看和恢复已删除的角色、世界书、风格卡、章节、项目</p>

      <!-- 类型选择 + 加载按钮行 -->
      <div class="trash-controls">
        <select v-model="trashType" class="trash-select" aria-label="回收站类型">
          <option v-for="t in trashTypeOptions" :key="t.value" :value="t.value">{{ t.label }}</option>
        </select>
        <button type="button" class="trash-load-btn" @click="loadTrash">加载回收站</button>
      </div>

      <!-- 列表容器 -->
      <div class="trash-list">
        <!-- 加载中 -->
        <div v-if="trashLoading" class="trash-hint">加载中...</div>
        <!-- 错误 -->
        <div v-else-if="trashError" class="trash-hint trash-hint-error">{{ trashError }}</div>
        <!-- 空列表 -->
        <div v-else-if="trashItems.length === 0" class="trash-hint">回收站为空</div>
        <!-- 条目列表 -->
        <div
          v-for="item in trashItems"
          :key="item.id"
          class="trash-row"
        >
          <div class="trash-info">
            <div class="trash-name">{{ item.name || item.title || item.id }}</div>
            <div class="trash-meta">{{ trashItemMeta(item) }}</div>
          </div>
          <button
            type="button"
            class="trash-restore-btn"
            :disabled="trashRestoringId === item.id"
            @click="restoreItem(item)"
          >{{ trashRestoringId === item.id ? '恢复中...' : '恢复' }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, getCurrentInstance, onMounted, onUnmounted, ref, watch } from 'vue'
import { NInput, NSelect, NButton, NRadio, NRadioGroup, NSwitch, NModal, useMessage } from 'naive-ui'
import { useSettingsStore } from '@/stores/settings'
import { useWritingStore } from '@/stores/writing'
import { useWorldbookStore } from '@/stores/worldbook'

// 创建独立的 NaiveUI 消息 API（无需 NMessageProvider 包裹即可在任意组件中使用）
const message = useMessage()

const store = useSettingsStore()
const writingStore = useWritingStore()
const worldbookStore = useWorldbookStore()

// RACE-0003: isMounted 守卫，避免组件卸载后 await 回调更新 UI 报错
const isMounted = ref(false)

// 自动保存：开关切换时立即持久化到主进程，确保 LLMService.callLLM 实时可读
// 文本框内容用 300ms 防抖避免每次按键都触发 IPC
let prefixTextTimer: ReturnType<typeof setTimeout> | null = null
watch(() => store.customPrefixEnabled, () => {
  void store.savePrefixSettings()
})
watch(() => store.customSystemPrefix, () => {
  if (prefixTextTimer) clearTimeout(prefixTextTimer)
  prefixTextTimer = setTimeout(() => {
    void store.savePrefixSettings()
  }, 300)
})

// 模型切换即时持久化（全局命令）：切换云端模型 / 模型提供者 / 本地模型配置后，
// 立即写入主进程 ConfigStore，确保 LLMService 实时读取到最新值。
// 使用 configLoaded 标志跳过 loadFromIPC 触发的初始赋值，避免页面进入时弹出提示。
let configLoaded = false

/** 将当前 apiConfig 持久化到主进程（深拷贝避免 IPC 序列化问题） */
function persistApiConfig(): void {
  window.silly.settings.set('apiConfig', JSON.parse(JSON.stringify({
    apiEndpoint: store.apiEndpoint,
    apiKey: store.apiKey,
    modelName: store.modelName,
    humanityLevel: store.humanityLevel,
    autoSaveInterval: store.autoSaveInterval,
    provider: store.provider,
    modelProvider: store.modelProvider,
    localEndpoint: store.localEndpoint,
    localModelName: store.localModelName,
  }))).catch((e: unknown) => {
    console.error('[SettingsView] 持久化 apiConfig 失败:', e)
    message.error('保存 API 配置失败，请重试')
  })
}

watch(() => store.modelName, (newVal) => {
  if (!configLoaded) return
  persistApiConfig()
  const label = newVal === 'deepseek-v4-pro' ? 'DeepSeek V4 Pro' : 'DeepSeek V4 Flash'
  message.success(`模型已切换为 ${label}`)
})
watch(() => store.modelProvider, () => {
  if (!configLoaded) return
  persistApiConfig()
})
// Task 61: 统一由 watch 持久化 provider 变更,移除 onProviderChange 中的重复保存
watch(() => store.provider, (newVal) => {
  if (!configLoaded) return
  persistApiConfig()
  const label = newVal === 'anthropic' ? 'Anthropic 原生' : 'OpenAI 兼容'
  message.success(`服务提供商已切换为 ${label}`)
})
watch(() => store.localEndpoint, () => {
  if (!configLoaded) return
  persistApiConfig()
})
watch(() => store.localModelName, () => {
  if (!configLoaded) return
  persistApiConfig()
})
watch(() => store.humanityLevel, () => {
  if (!configLoaded) return
  persistApiConfig()
})

// 当前组件实例（保留以备未来扩展，Task 92 已改用声明式渲染无需动态 DOM 操作）
const instance = getCurrentInstance()
void instance

// AbortController：用于在组件卸载时统一移除动态添加的事件监听器（避免内存泄漏）
// Task 92: 已无动态 DOM 节点,但保留 AbortController 以备未来扩展
const abortController = new AbortController()
void abortController

// 保存与导出的 loading 状态
const saving = ref(false)
const exporting = ref(false)

// Task 92: 自动保存间隔输入处理(声明式渲染替代原 document.createElement)
function onAutoSaveIntervalInput(e: Event) {
  const val = Number((e.target as HTMLInputElement).value)
  if (!isNaN(val) && val >= 1000) {
    store.autoSaveInterval = val
  }
}

// Task 92: LLM 服务提供商切换处理(声明式渲染替代原 document.createElement)
// Task 61: 移除显式 settings.set 调用,统一由 watch(() => store.provider) 触发 persistApiConfig
function onProviderChange(e: Event) {
  const val = (e.target as HTMLSelectElement).value
  if (val === 'openai' || val === 'anthropic') {
    store.provider = val
    // 持久化由 watch(() => store.provider) 统一处理,此处仅设置响应式值
  }
}

// Task 6: 回收站面板响应式状态（声明式渲染，替代原 document.createElement）
type TrashType = 'character' | 'worldbook' | 'style' | 'chapter' | 'project'
interface TrashItem {
  id: string
  name?: string
  title?: string
  role?: string
  deleted_at?: string
}
const showTrash = ref(true)
const trashType = ref<TrashType>('character')
const trashTypeOptions: ReadonlyArray<{ value: TrashType; label: string }> = [
  { value: 'character', label: '角色' },
  { value: 'worldbook', label: '世界书' },
  { value: 'style', label: '风格卡' },
  { value: 'chapter', label: '章节' },
  { value: 'project', label: '项目' },
]
const trashItems = ref<TrashItem[]>([])
const trashLoading = ref(false)
const trashError = ref('')
// 当前正在恢复的条目 ID（用于禁用按钮 + 显示"恢复中..."文案）
const trashRestoringId = ref('')

// 组装条目 meta 文案：角色 · 删除时间
function trashItemMeta(item: TrashItem): string {
  const deletedAt = item.deleted_at ? new Date(item.deleted_at).toLocaleString('zh-CN') : ''
  return [item.role, deletedAt].filter(Boolean).join(' · ')
}

// 加载回收站列表（调用 trash.list IPC）
async function loadTrash() {
  trashLoading.value = true
  trashError.value = ''
  trashItems.value = []
  try {
    const result = await window.silly.trash.list(trashType.value)
    if (!isMounted.value) return
    if (!result.success) {
      trashError.value = result.error || '加载失败'
      return
    }
    trashItems.value = result.items
  } catch (e) {
    if (!isMounted.value) return
    trashError.value = (e as Error).message || '加载失败'
  } finally {
    if (isMounted.value) {
      trashLoading.value = false
    }
  }
}

// 恢复条目（调用 trash.restore IPC，成功后重新加载列表）
// DYN-0026: 恢复世界书条目后需刷新 worldbookStore，否则 UI 显示旧列表
async function restoreItem(item: TrashItem) {
  trashRestoringId.value = item.id
  try {
    const r = await window.silly.trash.restore({ type: trashType.value, id: item.id })
    if (!isMounted.value) return
    if (r.success) {
      message.success('已恢复')
      // 恢复世界书条目后刷新 worldbookStore，确保 UI 显示最新列表
      if (trashType.value === 'worldbook') {
        await worldbookStore.loadEntries(writingStore.currentProjectId)
        if (!isMounted.value) return
      }
      await loadTrash()
    } else {
      message.error(r.error || '恢复失败')
    }
  } catch (e) {
    if (!isMounted.value) return
    message.error((e as Error).message || '恢复失败')
  } finally {
    if (isMounted.value) {
      trashRestoringId.value = ''
    }
  }
}

// Task 2.2: 导出项目预览状态
const showExportPreview = ref(false)
const exportingProject = ref(false)
// 导出保存方式：'default'(默认目录) | 'custom'(另存为)
const exportMode = ref<'default' | 'custom'>('default')
const exportPreviewData = ref({
  projectName: '', wordCount: 0, chapterCount: 0,
  characterCount: 0, worldbookCount: 0, styleCount: 0,
  theaterCount: 0, estimatedSizeMB: 0,
})

// Task 2.3: 导入项目预览/冲突解决状态
const showImportPreview = ref(false)
const importingProject = ref(false)
const importPreviewData = ref<{ conflict: boolean; projectId: string; projectName: string; filePath: string } | null>(null)
// 冲突时现有项目信息（用于展示双方对比，帮助用户决策）
const existingProjectInfo = ref<{ name: string; wordCount: number; characterCount: number } | null>(null)

// 选择目录并更新 store
async function browseDirectory(targetRef: 'libraryPath' | 'logPath', title: string) {
  try {
    const result = await window.silly.dialog.showOpenDialog({
      title,
      properties: ['openDirectory'],
    })
    if (!isMounted.value) return
    if (!result.canceled && result.filePaths && result.filePaths.length > 0) {
      store[targetRef] = result.filePaths[0]
      // Task 142: 浏览目录后立即持久化到 settings,避免仅更新 store 而未写入配置文件
      const persistResult = await window.silly.settings.set(targetRef, result.filePaths[0])
      if (!isMounted.value) return
      if (!persistResult.success) {
        message.error(`保存目录设置失败：${persistResult.error || '未知错误'}`)
      }
    }
  } catch (e) {
    if (!isMounted.value) return
    message.error(`打开目录选择对话框失败：${(e as Error).message || '未知错误'}`)
  }
}

async function handleBrowseLibraryPath() {
  await browseDirectory('libraryPath', '选择文档资源库目录')
}

async function handleBrowseLogPath() {
  await browseDirectory('logPath', '选择日志输出目录')
}

// 人性化强度下拉选项（C19: 新增"关闭"档位放在第一位）
const humanityOptions = [
  { label: '关闭', value: 'off' },
  { label: '轻度', value: 'light' },
  { label: '中度', value: 'medium' },
  { label: '重度', value: 'heavy' },
]

// 云端模型选项（共用同一 DeepSeek API，仅模型名不同）
const cloudModelOptions = [
  { label: 'DeepSeek V4 Flash（快速）', value: 'deepseek-v4-flash' },
  { label: 'DeepSeek V4 Pro（增强）', value: 'deepseek-v4-pro' },
]

// 人性化强度的双向绑定代理
// n-select 的 v-model 发出 string | number | null，需收窄为 store 的联合字面量类型
const humanityLevelProxy = computed<string | number | null>({
  get: () => store.humanityLevel,
  set: (val) => {
    if (val === 'off' || val === 'light' || val === 'medium' || val === 'heavy') {
      store.humanityLevel = val
    }
  },
})

// S-03: 模型提供者双向绑定代理
// n-radio-group 的 v-model 发出 string | number | null，需收窄为 store 的 'cloud' | 'local' 字面量类型
const modelProviderProxy = computed<string | number | null>({
  get: () => store.modelProvider,
  set: (val) => {
    if (val === 'cloud' || val === 'local') {
      store.modelProvider = val
    }
  },
})

// 挂载时从主进程加载已保存的配置
// Task 92: 移除动态 createElement 表单字段,改用模板声明式渲染(消除 XSS 风险)
onMounted(async () => {
  isMounted.value = true
  await store.loadFromIPC()
  if (!isMounted.value) return
  // 配置加载完成，后续 watch 变更视为用户操作，立即持久化
  configLoaded = true

  // Task 6: 回收站面板已改为声明式渲染，首次挂载时自动加载一次（角色类型）
  loadTrash()
})

// Task 6: 切换回收站类型时自动重新加载（替代原 trashTypeSelect change 监听）
watch(() => trashType.value, () => {
  loadTrash()
})

// 组件卸载时统一清理：中止所有动态添加的事件监听器
// Task 92: 已移除动态 createElement 表单字段,onUnmounted 不再需要清理 DOM 节点
onUnmounted(() => {
  isMounted.value = false
  abortController.abort()
  if (prefixTextTimer) { clearTimeout(prefixTextTimer); prefixTextTimer = null }
})

// 保存配置到主进程
async function handleSave() {
  saving.value = true
  try {
    const ok = await store.saveToIPC()
    if (!isMounted.value) return
    if (ok) {
      message.success('设置已保存')
    } else {
      message.error('保存失败')
    }
  } catch {
    if (!isMounted.value) return
    message.error('保存失败')
  } finally {
    if (isMounted.value) {
      saving.value = false
    }
  }
}

// 导出错误报告
async function handleExportErrorReport() {
  exporting.value = true
  try {
    // 调用主进程打包日志 + DB 快照为 JSON(主进程负责弹出保存对话框并写文件)
    const result = await window.silly.export.errorReport()
    if (!isMounted.value) return
    if (!result.success) {
      // 用户取消保存时 error 为"用户取消保存",不显示错误提示
      if (result.error === '用户取消保存') {
        return
      }
      message.error(result.error || '导出错误报告失败')
      return
    }
    message.success('错误报告已导出')
  } catch {
    if (!isMounted.value) return
    message.error('导出错误报告失败')
  } finally {
    if (isMounted.value) {
      exporting.value = false
    }
  }
}

// Task 2.2: 导出项目 — 收集统计数据并弹出预览模态框
async function handleExportProject() {
  try {
    const pid = writingStore.currentProjectId
    if (!pid || pid === 'default-project') {
      message.warning('请先打开一个实际项目再导出')
      return
    }
    // 通过 IPC 收集项目统计数据
    const result = await window.silly.project.getStats(pid)
    if (!isMounted.value) return
    if (!result.success || !result.stats) {
      message.error(result.error || '获取项目统计信息失败')
      return
    }
    exportPreviewData.value = result.stats
    showExportPreview.value = true
  } catch (e) {
    if (!isMounted.value) return
    message.error('获取项目统计失败：' + (e instanceof Error ? e.message : String(e)))
  }
}

// Task 2.2: 确认导出项目 — 调用 store 执行实际导出
// DYN-0022 修复：添加重入保护，防止导出过程中重复触发
async function confirmExportProject() {
  if (exportingProject.value) return
  exportingProject.value = true
  try {
    await writingStore.exportProject(exportMode.value)
    if (!isMounted.value) return
    showExportPreview.value = false
  } catch (e) {
    if (!isMounted.value) return
    message.error('导出失败：' + (e instanceof Error ? e.message : String(e)))
  } finally {
    if (isMounted.value) {
      exportingProject.value = false
    }
  }
}

// Task 2.3: 导入项目 — 选择文件并预览冲突信息
async function handleImportProject() {
  try {
    const result = await writingStore.importProject()
    if (!isMounted.value) return
    if (!result) return  // 用户取消
    // 导入校验失败时向用户显示错误提示，而非静默返回
    if (result.error) {
      message.error(result.error)
      return
    }
    importPreviewData.value = result
    // 冲突时拉取现有项目信息用于对比展示
    existingProjectInfo.value = null
    if (result.conflict && result.projectId) {
      try {
        // db:project:get 返回 { success, data: row | null }
        const resp = await window.silly.db.project.get(result.projectId) as
          { success: boolean; data?: { id: string; name?: string; word_count?: number; wordCount?: number } | null }
        if (!isMounted.value) return
        const existing = resp?.data
        if (existing) {
          // 现有项目的角色数（通过 db:character:list 获取，失败时为 0）
          let charCount = 0
          try {
            const chars = await window.silly.db.character.list(result.projectId) as any[]
            if (!isMounted.value) return
            charCount = Array.isArray(chars) ? chars.length : 0
          } catch {
            charCount = 0
          }
          existingProjectInfo.value = {
            name: existing.name || '未命名项目',
            wordCount: typeof existing.word_count === 'number' ? existing.word_count : (existing.wordCount || 0),
            characterCount: charCount,
          }
        }
      } catch (e) {
        console.error('[SettingsView] 获取现有项目信息失败:', e)
      }
    }
    showImportPreview.value = true
  } catch (e) {
    if (!isMounted.value) return
    message.error('导入预览失败：' + (e instanceof Error ? e.message : String(e)))
  }
}

// Task 2.3: 确认导入项目 — 根据策略执行导入
async function confirmImportProject(strategy: 'overwrite' | 'new') {
  if (!importPreviewData.value) return
  importingProject.value = true
  try {
    // importProjectConfirm 返回 boolean：成功 true，失败 false（错误消息由 store 内部显示）
    const success = await writingStore.importProjectConfirm(importPreviewData.value.filePath, strategy)
    if (!isMounted.value) return
    if (success) {
      showImportPreview.value = false
      importPreviewData.value = null
      existingProjectInfo.value = null
      // importBanner 已由 store 设置，无需再显示 success 消息
    }
    // 失败时不关闭模态框，让用户可重试或取消
  } catch (e) {
    if (!isMounted.value) return
    message.error('导入失败：' + (e instanceof Error ? e.message : String(e)))
  } finally {
    if (isMounted.value) {
      importingProject.value = false
    }
  }
}

// Task 2.3: 取消导入模态框 — 关闭弹窗并清空预览数据，避免下次打开残留旧数据
function handleCancelImport() {
  showImportPreview.value = false
  importPreviewData.value = null
  existingProjectInfo.value = null
}
</script>

<style scoped>
.settings-view {
  display: flex;
  flex-direction: column;
  align-items: center;
  height: 100%;
  gap: var(--spacer-8);
  padding: var(--spacer-24);
  overflow-y: auto;
}

.settings-title {
  font-family: var(--heading-xl-font-family);
  font-size: var(--heading-xl-font-size);
  font-weight: var(--heading-xl-font-weight);
  line-height: var(--heading-xl-line-height);
  color: var(--text-default);
}

.settings-subtitle {
  font-family: var(--body-base-font-family);
  font-size: var(--body-base-font-size);
  font-weight: var(--body-base-font-weight);
  line-height: var(--body-base-line-height);
  color: var(--text-secondary);
}

/* === 表单容器 === */
.settings-form {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-16);
  width: 100%;
  /* 布局约束：表单最大宽度，非设计 token，保留硬编码以保证表单可读性 */
  max-width: 480px;
  padding: var(--spacer-24);
  background: var(--bg-base-secondary);
  border-radius: var(--radius-8);
  border: 1px solid var(--border-neutral-l1);
}

/* === 表单字段 === */
.form-field {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
}

.field-label {
  font-family: var(--body-base-strong-font-family);
  font-size: var(--body-base-strong-font-size);
  font-weight: var(--body-base-strong-font-weight);
  line-height: var(--body-base-strong-line-height);
  color: var(--text-default);
}

.path-field {
  display: flex;
  gap: var(--spacer-8);
  align-items: center;
}

.path-field :deep(.n-input) {
  flex: 1;
}

/* === 按钮操作区 === */
.form-actions {
  display: flex;
  gap: var(--spacer-12);
  margin-top: var(--spacer-8);
}

/* === Task 92: 原生表单控件样式（声明式渲染替代 document.createElement） === */
.native-form-input {
  width: 100%;
  box-sizing: border-box;
  padding: var(--spacer-6) var(--spacer-12);
  background: var(--bg-base-tertiary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-4);
  color: var(--text-default);
  font-family: var(--body-base-font-family);
  font-size: var(--body-base-font-size);
  outline: none;
  transition: border-color var(--duration-fast) var(--ease-out);
}

.native-form-input:focus {
  border-color: var(--bg-brand);
}

.native-form-select {
  cursor: pointer;
  appearance: auto;
}

/* === 自定义系统前缀（Task 3） === */
.prefix-row {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
  margin-bottom: var(--spacer-8);
}
.prefix-hint {
  font-size: var(--body-md-font-size);
  color: var(--text-tertiary);
}

/* === Task 2.3: 导入成功横幅 === */
.import-banner {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-8) var(--spacer-12);
  margin-bottom: var(--spacer-12);
  background: var(--status-success-surface-l1);
  color: var(--status-success-hover);
  border-radius: var(--radius-md);
  border-left: 3px solid var(--status-success-default);
}
.banner-close {
  background: transparent;
  border: none;
  color: inherit;
  cursor: pointer;
  font-size: var(--heading-xs-font-size);
  line-height: 1;
}

/* === Task 2.2/2.3: 预览模态框通用样式 === */
.preview-item {
  display: flex;
  justify-content: space-between;
  padding: var(--spacer-6) 0;
  border-bottom: 1px solid var(--border-neutral-l1);
}
.preview-item:last-child {
  border-bottom: none;
}
.preview-label {
  color: var(--text-secondary);
  font-size: var(--body-sm-font-size);
}
.preview-value {
  color: var(--text-default);
  font-size: var(--body-sm-font-size);
  font-weight: 500;
}

/* === 导出保存方式选择区 === */
.export-mode-section {
  margin-top: var(--spacer-12);
  padding-top: var(--spacer-12);
  border-top: 1px solid var(--border-neutral-l1);
}
.export-mode-group {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
  margin-top: var(--spacer-8);
}

/* === Task 2.3: 冲突警告/无冲突提示 === */
.conflict-warning {
  margin-top: var(--spacer-12);
  padding: var(--spacer-8) var(--spacer-12);
  background: var(--status-alert-surface-l1);
  color: var(--status-alert-hover);
  border-radius: var(--radius-sm);
  border-left: 3px solid var(--status-alert-default);
  font-size: var(--body-sm-font-size);
}
.no-conflict-hint {
  margin-top: var(--spacer-12);
  color: var(--status-success-hover);
  font-size: var(--body-sm-font-size);
}

/* === Task 2.2/2.3: 模态框底部按钮区 === */
.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: var(--spacer-8);
}

/* === Task 2.3: 冲突对比表 === */
.conflict-comparison {
  margin-top: var(--spacer-12);
  padding: var(--spacer-8);
  background: var(--bg-base-tertiary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-sm);
}
.comparison-table {
  width: 100%;
  border-collapse: collapse;
  font-size: var(--body-sm-font-size);
}
.comparison-table th,
.comparison-table td {
  padding: var(--spacer-6) var(--spacer-8);
  text-align: left;
  border-bottom: 1px solid var(--border-neutral-l1);
}
.comparison-table th {
  color: var(--text-secondary);
  font-weight: 500;
}
.comparison-table tbody tr:last-child td {
  border-bottom: none;
}
.cmp-label {
  color: var(--text-secondary);
}
.cmp-value {
  color: var(--text-default);
}

/* === Task 6: 回收站面板（声明式渲染，使用 design tokens） === */
.trash-section {
  margin-top: var(--spacer-16);
}

.trash-title {
  font-family: var(--heading-xl-font-family);
  font-size: var(--heading-xl-font-size);
  font-weight: var(--heading-xl-font-weight);
  color: var(--text-default);
  margin: 0;
}

.trash-subtitle {
  font-family: var(--body-base-font-family);
  font-size: var(--body-base-font-size);
  color: var(--text-secondary);
  margin: 0 0 var(--spacer-16) 0;
}

.trash-controls {
  display: flex;
  gap: var(--spacer-8);
  margin-bottom: var(--spacer-12);
}

.trash-select {
  flex: 1;
  width: 100%;
  box-sizing: border-box;
  padding: var(--spacer-6) var(--spacer-12);
  background: var(--bg-base-tertiary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-4);
  color: var(--text-default);
  font-family: var(--body-base-font-family);
  font-size: var(--body-base-font-size);
  cursor: pointer;
  outline: none;
  transition: border-color var(--duration-fast) var(--ease-out);
}

.trash-select:focus {
  border-color: var(--bg-brand);
}

.trash-load-btn {
  padding: var(--spacer-6) var(--spacer-12);
  background: var(--bg-brand);
  color: var(--text-onbrand);
  border: none;
  border-radius: var(--radius-4);
  cursor: pointer;
  font-family: var(--body-base-font-family);
  font-size: var(--body-base-font-size);
}

.trash-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
  max-height: 300px;
  overflow-y: auto;
}

.trash-hint {
  color: var(--text-secondary);
  font-size: var(--body-base-font-size);
}

.trash-hint-error {
  color: var(--status-error-default);
}

.trash-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--spacer-8);
  padding: var(--spacer-6) var(--spacer-12);
  background: var(--bg-base-tertiary);
  border-radius: var(--radius-4);
  border: 1px solid var(--border-neutral-l2);
}

.trash-info {
  flex: 1;
  min-width: 0;
}

.trash-name {
  color: var(--text-default);
  font-size: var(--body-base-font-size);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.trash-meta {
  color: var(--text-secondary);
  font-size: var(--body-sm-font-size);
}

.trash-restore-btn {
  padding: var(--spacer-4) var(--spacer-8);
  background: var(--bg-brand-hover);
  color: var(--text-onbrand);
  border: none;
  border-radius: var(--radius-4);
  cursor: pointer;
  font-size: var(--body-sm-font-size);
}

.trash-restore-btn:disabled {
  cursor: default;
  opacity: 0.6;
}
</style>
