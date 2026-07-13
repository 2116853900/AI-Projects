<template>
  <div class="detail-panel">
    <div class="detail-header">
      <div class="detail-avatar">{{ character.avatarText }}</div>
      <div class="detail-meta">
        <input
          v-if="isEditing"
          v-model="draftName"
          class="detail-name-input"
          type="text"
          placeholder="角色名称"
        />
        <div v-else class="detail-name">{{ character.name }}</div>
        <div class="detail-role-line">
          <select
            v-if="isEditing"
            v-model="editingRole"
            class="deep-select role-select"
          >
            <option v-for="opt in roleOptions" :key="opt.value" :value="opt.value">{{ opt.label }}</option>
          </select>
          <span v-else class="role-chip" :class="`role-${character.role}`">{{
            roleLabel
          }}</span>
          <span
            v-if="character.tags.includes('distilled')"
            class="card-tag tag-distilled"
            style="margin-left: var(--spacer-6)"
            >已蒸馏</span
          >
        </div>
      </div>
    </div>

    <div class="detail-body">
      <FieldGroup
        v-for="(group, i) in draftFieldGroups"
        :key="i"
        :label="group.label"
        :preview="group.preview"
        :content="group.content"
        :type="group.type"
        :dialogues="group.dialogues"
        :is-editing="isEditing"
        @update:content="(v) => updateDraftContent(i, v)"
        @update:dialogues="(v) => updateDraftDialogues(i, v)"
        @edit="enterEdit"
      />

      <!-- deep-style-engine Task 7: 秘密 / 情境切片 / 不确定性（仅编辑模式显示） -->
      <template v-if="isEditing">
        <!-- 秘密 -->
        <div class="deep-section">
          <div class="deep-section-header">秘密</div>
          <div
            v-for="(secret, i) in draftSecrets"
            :key="`secret-${i}`"
            class="deep-row deep-row-secret"
          >
            <textarea
              v-model="secret.content"
              class="deep-textarea"
              rows="2"
              placeholder="秘密内容"
            ></textarea>
            <select
              v-model="secret.exposure"
              class="deep-select"
            >
              <option value="hidden">隐藏</option>
              <option value="hinted">暗示</option>
              <option value="revealed">明示</option>
            </select>
            <input
              v-model="secret.impact"
              class="deep-input"
              type="text"
              placeholder="影响"
            />
            <button
              type="button"
              class="deep-remove-btn"
              title="删除此秘密"
              @click="removeSecret(i)"
            >×</button>
          </div>
          <button type="button" class="deep-add-btn" @click="addSecret">+ 添加秘密</button>
        </div>

        <!-- 情境切片 -->
        <div class="deep-section">
          <div class="deep-section-header">情境切片</div>
          <div
            v-for="(slice, i) in draftSceneSlices"
            :key="`slice-${i}`"
            class="deep-row deep-row-slice"
          >
            <input
              v-model="slice.trigger"
              class="deep-input"
              type="text"
              placeholder="触发情境"
            />
            <input
              v-model="slice.behavior"
              class="deep-input"
              type="text"
              placeholder="行为特征"
            />
            <input
              v-model="slice.language"
              class="deep-input"
              type="text"
              placeholder="语言特征"
            />
            <button
              type="button"
              class="deep-remove-btn"
              title="删除此切片"
              @click="removeSceneSlice(i)"
            >×</button>
          </div>
          <button type="button" class="deep-add-btn" @click="addSceneSlice">+ 添加切片</button>
        </div>

        <!-- 不确定性 -->
        <div class="deep-section">
          <div class="deep-section-header">不确定性</div>
          <div
            v-for="(_, i) in draftAmbiguities"
            :key="`amb-${i}`"
            class="deep-row deep-row-amb"
          >
            <input
              v-model="draftAmbiguities[i]"
              class="deep-input"
              type="text"
              placeholder="不确定性描述"
            />
            <button
              type="button"
              class="deep-remove-btn"
              title="删除此项"
              @click="removeAmbiguity(i)"
            >×</button>
          </div>
          <button type="button" class="deep-add-btn" @click="addAmbiguity">+ 添加不确定性</button>
        </div>

        <!-- 深度创作资产提取器 Task 14: 角色深度字段编辑区 -->
        <div class="deep-section deep-section-persona">
          <div class="deep-section-header">角色深度字段</div>

          <!-- alias: 单行文本 -->
          <div class="deep-field">
            <label class="deep-field-label">别称 / 昵称 / 头衔</label>
            <input
              v-model="draftAlias"
              class="deep-input"
              type="text"
              placeholder="例如：白衣剑客、林副帅"
            />
          </div>

          <!-- corePersona: textarea + 字符计数 -->
          <div class="deep-field">
            <label class="deep-field-label">核心人设（含内在矛盾）</label>
            <textarea
              v-model="draftCorePersona"
              class="deep-textarea"
              rows="3"
              placeholder="角色核心人设描述，须含内在矛盾"
            ></textarea>
            <div
              class="deep-char-count"
              :class="{ insufficient: draftCorePersona.length < CORE_PERSONA_MIN }"
            >{{ draftCorePersona.length }} / ≥{{ CORE_PERSONA_MIN }} 字符</div>
          </div>

          <!-- hiddenPersona: textarea + 字符计数 -->
          <div class="deep-field">
            <label class="deep-field-label">隐藏人设</label>
            <textarea
              v-model="draftHiddenPersona"
              class="deep-textarea"
              rows="3"
              placeholder="角色不愿示人的一面"
            ></textarea>
            <div
              class="deep-char-count"
              :class="{ insufficient: draftHiddenPersona.length < HIDDEN_PERSONA_MIN }"
            >{{ draftHiddenPersona.length }} / ≥{{ HIDDEN_PERSONA_MIN }} 字符</div>
          </div>

          <!-- realPersona: textarea + 字符计数 -->
          <div class="deep-field">
            <label class="deep-field-label">真实人设</label>
            <textarea
              v-model="draftRealPersona"
              class="deep-textarea"
              rows="4"
              placeholder="角色在剧情终局展现的真实自我"
            ></textarea>
            <div
              class="deep-char-count"
              :class="{ insufficient: draftRealPersona.length < REAL_PERSONA_MIN }"
            >{{ draftRealPersona.length }} / ≥{{ REAL_PERSONA_MIN }} 字符</div>
          </div>

          <!-- thoughtFragment: textarea + 字符计数 -->
          <div class="deep-field">
            <label class="deep-field-label">思想碎片</label>
            <textarea
              v-model="draftThoughtFragment"
              class="deep-textarea"
              rows="3"
              placeholder="反复出现在角色内心的独白片段"
            ></textarea>
            <div
              class="deep-char-count"
              :class="{ insufficient: draftThoughtFragment.length < THOUGHT_FRAGMENT_MIN }"
            >{{ draftThoughtFragment.length }} / ≥{{ THOUGHT_FRAGMENT_MIN }} 字符</div>
          </div>

          <!-- reactionPattern: textarea -->
          <div class="deep-field">
            <label class="deep-field-label">反应模式</label>
            <textarea
              v-model="draftReactionPattern"
              class="deep-textarea"
              rows="3"
              placeholder="角色在压力/冲突情境下的典型反应模式"
            ></textarea>
            <!-- Task 140: 补充 reactionPattern 字符计数（与其他 persona 字段一致,spec 要求 ≥20） -->
            <div
              class="deep-char-count"
              :class="{ insufficient: draftReactionPattern.length < REACTION_PATTERN_MIN }"
            >{{ draftReactionPattern.length }} / ≥{{ REACTION_PATTERN_MIN }} 字符</div>
          </div>

          <!-- appearanceJson: 结构化外貌表单 -->
          <div class="deep-field">
            <label class="deep-field-label">结构化外貌</label>

            <!-- 旧数据无 appearanceJson：展示旧 fieldGroup appearance 字符串为只读提示 + 升级按钮 -->
            <div v-if="!draftAppearanceJson" class="deep-appearance-legacy">
              <div class="deep-appearance-legacy-hint">旧格式外貌数据，编辑后将升级为结构化格式</div>
              <div class="deep-appearance-legacy-text">
                {{ legacyAppearanceText || '（暂无旧外貌数据）' }}
              </div>
              <button
                type="button"
                class="deep-upgrade-btn"
                @click="upgradeAppearance"
              >升级为结构化</button>
            </div>

            <!-- 已升级或本就存在 appearanceJson：可编辑的 7 子字段表单 -->
            <div v-else class="deep-appearance-form">
              <div class="deep-appearance-row">
                <label class="deep-appearance-label">年龄范围</label>
                <input
                  v-model="draftAppearanceJson.age"
                  class="deep-input"
                  type="text"
                  placeholder="例如：25-30 岁"
                />
              </div>
              <div class="deep-appearance-row">
                <label class="deep-appearance-label">面容特征</label>
                <input
                  v-model="draftAppearanceJson.face"
                  class="deep-input"
                  type="text"
                  placeholder="脸型、五官、肤色"
                />
              </div>
              <div class="deep-appearance-row">
                <label class="deep-appearance-label">发型发色</label>
                <input
                  v-model="draftAppearanceJson.hair"
                  class="deep-input"
                  type="text"
                  placeholder="例如：黑色长直发"
                />
              </div>
              <div class="deep-appearance-row">
                <label class="deep-appearance-label">衣着</label>
                <input
                  v-model="draftAppearanceJson.clothing"
                  class="deep-input"
                  type="text"
                  placeholder="款式、颜色、质感、层次"
                />
              </div>
              <div class="deep-appearance-row">
                <label class="deep-appearance-label">鞋子</label>
                <input
                  v-model="draftAppearanceJson.shoes"
                  class="deep-input"
                  type="text"
                  placeholder="例如：黑色软底布靴"
                />
              </div>
              <div class="deep-appearance-row">
                <label class="deep-appearance-label">随身物品</label>
                <input
                  v-model="draftAppearanceJson.accessories"
                  class="deep-input"
                  type="text"
                  placeholder="常随身携带的物品"
                />
              </div>
              <div class="deep-appearance-row">
                <label class="deep-appearance-label">体态与身高</label>
                <input
                  v-model="draftAppearanceJson.posture"
                  class="deep-input"
                  type="text"
                  placeholder="例如：身形修长、略显佝偻"
                />
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- 查看模式：只读展示深度字段（编辑模式下由上方表单覆盖） -->
      <template v-if="!isEditing">
        <!-- 秘密（只读） -->
        <div class="deep-section deep-section-readonly" v-if="draftSecrets.length">
          <div class="deep-section-header">秘密</div>
          <div
            v-for="(secret, i) in draftSecrets"
            :key="`secret-ro-${i}`"
            class="deep-readonly-item"
          >
            <div class="deep-readonly-text">{{ secret.content }}</div>
            <div class="deep-readonly-meta" v-if="secret.exposure || secret.impact">
              <span class="deep-readonly-tag" v-if="secret.exposure">曝光度：{{ secret.exposure }}</span>
              <span class="deep-readonly-impact" v-if="secret.impact">{{ secret.impact }}</span>
            </div>
          </div>
        </div>

        <!-- 情境切片（只读） -->
        <div class="deep-section deep-section-readonly" v-if="draftSceneSlices.length">
          <div class="deep-section-header">情境切片</div>
          <div
            v-for="(slice, i) in draftSceneSlices"
            :key="`slice-ro-${i}`"
            class="deep-readonly-item"
          >
            <div class="deep-readonly-text"><strong>触发：</strong>{{ slice.trigger }}</div>
            <div class="deep-readonly-text"><strong>行为：</strong>{{ slice.behavior }}</div>
            <div class="deep-readonly-text" v-if="slice.language"><strong>语言：</strong>{{ slice.language }}</div>
          </div>
        </div>

        <!-- 不确定性（只读） -->
        <div class="deep-section deep-section-readonly" v-if="draftAmbiguities.length">
          <div class="deep-section-header">不确定性</div>
          <div
            v-for="(amb, i) in draftAmbiguities"
            :key="`amb-ro-${i}`"
            class="deep-readonly-item"
          >
            <div class="deep-readonly-text">{{ amb }}</div>
          </div>
        </div>

        <!-- 角色深度字段（只读） -->
        <div class="deep-section deep-section-persona deep-section-readonly" v-if="hasAnyDeepField">
          <div class="deep-section-header">角色深度字段</div>

          <div class="deep-readonly-field" v-if="character.alias">
            <span class="deep-readonly-label">别称 / 昵称 / 头衔</span>
            <div class="deep-readonly-text">{{ character.alias }}</div>
          </div>

          <div class="deep-readonly-field" v-if="character.corePersona">
            <span class="deep-readonly-label">核心人设（含内在矛盾）</span>
            <div class="deep-readonly-text">{{ character.corePersona }}</div>
          </div>

          <div class="deep-readonly-field" v-if="character.hiddenPersona">
            <span class="deep-readonly-label">隐藏人设</span>
            <div class="deep-readonly-text">{{ character.hiddenPersona }}</div>
          </div>

          <div class="deep-readonly-field" v-if="character.realPersona">
            <span class="deep-readonly-label">真实人设</span>
            <div class="deep-readonly-text">{{ character.realPersona }}</div>
          </div>

          <div class="deep-readonly-field" v-if="character.thoughtFragment">
            <span class="deep-readonly-label">思想碎片</span>
            <div class="deep-readonly-text">{{ character.thoughtFragment }}</div>
          </div>

          <div class="deep-readonly-field" v-if="character.reactionPattern">
            <span class="deep-readonly-label">反应模式</span>
            <div class="deep-readonly-text">{{ character.reactionPattern }}</div>
          </div>

          <!-- 结构化外貌（只读） -->
          <div class="deep-readonly-field" v-if="character.appearanceJson">
            <span class="deep-readonly-label">结构化外貌</span>
            <div class="deep-appearance-readonly-grid">
              <div class="deep-appearance-readonly-row" v-if="character.appearanceJson.age">
                <span class="deep-appearance-readonly-label">年龄范围</span>
                <span class="deep-appearance-readonly-val">{{ character.appearanceJson.age }}</span>
              </div>
              <div class="deep-appearance-readonly-row" v-if="character.appearanceJson.face">
                <span class="deep-appearance-readonly-label">面容特征</span>
                <span class="deep-appearance-readonly-val">{{ character.appearanceJson.face }}</span>
              </div>
              <div class="deep-appearance-readonly-row" v-if="character.appearanceJson.hair">
                <span class="deep-appearance-readonly-label">发型发色</span>
                <span class="deep-appearance-readonly-val">{{ character.appearanceJson.hair }}</span>
              </div>
              <div class="deep-appearance-readonly-row" v-if="character.appearanceJson.clothing">
                <span class="deep-appearance-readonly-label">衣着</span>
                <span class="deep-appearance-readonly-val">{{ character.appearanceJson.clothing }}</span>
              </div>
              <div class="deep-appearance-readonly-row" v-if="character.appearanceJson.shoes">
                <span class="deep-appearance-readonly-label">鞋子</span>
                <span class="deep-appearance-readonly-val">{{ character.appearanceJson.shoes }}</span>
              </div>
              <div class="deep-appearance-readonly-row" v-if="character.appearanceJson.accessories">
                <span class="deep-appearance-readonly-label">随身物品</span>
                <span class="deep-appearance-readonly-val">{{ character.appearanceJson.accessories }}</span>
              </div>
              <div class="deep-appearance-readonly-row" v-if="character.appearanceJson.posture">
                <span class="deep-appearance-readonly-label">体态与身高</span>
                <span class="deep-appearance-readonly-val">{{ character.appearanceJson.posture }}</span>
              </div>
            </div>
          </div>
        </div>
      </template>
    </div>

    <DetailFooter
      :is-editing="isEditing"
      :is-saving="isSaving"
      @save="handleSave"
      @cancel="cancelEdit"
      @export="$emit('export')"
      @generate-worldbook="$emit('generate-worldbook')"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useDialog } from 'naive-ui'
import { toPlain } from '@/utils/reactive'
import type { CharacterFieldKey } from '../../../electron-main/types'
import FieldGroup from './FieldGroup.vue'
import DetailFooter from './DetailFooter.vue'

type Role = 'protagonist' | 'supporting' | 'antagonist' | 'group'
type TagKind = 'distilled' | 'worldbook'

// deep-style-engine Task 7: 角色深层字段类型定义
type SecretExposure = 'hidden' | 'hinted' | 'revealed'

interface Secret {
  content: string
  exposure: SecretExposure
  impact: string
}

interface SceneSlice {
  trigger: string
  behavior: string
  language: string
}

// 深度创作资产提取器 Task 14: 结构化外貌对象（与 electron-main/types AppearanceDetail 对齐）
interface AppearanceDetail {
  age: string        // 年龄范围
  face: string       // 面容特征
  hair: string       // 发型发色
  clothing: string   // 衣着
  shoes: string      // 鞋子
  accessories: string // 随身物品
  posture: string    // 体态与身高
}

interface Character {
  id: string
  name: string
  avatarText: string
  role: Role
  keywords: string[]
  tags: TagKind[]
  // deep-style-engine Task 7: 可选深层字段（由 store 传入，编辑模式可写）
  secrets?: Secret[]
  sceneSlices?: SceneSlice[]
  ambiguities?: string[]
  // 深度创作资产提取器 Task 14: 角色深度字段（可选，由 store 传入，编辑模式可写）
  alias?: string
  corePersona?: string
  hiddenPersona?: string
  realPersona?: string
  thoughtFragment?: string
  reactionPattern?: string
  appearanceJson?: AppearanceDetail
}

interface Dialogue {
  speaker: string
  text: string
}

// Task 17: 补全 id 和 fieldKey 可选字段,与 CharacterWorkshop 传递的 FieldGroupData 对齐
// Task 64: fieldKey 类型收窄为 CharacterFieldKey,与实际数据源(CharacterFieldGroup)对齐
interface FieldGroupData {
  id?: string
  fieldKey?: CharacterFieldKey
  label: string
  preview: string
  content: string
  type: 'text' | 'dialogue'
  dialogues: Dialogue[]
}

interface Props {
  character: Character
  fieldGroups: FieldGroupData[]
  // 深度创作资产提取器 Task 14: 旧 fieldGroup appearance 字符串
  // 当 character.appearanceJson 为 undefined 时，作为只读提示展示给用户
  legacyAppearanceText?: string
  // DYN-0016: 保存中状态，由父组件传入用于禁用保存按钮
  isSaving?: boolean
}

const props = defineProps<Props>()

// DYN-0010 / DYN-0014: 离散 dialog API，用于未保存确认与草稿恢复确认
const dialog = useDialog()

// 深度创作资产提取器 Task 14: 各 persona 字段最小字符要求（与 spec 一致）
const CORE_PERSONA_MIN = 30
const HIDDEN_PERSONA_MIN = 20
const REAL_PERSONA_MIN = 50
const THOUGHT_FRAGMENT_MIN = 30
const REACTION_PATTERN_MIN = 20

// deep-style-engine Task 7: save 事件 payload 扩展 secrets/sceneSlices/ambiguities
// 深度创作资产提取器 Task 14: 进一步扩展 alias/corePersona/hiddenPersona/realPersona/
// thoughtFragment/reactionPattern/appearanceJson 七个深度字段
const emit = defineEmits<{
  save: [payload?: {
    name: string
    role?: Role
    fieldGroups: FieldGroupData[]
    secrets?: Secret[]
    sceneSlices?: SceneSlice[]
    ambiguities?: string[]
    alias?: string
    corePersona?: string
    hiddenPersona?: string
    realPersona?: string
    thoughtFragment?: string
    reactionPattern?: string
    appearanceJson?: AppearanceDetail | null
  }]
  export: []
  'generate-worldbook': []
}>()

const isEditing = ref(false)
const draftName = ref(props.character.name)
const draftFieldGroups = ref<FieldGroupData[]>(cloneFieldGroups(props.fieldGroups))

const editingRole = ref<Role>(props.character.role)
const roleOptions = [
  { label: '主角', value: 'protagonist' },
  { label: '配角', value: 'supporting' },
  { label: '反派', value: 'antagonist' },
  { label: '群体', value: 'group' },
]

// deep-style-engine Task 7: 深层字段草稿（编辑模式下绑定表单）
const draftSecrets = ref<Secret[]>(cloneSecrets(props.character.secrets))
const draftSceneSlices = ref<SceneSlice[]>(cloneSceneSlices(props.character.sceneSlices))
const draftAmbiguities = ref<string[]>(cloneAmbiguities(props.character.ambiguities))

// 深度创作资产提取器 Task 14: 角色深度字段草稿
const draftAlias = ref<string>(props.character.alias || '')
const draftCorePersona = ref<string>(props.character.corePersona || '')
const draftHiddenPersona = ref<string>(props.character.hiddenPersona || '')
const draftRealPersona = ref<string>(props.character.realPersona || '')
const draftThoughtFragment = ref<string>(props.character.thoughtFragment || '')
const draftReactionPattern = ref<string>(props.character.reactionPattern || '')
// appearanceJson 草稿：null 表示尚未升级（旧数据无结构化外貌）；
// 一旦用户点击"升级为结构化"，则初始化为空 AppearanceDetail 对象
const draftAppearanceJson = ref<AppearanceDetail | null>(
  cloneAppearanceDetail(props.character.appearanceJson),
)

// 查看模式下判断是否有任何深度字段可展示
const hasAnyDeepField = computed(() =>
  !!(props.character.alias ||
     props.character.corePersona ||
     props.character.hiddenPersona ||
     props.character.realPersona ||
     props.character.thoughtFragment ||
     props.character.reactionPattern ||
     props.character.appearanceJson)
)

function cloneFieldGroups(groups: FieldGroupData[]): FieldGroupData[] {
  return groups.map((g) => ({
    ...g,
    dialogues: g.dialogues.map((d) => ({ ...d })),
  }))
}

// deep-style-engine Task 7: 深拷贝辅助函数，避免草稿与 store 共享引用
function cloneSecrets(secrets?: Secret[]): Secret[] {
  if (!Array.isArray(secrets)) return []
  return secrets.map((s) => ({
    content: s.content || '',
    exposure: (s.exposure as SecretExposure) || 'hidden',
    impact: s.impact || '',
  }))
}

function cloneSceneSlices(slices?: SceneSlice[]): SceneSlice[] {
  if (!Array.isArray(slices)) return []
  return slices.map((s) => ({
    trigger: s.trigger || '',
    behavior: s.behavior || '',
    language: s.language || '',
  }))
}

function cloneAmbiguities(ambiguities?: string[]): string[] {
  if (!Array.isArray(ambiguities)) return []
  return ambiguities.map((a) => String(a))
}

// 深度创作资产提取器 Task 14: 深拷贝 AppearanceDetail
// 旧数据 appearanceJson 为 undefined 时返回 null（标记"未升级"状态）
function cloneAppearanceDetail(ap?: AppearanceDetail): AppearanceDetail | null {
  if (!ap || typeof ap !== 'object') return null
  return {
    age: ap.age || '',
    face: ap.face || '',
    hair: ap.hair || '',
    clothing: ap.clothing || '',
    shoes: ap.shoes || '',
    accessories: ap.accessories || '',
    posture: ap.posture || '',
  }
}

// 升级旧外貌字符串为结构化表单：初始化空 AppearanceDetail，表单转为可编辑
function upgradeAppearance() {
  if (draftAppearanceJson.value) return
  draftAppearanceJson.value = {
    age: '',
    face: '',
    hair: '',
    clothing: '',
    shoes: '',
    accessories: '',
    posture: '',
  }
}

// DYN-0013/DYN-0010/DYN-0015: 检查草稿是否与角色原始数据存在差异
// 用于在切换角色 / 重新进入编辑 / 新建角色时弹确认框
const hasUnsavedChanges = computed(() => {
  if (draftName.value !== props.character.name) return true
  if (editingRole.value !== props.character.role) return true
  // 比较字段组（content / preview / dialogues）
  const groups = props.fieldGroups
  if (draftFieldGroups.value.length !== groups.length) return true
  for (let i = 0; i < draftFieldGroups.value.length; i++) {
    const d = draftFieldGroups.value[i]
    const o = groups[i]
    if (!o) return true
    if (d.content !== o.content) return true
    if (d.preview !== o.preview) return true
    if (JSON.stringify(d.dialogues) !== JSON.stringify(o.dialogues)) return true
  }
  // 比较深层字段
  if (JSON.stringify(draftSecrets.value) !== JSON.stringify(cloneSecrets(props.character.secrets))) return true
  if (JSON.stringify(draftSceneSlices.value) !== JSON.stringify(cloneSceneSlices(props.character.sceneSlices))) return true
  if (JSON.stringify(draftAmbiguities.value) !== JSON.stringify(cloneAmbiguities(props.character.ambiguities))) return true
  if (draftAlias.value !== (props.character.alias || '')) return true
  if (draftCorePersona.value !== (props.character.corePersona || '')) return true
  if (draftHiddenPersona.value !== (props.character.hiddenPersona || '')) return true
  if (draftRealPersona.value !== (props.character.realPersona || '')) return true
  if (draftThoughtFragment.value !== (props.character.thoughtFragment || '')) return true
  if (draftReactionPattern.value !== (props.character.reactionPattern || '')) return true
  if (JSON.stringify(draftAppearanceJson.value) !== JSON.stringify(cloneAppearanceDetail(props.character.appearanceJson))) return true
  return false
})

// DYN-0014: 草稿持久化到 localStorage，崩溃后可恢复
const DRAFT_KEY = computed(() => `character-draft-${props.character.id}`)
let draftSaveTimer: number | null = null

function clearDraftTimer() {
  if (draftSaveTimer !== null) {
    clearTimeout(draftSaveTimer)
    draftSaveTimer = null
  }
}

// 编辑模式下，草稿变更后 3 秒写入 localStorage（防抖）
watch(
  [draftName, draftFieldGroups, editingRole, draftSecrets, draftSceneSlices, draftAmbiguities,
   draftAlias, draftCorePersona, draftHiddenPersona, draftRealPersona, draftThoughtFragment,
   draftReactionPattern, draftAppearanceJson],
  () => {
    if (!isEditing.value) return
    clearDraftTimer()
    draftSaveTimer = window.setTimeout(() => {
      try {
        localStorage.setItem(DRAFT_KEY.value, JSON.stringify({
          draftName: draftName.value,
          draftFieldGroups: toPlain(draftFieldGroups.value),
          editingRole: editingRole.value,
          draftSecrets: toPlain(draftSecrets.value),
          draftSceneSlices: toPlain(draftSceneSlices.value),
          draftAmbiguities: toPlain(draftAmbiguities.value),
          draftAlias: draftAlias.value,
          draftCorePersona: draftCorePersona.value,
          draftHiddenPersona: draftHiddenPersona.value,
          draftRealPersona: draftRealPersona.value,
          draftThoughtFragment: draftThoughtFragment.value,
          draftReactionPattern: draftReactionPattern.value,
          draftAppearanceJson: toPlain(draftAppearanceJson.value),
        }))
      } catch {
        // 忽略序列化或存储失败（如 quota 超限）
      }
    }, 3000)
  },
)

// DYN-0014: 保存成功后清除草稿
function onSaved() {
  clearDraftTimer()
  try {
    localStorage.removeItem(DRAFT_KEY.value)
  } catch {
    // 忽略删除失败
  }
}

// 从 props 同步草稿（enterEdit / cancelEdit / 切换角色 共用）
function syncDraftFromProps() {
  draftName.value = props.character.name
  editingRole.value = props.character.role
  draftFieldGroups.value = cloneFieldGroups(props.fieldGroups)
  draftSecrets.value = cloneSecrets(props.character.secrets)
  draftSceneSlices.value = cloneSceneSlices(props.character.sceneSlices)
  draftAmbiguities.value = cloneAmbiguities(props.character.ambiguities)
  draftAlias.value = props.character.alias || ''
  draftCorePersona.value = props.character.corePersona || ''
  draftHiddenPersona.value = props.character.hiddenPersona || ''
  draftRealPersona.value = props.character.realPersona || ''
  draftThoughtFragment.value = props.character.thoughtFragment || ''
  draftReactionPattern.value = props.character.reactionPattern || ''
  draftAppearanceJson.value = cloneAppearanceDetail(props.character.appearanceJson)
}

// 当选中角色变化时，同步草稿
// Bug 修复: 即使在编辑模式，切换角色时也必须同步草稿，否则右侧面板会锁定在旧角色内容
// 如果当前在编辑模式，先退出编辑模式再同步（丢弃未保存的草稿）
watch(
  () => props.character.id,
  () => {
    if (isEditing.value) {
      isEditing.value = false
    }
    clearDraftTimer()
    syncDraftFromProps()
  },
)

// Task 132: props.fieldGroups 来自父组件 computed(selectedFieldGroups),每次依赖变化返回新数组引用,
// 引用变化即可触发 watch,无需 deep: true
watch(
  () => props.fieldGroups,
  () => {
    if (!isEditing.value) {
      draftFieldGroups.value = cloneFieldGroups(props.fieldGroups)
    }
  },
)

const roleLabel = computed(() => {
  switch (props.character.role) {
    case 'protagonist':
      return '主角'
    case 'supporting':
      return '配角'
    case 'antagonist':
      return '反派'
    case 'group':
      return '群体'
    default:
      return ''
  }
})

// DYN-0010: 重新进入编辑前，若当前已有未保存修改，弹确认框避免静默覆盖草稿
function enterEdit() {
  if (isEditing.value && hasUnsavedChanges.value) {
    dialog.warning({
      title: '确认丢弃修改',
      content: '当前角色有未保存的修改，是否丢弃？',
      positiveText: '丢弃修改',
      negativeText: '继续编辑',
      onPositiveClick: () => {
        // 用户选择丢弃：清除 localStorage 草稿，避免 doEnterEdit 又询问是否恢复
        clearDraftTimer()
        try { localStorage.removeItem(DRAFT_KEY.value) } catch { /* ignore */ }
        doEnterEdit(true)
      },
      onNegativeClick: () => {},
    })
    return
  }
  doEnterEdit(false)
}

// DYN-0014: 进入编辑时检查是否有崩溃前未保存的草稿
// skipDraftCheck: 当从"丢弃修改"确认框进入时为 true，跳过草稿恢复询问
function doEnterEdit(skipDraftCheck: boolean) {
  if (!skipDraftCheck) {
    let savedDraft: string | null = null
    try { savedDraft = localStorage.getItem(DRAFT_KEY.value) } catch { /* ignore */ }
    if (savedDraft) {
      try {
        const draft = JSON.parse(savedDraft)
        dialog.warning({
          title: '发现未保存的草稿',
          content: '是否恢复上次未保存的编辑？',
          positiveText: '恢复草稿',
          negativeText: '丢弃草稿',
          onPositiveClick: () => {
            draftName.value = draft.draftName ?? props.character.name
            editingRole.value = draft.editingRole ?? props.character.role
            draftFieldGroups.value = Array.isArray(draft.draftFieldGroups)
              ? draft.draftFieldGroups
              : cloneFieldGroups(props.fieldGroups)
            draftSecrets.value = Array.isArray(draft.draftSecrets)
              ? draft.draftSecrets
              : cloneSecrets(props.character.secrets)
            draftSceneSlices.value = Array.isArray(draft.draftSceneSlices)
              ? draft.draftSceneSlices
              : cloneSceneSlices(props.character.sceneSlices)
            draftAmbiguities.value = Array.isArray(draft.draftAmbiguities)
              ? draft.draftAmbiguities
              : cloneAmbiguities(props.character.ambiguities)
            draftAlias.value = draft.draftAlias ?? props.character.alias ?? ''
            draftCorePersona.value = draft.draftCorePersona ?? props.character.corePersona ?? ''
            draftHiddenPersona.value = draft.draftHiddenPersona ?? props.character.hiddenPersona ?? ''
            draftRealPersona.value = draft.draftRealPersona ?? props.character.realPersona ?? ''
            draftThoughtFragment.value = draft.draftThoughtFragment ?? props.character.thoughtFragment ?? ''
            draftReactionPattern.value = draft.draftReactionPattern ?? props.character.reactionPattern ?? ''
            draftAppearanceJson.value = draft.draftAppearanceJson !== undefined
              ? draft.draftAppearanceJson
              : cloneAppearanceDetail(props.character.appearanceJson)
            isEditing.value = true
          },
          onNegativeClick: () => {
            try { localStorage.removeItem(DRAFT_KEY.value) } catch { /* ignore */ }
            clearDraftTimer()
            syncDraftFromProps()
            isEditing.value = true
          },
        })
        return
      } catch {
        // 草稿解析失败，清除后正常进入编辑
        try { localStorage.removeItem(DRAFT_KEY.value) } catch { /* ignore */ }
      }
    }
  }
  clearDraftTimer()
  syncDraftFromProps()
  isEditing.value = true
}

function cancelEdit() {
  isEditing.value = false
  clearDraftTimer()
  // 取消编辑时清除草稿，避免下次进入时误恢复已放弃的修改
  try { localStorage.removeItem(DRAFT_KEY.value) } catch { /* ignore */ }
  syncDraftFromProps()
}

function handleSave() {
  if (isEditing.value) {
    emit('save', {
      name: draftName.value.trim() || props.character.name,
      role: editingRole.value,
      fieldGroups: draftFieldGroups.value,
      // deep-style-engine Task 7: 携带深层字段以便父组件持久化
      secrets: draftSecrets.value,
      sceneSlices: draftSceneSlices.value,
      ambiguities: draftAmbiguities.value,
      // 深度创作资产提取器 Task 14: 携带 7 个深度字段以便父组件持久化
      // appearanceJson 为 null 时表示用户未升级，传 null 让父组件保持 undefined 语义
      alias: draftAlias.value,
      corePersona: draftCorePersona.value,
      hiddenPersona: draftHiddenPersona.value,
      realPersona: draftRealPersona.value,
      thoughtFragment: draftThoughtFragment.value,
      reactionPattern: draftReactionPattern.value,
      appearanceJson: draftAppearanceJson.value,
    })
    isEditing.value = false
  } else {
    emit('save')
  }
}

// Task 8: 暴露 enterEdit 方法供父组件 CharacterWorkshop 通过 ref 调用
// 父组件 handleEdit 时设置 currentCharacterId 后,通过 nextTick 等 props 更新,
// 再调用此方法进入编辑模式
// DYN-0013/DYN-0015: 暴露 isEditing / hasUnsavedChanges 供父组件在切换角色 / 新建角色前检查
// DYN-0014: 暴露 onSaved 供父组件在保存成功后清除 localStorage 草稿
defineExpose({
  enterEdit,
  isEditing,
  hasUnsavedChanges,
  onSaved,
})

function updateDraftContent(index: number, value: string) {
  draftFieldGroups.value[index].content = value
  draftFieldGroups.value[index].preview = value.slice(0, 30)
}

function updateDraftDialogues(index: number, value: Dialogue[]) {
  draftFieldGroups.value[index].dialogues = value
}

// deep-style-engine Task 7: 秘密列表增删
function addSecret() {
  draftSecrets.value.push({ content: '', exposure: 'hidden', impact: '' })
}
function removeSecret(index: number) {
  draftSecrets.value.splice(index, 1)
}

// 情境切片列表增删
function addSceneSlice() {
  draftSceneSlices.value.push({ trigger: '', behavior: '', language: '' })
}
function removeSceneSlice(index: number) {
  draftSceneSlices.value.splice(index, 1)
}

// 不确定性列表增删
function addAmbiguity() {
  draftAmbiguities.value.push('')
}
function removeAmbiguity(index: number) {
  draftAmbiguities.value.splice(index, 1)
}
</script>

<style scoped>
.detail-panel {
  background: var(--bg-base-default);
  border-left: 1px solid var(--border-neutral-l1);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.detail-header {
  padding: var(--spacer-12) var(--spacer-16);
  border-bottom: 1px solid var(--border-neutral-l1);
  display: flex;
  align-items: flex-start;
  gap: var(--spacer-12);
}

.detail-avatar {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--heading-sm-font-size);
  font-weight: 600;
  color: var(--text-onbrand);
  background: var(--bg-brand);
  flex-shrink: 0;
}

.detail-meta {
  flex: 1;
  min-width: 0;
}

.detail-name {
  font-size: var(--heading-sm-font-size);
  font-weight: 600;
  color: var(--text-default);
  margin-bottom: var(--spacer-4);
}

.detail-name-input {
  width: 100%;
  font-size: var(--heading-sm-font-size);
  font-weight: 600;
  color: var(--text-default);
  background: var(--bg-base-tertiary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-4);
  padding: var(--spacer-4) var(--spacer-8);
  margin-bottom: var(--spacer-4);
  outline: none;
}

.detail-name-input:focus {
  border-color: var(--border-brand);
}

.detail-role-line {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
}

.role-chip {
  display: inline-block;
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  padding: 1px var(--spacer-6);
  border-radius: var(--radius-full);
  line-height: 14px;
  flex-shrink: 0;
}

.role-protagonist {
  background: color-mix(in srgb, var(--bg-brand) 15%, transparent);
  color: var(--accent-coral);
}

.role-supporting {
  background: var(--status-primary-surface-l1);
  color: var(--accent-blue);
}

.role-antagonist {
  background: color-mix(in srgb, var(--accent-violet) 15%, transparent);
  color: var(--accent-violet);
}

.role-group {
  background: color-mix(in srgb, var(--accent-amber) 15%, transparent);
  color: var(--accent-amber);
}

.card-tag {
  font-size: var(--font-size-wc-badge);
  padding: 0 var(--spacer-4);
  border-radius: var(--radius-full);
  line-height: 14px;
}

.tag-distilled {
  background: var(--status-success-surface-l1);
  color: var(--status-success-default);
}

.detail-body {
  flex: 1;
  overflow-y: auto;
  padding: var(--spacer-8) var(--spacer-16);
}

/* deep-style-engine Task 7: 秘密 / 情境切片 / 不确定性 表单区 */
.deep-section {
  margin-top: var(--spacer-12);
  padding: var(--spacer-8);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-6);
  background: var(--bg-overlay-l1);
}

.deep-section-header {
  font-size: var(--body-sm-strong-font-size);
  font-weight: 600;
  color: var(--text-default);
  margin-bottom: var(--spacer-6);
}

.deep-row {
  display: flex;
  align-items: flex-start;
  gap: var(--spacer-6);
  margin-bottom: var(--spacer-4);
}

.deep-row-secret {
  flex-wrap: wrap;
}

.deep-row-slice,
.deep-row-amb {
  align-items: center;
}

.deep-textarea,
.deep-input,
.deep-select {
  background: var(--bg-base-tertiary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-4);
  padding: var(--spacer-4) var(--spacer-8);
  color: var(--text-default);
  font-size: var(--body-sm-font-size);
  line-height: var(--body-sm-line-height);
  outline: none;
  font-family: var(--font-family-default);
  box-sizing: border-box;
}

.deep-textarea {
  width: 100%;
  min-height: 48px;
  resize: vertical;
  margin-bottom: var(--spacer-4);
}

.deep-input {
  flex: 1;
  min-width: 0;
}

.deep-select {
  flex-shrink: 0;
  min-width: 80px;
  cursor: pointer;
}

.deep-textarea:focus,
.deep-input:focus,
.deep-select:focus {
  border-color: var(--border-brand);
}

.deep-textarea::placeholder,
.deep-input::placeholder {
  color: var(--text-tertiary);
}

.deep-remove-btn {
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  background: none;
  border: none;
  color: var(--icon-tertiary);
  cursor: pointer;
  font-size: var(--body-base-font-size);
  padding: 0;
  line-height: 1;
}

.deep-remove-btn:hover {
  color: var(--status-error-default);
}

.deep-add-btn {
  display: block;
  margin-top: var(--spacer-4);
  background: none;
  border: 1px dashed var(--border-neutral-l1);
  color: var(--text-tertiary);
  cursor: pointer;
  padding: var(--spacer-4) var(--spacer-8);
  border-radius: var(--radius-4);
  font-size: var(--body-xs-font-size);
  width: 100%;
  transition: color var(--duration-fast) var(--ease-out),
    border-color var(--duration-fast) var(--ease-out);
  font-family: var(--font-family-default);
}

.deep-add-btn:hover {
  color: var(--text-default);
  border-color: var(--border-neutral-l2);
}

/* 深度创作资产提取器 Task 14: 角色深度字段表单样式 */
.deep-section-persona .deep-field {
  margin-bottom: var(--spacer-6);
}

.deep-section-persona .deep-field:last-child {
  margin-bottom: 0;
}

/* 查看模式只读展示样式 */
.deep-section-readonly {
  background: var(--bg-overlay-l1);
}

.deep-readonly-item {
  padding: var(--spacer-4) 0;
  border-bottom: 1px solid var(--border-neutral-l1);
}

.deep-readonly-item:last-child {
  border-bottom: none;
}

.deep-readonly-text {
  font-size: var(--body-sm-font-size);
  color: var(--text-default);
  line-height: 1.6;
  margin-bottom: var(--spacer-2);
}

.deep-readonly-text:last-child {
  margin-bottom: 0;
}

.deep-readonly-meta {
  display: flex;
  gap: var(--spacer-4);
  flex-wrap: wrap;
  margin-top: var(--spacer-2);
}

.deep-readonly-tag {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  background: var(--bg-overlay-l2);
  padding: var(--spacer-2) var(--spacer-6);
  border-radius: var(--radius-4);
}

.deep-readonly-impact {
  font-size: var(--body-xs-font-size);
  color: var(--text-secondary);
}

.deep-readonly-field {
  margin-bottom: var(--spacer-6);
}

.deep-readonly-field:last-child {
  margin-bottom: 0;
}

.deep-readonly-label {
  display: block;
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  color: var(--text-secondary);
  margin-bottom: var(--spacer-2);
}

.deep-appearance-readonly-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--spacer-4);
}

.deep-appearance-readonly-row {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-2);
}

.deep-appearance-readonly-label {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
}

.deep-appearance-readonly-val {
  font-size: var(--body-sm-font-size);
  color: var(--text-default);
}

.deep-field-label {
  display: block;
  font-size: var(--body-xs-font-size);
  font-weight: 500;
  color: var(--text-secondary);
  margin-bottom: var(--spacer-4);
}

/* 字符计数：默认次要色；不达标时切换为警告色提示用户 */
.deep-char-count {
  margin-top: var(--spacer-4);
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  text-align: right;
}

.deep-char-count.insufficient {
  color: var(--status-warning-default);
}

/* 旧外貌数据只读提示 + 升级按钮 */
.deep-appearance-legacy {
  padding: var(--spacer-6) var(--spacer-8);
  border: 1px dashed var(--border-neutral-l1);
  border-radius: var(--radius-4);
  background: var(--bg-base-tertiary);
}

.deep-appearance-legacy-hint {
  font-size: var(--body-xs-font-size);
  color: var(--status-warning-default);
  margin-bottom: var(--spacer-4);
}

.deep-appearance-legacy-text {
  font-size: var(--body-sm-font-size);
  color: var(--text-secondary);
  line-height: var(--body-sm-line-height);
  white-space: pre-wrap;
  margin-bottom: var(--spacer-6);
}

.deep-upgrade-btn {
  background: none;
  border: 1px solid var(--border-neutral-l2);
  color: var(--text-default);
  cursor: pointer;
  padding: var(--spacer-4) var(--spacer-8);
  border-radius: var(--radius-4);
  font-size: var(--body-xs-font-size);
  font-family: var(--font-family-default);
  transition: color var(--duration-fast) var(--ease-out),
    border-color var(--duration-fast) var(--ease-out),
    background var(--duration-fast) var(--ease-out);
}

.deep-upgrade-btn:hover {
  background: var(--bg-overlay-l3);
  border-color: var(--border-brand);
}

/* 结构化外貌 7 子字段表单 */
.deep-appearance-row {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
  margin-bottom: var(--spacer-4);
}

.deep-appearance-row:last-child {
  margin-bottom: 0;
}

.deep-appearance-label {
  font-size: var(--body-xs-font-size);
  color: var(--text-secondary);
  width: 72px;
  flex-shrink: 0;
}

.deep-appearance-row .deep-input {
  flex: 1;
}
</style>
