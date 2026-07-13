<template>
  <div class="control-panel">
    <!-- 面板顶部：标题 + 重置全部按钮 -->
    <div class="control-header">
      <span class="control-title">创作控制</span>
      <div class="header-actions">
        <n-button
          v-if="store.conflicts.length > 0"
          size="small"
          quaternary
          @click="checkConflicts"
        >
          冲突检测
        </n-button>
        <n-button size="small" quaternary @click="store.resetControlItems">
          重置全部
        </n-button>
      </div>
    </div>

    <!-- 冲突提示条 -->
    <div
      v-if="store.conflicts.length > 0"
      ref="conflictBannerRef"
      class="conflict-banner"
    >
      <svg class="conflict-icon" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 2L1 21h22L12 2zm0 3.83L19.53 19H4.47L12 5.83zM11 10v4h2v-4h-2zm0 6v2h2v-2h-2z"
        />
      </svg>
      <span class="conflict-text">检测到 {{ store.conflicts.length }} 处配置冲突</span>
      <n-button
        size="tiny"
        quaternary
        @click="showConflictDetails = !showConflictDetails"
      >
        {{ showConflictDetails ? '收起' : '详情' }}
      </n-button>
    </div>
    <div
      v-if="showConflictDetails && store.conflicts.length > 0"
      class="conflict-details"
    >
      <div v-for="(c, i) in store.conflicts" :key="i" class="conflict-item">
        {{ c.message }}
      </div>
    </div>

    <!-- 可滚动控制项区域 -->
    <div class="control-content scroll-hover">
      <!-- 预设方案选择器 -->
      <div class="control-item preset-selector">
        <label class="item-label">预设方案</label>
        <n-select
          v-model:value="selectedPreset"
          :options="presetOptions"
          size="small"
          placeholder="选择预设方案快速配置"
          @update:value="onPresetChange"
        />
      </div>

      <!-- ===== 基础配置区（默认展开） ===== -->
      <div class="control-section">
        <div class="section-title">基础配置</div>

        <!-- 字数目标 -->
        <div class="control-item" :class="{ modified: store.isControlModified('wordCount') }">
          <label class="item-label">字数目标</label>
          <n-input
            v-model:value="store.controlItems.wordCount"
            placeholder="如 500-1000，留空则AI自行判断"
            size="small"
          />
        </div>

        <!-- 叙事节奏 -->
        <div class="control-item" :class="{ modified: store.isControlModified('narrativePace') }">
          <label class="item-label">
            叙事节奏
            <span class="item-value" aria-live="polite">{{ store.controlItems.narrativePace }}</span>
          </label>
          <n-slider
            v-model:value="store.controlItems.narrativePace"
            :min="0"
            :max="10"
            :step="2.5"
            :tooltip="false"
            :aria-valuetext="getTierData('narrativePace', store.controlItems.narrativePace).userDescription"
            @update:value="(v: number) => store.controlItems.narrativePace = snapToTier(v)"
          />
          <div class="tier-labels">
            <span
              v-for="(tier, idx) in SLIDER_TIERS.narrativePace"
              :key="idx"
              class="tier-label"
              :class="{ active: getTierIndex(store.controlItems.narrativePace) === idx + 1 }"
              tabindex="0"
              role="button"
              @click="store.controlItems.narrativePace = TIER_VALUES[idx]"
              @keydown.enter="store.controlItems.narrativePace = TIER_VALUES[idx]"
            >
              {{ tier.label }}
            </span>
          </div>
          <p class="tier-description">{{ getTierData('narrativePace', store.controlItems.narrativePace).userDescription }}</p>
        </div>

        <!-- 角色主视角（复合控件：视角类型 + 视角角色 + 视角限制） -->
        <div class="control-item" :class="{ modified: store.isControlModified('perspectiveType') || store.isControlModified('characterPerspective') || store.isControlModified('perspectiveLimitation') }">
          <label class="item-label">角色主视角</label>
          <div class="perspective-group">
            <n-select
              v-model:value="store.controlItems.perspectiveType"
              :options="perspectiveTypeOptions"
              size="small"
              placeholder="视角类型"
            />
            <n-select
              v-model:value="store.controlItems.characterPerspective"
              :options="characterPerspectiveOptions"
              size="small"
              placeholder="视角角色"
              :disabled="!perspectiveCharacterEnabled"
            />
            <n-input
              v-model:value="store.controlItems.perspectiveLimitation"
              size="small"
              placeholder="视角限制说明，如：不能看到反派内心"
            />
          </div>
        </div>

        <!-- 情绪基调 + 情绪强度 -->
        <div class="control-item" :class="{ modified: store.isControlModified('emotionalTone') || store.isControlModified('emotionalIntensity'), 'conflict-warning': isItemInConflict('emotionalTone') }">
          <label class="item-label">情绪基调</label>
          <n-select
            v-model:value="store.controlItems.emotionalTone"
            :options="emotionalToneOptions"
            size="small"
          />
          <div class="emotional-intensity-group" v-if="emotionalIntensityEnabled">
            <label class="sub-label">
              情绪强度
              <span class="item-value" aria-live="polite">{{ store.controlItems.emotionalIntensity }}</span>
            </label>
            <n-slider
              v-model:value="store.controlItems.emotionalIntensity"
              :min="0"
              :max="10"
              :step="2.5"
              :tooltip="false"
              :aria-valuetext="getTierData('emotionalIntensity', store.controlItems.emotionalIntensity).userDescription"
              @update:value="(v: number) => store.controlItems.emotionalIntensity = snapToTier(v)"
            />
            <div class="tier-labels">
              <span
                v-for="(tier, idx) in SLIDER_TIERS.emotionalIntensity"
                :key="idx"
                class="tier-label"
                :class="{ active: getTierIndex(store.controlItems.emotionalIntensity) === idx + 1 }"
                tabindex="0"
                role="button"
                @click="store.controlItems.emotionalIntensity = TIER_VALUES[idx]"
                @keydown.enter="store.controlItems.emotionalIntensity = TIER_VALUES[idx]"
              >
                {{ tier.label }}
              </span>
            </div>
            <p class="tier-description">{{ getTierData('emotionalIntensity', store.controlItems.emotionalIntensity).userDescription }}</p>
          </div>
        </div>

        <!-- 信息释放密度 -->
        <div class="control-item" :class="{ modified: store.isControlModified('infoDensity'), 'conflict-warning': isItemInConflict('infoDensity') }">
          <label class="item-label">
            信息释放密度
            <span class="item-value" aria-live="polite">{{ store.controlItems.infoDensity }}</span>
          </label>
          <n-slider
            v-model:value="store.controlItems.infoDensity"
            :min="0"
            :max="10"
            :step="2.5"
            :tooltip="false"
            :aria-valuetext="getTierData('infoDensity', store.controlItems.infoDensity).userDescription"
            @update:value="(v: number) => store.controlItems.infoDensity = snapToTier(v)"
          />
          <div class="tier-labels">
            <span
              v-for="(tier, idx) in SLIDER_TIERS.infoDensity"
              :key="idx"
              class="tier-label"
              :class="{ active: getTierIndex(store.controlItems.infoDensity) === idx + 1 }"
              tabindex="0"
              role="button"
              @click="store.controlItems.infoDensity = TIER_VALUES[idx]"
              @keydown.enter="store.controlItems.infoDensity = TIER_VALUES[idx]"
            >
              {{ tier.label }}
            </span>
          </div>
          <p class="tier-description">{{ getTierData('infoDensity', store.controlItems.infoDensity).userDescription }}</p>
        </div>

        <!-- 对话与叙述比例 -->
        <div class="control-item" :class="{ modified: store.isControlModified('dialogueRatio'), 'conflict-warning': isItemInConflict('dialogueRatio') }">
          <label class="item-label">
            对话与叙述比例
            <span class="item-value" aria-live="polite">{{ store.controlItems.dialogueRatio }}</span>
          </label>
          <n-slider
            v-model:value="store.controlItems.dialogueRatio"
            :min="0"
            :max="10"
            :step="2.5"
            :tooltip="false"
            :aria-valuetext="getTierData('dialogueRatio', store.controlItems.dialogueRatio).userDescription"
            @update:value="(v: number) => store.controlItems.dialogueRatio = snapToTier(v)"
          />
          <div class="tier-labels">
            <span
              v-for="(tier, idx) in SLIDER_TIERS.dialogueRatio"
              :key="idx"
              class="tier-label"
              :class="{ active: getTierIndex(store.controlItems.dialogueRatio) === idx + 1 }"
              tabindex="0"
              role="button"
              @click="store.controlItems.dialogueRatio = TIER_VALUES[idx]"
              @keydown.enter="store.controlItems.dialogueRatio = TIER_VALUES[idx]"
            >
              {{ tier.label }}
            </span>
          </div>
          <p class="tier-description">{{ getTierData('dialogueRatio', store.controlItems.dialogueRatio).userDescription }}</p>
        </div>
      </div>

      <!-- ===== 续写专属控制项（仅 continue 模式显示） ===== -->
      <div class="control-section" v-if="store.currentMode === 'continue' || store.currentMode === 'rewrite'">
        <div class="section-title">续写控制</div>

        <!-- 衔接紧密度 -->
        <div class="control-item" :class="{ modified: store.isControlModified('cohesionDensity') }">
          <label class="item-label">
            衔接紧密度
            <span class="item-value" aria-live="polite">{{ store.controlItems.cohesionDensity }}</span>
          </label>
          <n-slider
            v-model:value="store.controlItems.cohesionDensity"
            :min="0"
            :max="10"
            :step="2.5"
            :tooltip="false"
            :aria-valuetext="getTierData('cohesionDensity', store.controlItems.cohesionDensity).userDescription"
            @update:value="(v: number) => store.controlItems.cohesionDensity = snapToTier(v)"
          />
          <div class="tier-labels">
            <span
              v-for="(tier, idx) in SLIDER_TIERS.cohesionDensity"
              :key="idx"
              class="tier-label"
              :class="{ active: getTierIndex(store.controlItems.cohesionDensity) === idx + 1 }"
              tabindex="0"
              role="button"
              @click="store.controlItems.cohesionDensity = TIER_VALUES[idx]"
              @keydown.enter="store.controlItems.cohesionDensity = TIER_VALUES[idx]"
            >
              {{ tier.label }}
            </span>
          </div>
          <p class="tier-description">{{ getTierData('cohesionDensity', store.controlItems.cohesionDensity).userDescription }}</p>
        </div>

        <!-- 时间线控制 -->
        <div class="control-item" :class="{ modified: store.isControlModified('timelineControl') }">
          <label class="item-label">时间线控制</label>
          <n-radio-group
            v-model:value="store.controlItems.timelineControl"
            class="radio-vertical"
          >
            <n-radio value="自动">自动</n-radio>
            <n-radio value="立即接续">立即接续</n-radio>
            <n-radio value="短暂跳跃">短暂跳跃</n-radio>
            <n-radio value="长时间跳跃">长时间跳跃</n-radio>
            <n-radio value="倒叙">倒叙</n-radio>
          </n-radio-group>
        </div>

        <!-- 场景切换 -->
        <div class="control-item" :class="{ modified: store.isControlModified('sceneSwitch') }">
          <label class="item-label">场景切换</label>
          <n-select
            v-model:value="store.controlItems.sceneSwitch"
            :options="sceneSwitchOptions"
            size="small"
          />
        </div>
      </div>

      <!-- ===== 高级配置折叠面板 ===== -->
      <n-collapse :default-expanded-names="[]" class="advanced-collapse">
        <n-collapse-item title="更多创作选项" name="advanced">
          <!-- 剧情走向选择 -->
          <div class="control-item" :class="{ modified: store.isControlModified('plotDirection'), 'conflict-warning': isItemInConflict('plotDirection') }">
            <label class="item-label">剧情走向选择</label>
            <n-radio-group
              v-model:value="store.controlItems.plotDirection"
              class="radio-vertical"
            >
              <n-radio value="自动">自动</n-radio>
              <n-radio value="情节推进">情节推进</n-radio>
              <n-radio value="场景描写">场景描写</n-radio>
              <n-radio value="对话展开">对话展开</n-radio>
              <n-radio value="内心独白">内心独白</n-radio>
              <n-radio value="环境渲染">环境渲染</n-radio>
              <n-radio value="悬念铺垫">悬念铺垫</n-radio>
            </n-radio-group>
          </div>

          <!-- 情节转折强度 -->
          <div class="control-item" :class="{ modified: store.isControlModified('plotTwistIntensity'), 'conflict-warning': isItemInConflict('plotTwistIntensity') }">
            <label class="item-label">
              情节转折强度
              <span class="item-value" aria-live="polite">{{ store.controlItems.plotTwistIntensity }}</span>
            </label>
            <n-slider
              v-model:value="store.controlItems.plotTwistIntensity"
              :min="0"
              :max="10"
              :step="2.5"
              :tooltip="false"
              :aria-valuetext="getTierData('plotTwistIntensity', store.controlItems.plotTwistIntensity).userDescription"
              @update:value="(v: number) => store.controlItems.plotTwistIntensity = snapToTier(v)"
            />
            <div class="tier-labels">
              <span
              v-for="(tier, idx) in SLIDER_TIERS.plotTwistIntensity"
              :key="idx"
              class="tier-label"
              :class="{ active: getTierIndex(store.controlItems.plotTwistIntensity) === idx + 1 }"
              tabindex="0"
              role="button"
              @click="store.controlItems.plotTwistIntensity = TIER_VALUES[idx]"
              @keydown.enter="store.controlItems.plotTwistIntensity = TIER_VALUES[idx]"
            >
                {{ tier.label }}
              </span>
            </div>
            <p class="tier-description">{{ getTierData('plotTwistIntensity', store.controlItems.plotTwistIntensity).userDescription }}</p>
          </div>

          <!-- 角色行为意图（卡片化） -->
          <div class="control-item" :class="{ modified: store.isControlModified('characterIntentions') }">
            <label class="item-label">角色行为意图</label>
            <div class="character-intentions">
              <div
                v-for="char in characterStore.characters"
                :key="char.id"
                class="intention-card"
              >
                <div class="intention-card-header">
                  <n-switch
                    :value="getCharEnabled(char.id)"
                    size="small"
                    @update:value="(v: boolean) => setCharEnabled(char.id, v)"
                  />
                  <span class="intention-char-name">{{ char.name }}</span>
                </div>
                <n-input
                  :value="getCharIntention(char.id)"
                  size="small"
                  placeholder="如：试图隐藏真相"
                  :disabled="!getCharEnabled(char.id)"
                  @update:value="(v: string) => setCharIntention(char.id, v)"
                />
              </div>
              <div v-if="characterStore.characters.length === 0" class="empty-hint">
                暂无角色，请先在角色工坊创建
              </div>
            </div>
          </div>

          <!-- 角色关系动态 -->
          <div class="control-item" :class="{ modified: store.isControlModified('characterRelationPairs') }">
            <label class="item-label">角色关系动态</label>
            <div class="relation-pairs">
              <div
                v-for="(pair, idx) in store.controlItems.characterRelationPairs"
                :key="idx"
                class="relation-pair-row"
              >
                <n-select
                  :value="pair.charA"
                  :options="characterNameOptions"
                  size="small"
                  placeholder="角色A"
                  @update:value="(v: string) => updateRelationPair(idx, 'charA', v)"
                />
                <span class="relation-arrow">↔</span>
                <n-select
                  :value="pair.charB"
                  :options="characterNameOptions"
                  size="small"
                  placeholder="角色B"
                  @update:value="(v: string) => updateRelationPair(idx, 'charB', v)"
                />
                <n-select
                  :value="pair.dynamic"
                  :options="relationDynamicOptions"
                  size="small"
                  placeholder="关系方向"
                  @update:value="(v: string) => updateRelationPair(idx, 'dynamic', v)"
                />
                <n-button size="tiny" quaternary @click="removeRelationPair(idx)">
                  删除
                </n-button>
              </div>
              <n-button size="small" dashed @click="addRelationPair">
                + 添加关系
              </n-button>
            </div>
          </div>

          <!-- 悬念设置位置 -->
          <div class="control-item" :class="{ modified: store.isControlModified('suspensePosition') }">
            <label class="item-label">悬念设置位置</label>
            <n-radio-group
              v-model:value="store.controlItems.suspensePosition"
              class="radio-vertical"
            >
              <n-radio value="自动">自动</n-radio>
              <n-radio value="开头设悬念">开头设悬念</n-radio>
              <n-radio value="中间设悬念">中间设悬念</n-radio>
              <n-radio value="结尾设悬念">结尾设悬念</n-radio>
              <n-radio value="不设悬念">不设悬念</n-radio>
            </n-radio-group>
          </div>

          <!-- 伏笔埋设 -->
          <div class="control-item" :class="{ modified: store.isControlModified('foreshadowing') }">
            <label class="item-label">伏笔埋设</label>
            <n-input
              v-model:value="store.controlItems.foreshadowing"
              placeholder="如：主角口袋里的旧钥匙"
              size="small"
            />
          </div>

          <!-- 段落长度偏好 -->
          <div class="control-item" :class="{ modified: store.isControlModified('paragraphLengthPreference') }">
            <label class="item-label">段落长度偏好</label>
            <n-radio-group
              v-model:value="store.controlItems.paragraphLengthPreference"
              class="radio-vertical"
            >
              <n-radio value="自动">自动</n-radio>
              <n-radio value="短段落为主">短段落为主</n-radio>
              <n-radio value="长段落为主">长段落为主</n-radio>
              <n-radio value="自然交替">自然交替</n-radio>
            </n-radio-group>
          </div>

          <!-- 自由创作指令 -->
          <div class="control-item" :class="{ modified: store.isControlModified('freeCreationInstruction') }">
            <label class="item-label">自由创作指令</label>
            <n-input
              v-model:value="store.controlItems.freeCreationInstruction"
              type="textarea"
              :rows="3"
              placeholder="输入额外的创作指令，AI 将作为补充约束参考"
              size="small"
            />
          </div>

          <!-- 禁止元素列表 -->
          <div class="control-item" :class="{ modified: store.isControlModified('forbiddenElements') }">
            <label class="item-label">禁止元素列表</label>
            <n-dynamic-tags
              v-model:value="store.controlItems.forbiddenElements"
              :max="20"
              size="small"
            />
          </div>

          <!-- 引用指定设定 -->
          <div class="control-item" :class="{ modified: store.isControlModified('forcedWorldbookEntryIds') }">
            <label class="item-label">引用指定设定</label>
            <n-checkbox-group v-model:value="store.controlItems.forcedWorldbookEntryIds">
              <div class="checkbox-list">
                <n-checkbox
                  v-for="entry in worldbookStore.entries"
                  :key="entry.id"
                  :value="entry.id"
                  class="wb-checkbox"
                >
                  {{ entry.title }}
                </n-checkbox>
              </div>
            </n-checkbox-group>
            <div v-if="worldbookStore.entries.length === 0" class="empty-hint">
              暂无世界书条目，请先在世界书房创建
            </div>
          </div>
        </n-collapse-item>
      </n-collapse>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import {
  NInput,
  NButton,
  NSlider,
  NSelect,
  NSwitch,
  NRadioGroup,
  NRadio,
  NCollapse,
  NCollapseItem,
  NCheckboxGroup,
  NCheckbox,
  NDynamicTags,
} from 'naive-ui'
import { useCreationStore } from '@/stores/creation'
import { useCharacterStore } from '@/stores/character'
import { useWorldbookStore } from '@/stores/worldbook'
import { useWritingStore } from '@/stores/writing'
import { TIER_VALUES, snapToTier, getTierIndex, getTierData } from '@/utils/sliderTiers'
import { SLIDER_TIERS } from '@/data/sliderTiers'

const store = useCreationStore()
const characterStore = useCharacterStore()
const worldbookStore = useWorldbookStore()
const writingStore = useWritingStore()

// ===== 冲突提示条 =====
const showConflictDetails = ref(false)
const conflictBannerRef = ref<HTMLElement | null>(null)

function checkConflicts() {
  showConflictDetails.value = true
  void nextTick(() => {
    conflictBannerRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

// ===== 预设方案 =====
const selectedPreset = ref<string | null>(null)
// 内置预设选项
const builtinPresetOptions = [
  { label: '快节奏情节推进', value: '快节奏情节推进' },
  { label: '细腻心理描写', value: '细腻心理描写' },
  { label: '悬疑氛围渲染', value: '悬疑氛围渲染' },
  { label: '对话密集场景', value: '对话密集场景' },
  { label: '环境氛围渲染', value: '环境氛围渲染' },
]
// 合并内置预设 + 深度分析提取的预设（标注"深度分析"后缀）
const presetOptions = computed(() => [
  ...builtinPresetOptions,
  ...store.extractedPresets.map(p => ({
    label: `${p.name}（深度分析）`,
    value: p.name,
  })),
])

function onPresetChange(name: string | null) {
  if (name) {
    store.applyPreset(name)
  }
}

// ===== 冲突项判断 =====
function isItemInConflict(itemKey: string): boolean {
  return store.conflicts.some(c => c.items.includes(itemKey))
}

// ===== 下拉选项计算属性 =====

// 视角类型选项
const perspectiveTypeOptions = [
  { label: '自动', value: '自动' },
  { label: '第一人称', value: '第一人称' },
  { label: '第三人称有限', value: '第三人称有限' },
  { label: '第三人称全知', value: '第三人称全知' },
  { label: '第二人称', value: '第二人称' },
  { label: '多视角切换', value: '多视角切换' },
]

// 视角角色选项：自动 + 当前项目角色列表（仅在第一人称/第三人称有限时启用）
const characterPerspectiveOptions = computed(() => [
  { label: '自动', value: '自动' },
  ...characterStore.characters.map(c => ({ label: c.name, value: c.name })),
])

// 视角角色选择器是否可用（仅第一人称/第三人称有限时需要选择具体角色）
const perspectiveCharacterEnabled = computed(() => {
  const t = store.controlItems.perspectiveType
  return t === '第一人称' || t === '第三人称有限'
})

// 情绪基调选项
const emotionalToneOptions = [
  { label: '自动', value: '自动' },
  { label: '紧张', value: '紧张' },
  { label: '舒缓', value: '舒缓' },
  { label: '悲伤', value: '悲伤' },
  { label: '激昂', value: '激昂' },
  { label: '悬疑', value: '悬疑' },
  { label: '温情', value: '温情' },
]

// 情绪强度滑块是否可用（情绪基调为自动时无需设置强度）
const emotionalIntensityEnabled = computed(() => {
  return store.controlItems.emotionalTone !== '自动'
})

// 场景切换选项：不切换 + 自动 + 世界书 P1 场景条目
const sceneSwitchOptions = computed(() => [
  { label: '不切换', value: '不切换' },
  { label: '自动', value: '自动' },
  ...worldbookStore.entries
    .filter(e => e.priority === 'p1')
    .map(e => ({ label: e.title, value: e.title })),
])

// ===== 角色行为意图卡片化辅助函数 =====

function getCharEnabled(charId: string): boolean {
  return store.controlItems.characterIntentions[charId]?.enabled ?? false
}

function setCharEnabled(charId: string, enabled: boolean): void {
  const existing = store.controlItems.characterIntentions[charId]
  store.controlItems.characterIntentions[charId] = {
    enabled,
    intention: existing?.intention || '',
  }
}

function getCharIntention(charId: string): string {
  return store.controlItems.characterIntentions[charId]?.intention || ''
}

function setCharIntention(charId: string, value: string): void {
  store.controlItems.characterIntentions[charId] = { enabled: true, intention: value }
}

// ===== 角色关系动态列表 =====

const characterNameOptions = computed(() =>
  characterStore.characters.map(c => ({ label: c.name, value: c.name })),
)

const relationDynamicOptions = [
  { label: '走向亲近', value: '走向亲近' },
  { label: '走向对立', value: '走向对立' },
  { label: '保持现状', value: '保持现状' },
]

function addRelationPair() {
  store.controlItems.characterRelationPairs.push({ charA: '', charB: '', dynamic: '' })
}

function updateRelationPair(
  idx: number,
  field: 'charA' | 'charB' | 'dynamic',
  value: string,
) {
  store.controlItems.characterRelationPairs[idx][field] = value
}

function removeRelationPair(idx: number) {
  store.controlItems.characterRelationPairs.splice(idx, 1)
}

// ===== 生命周期：加载角色和世界书数据 =====

async function loadProjectData(projectId: string) {
  if (!projectId) return
  try {
    await characterStore.loadCharacters(projectId)
  } catch (e) {
    console.error('[ControlPanel] 加载角色失败:', e)
  }
  try {
    await worldbookStore.loadEntries(projectId)
  } catch (e) {
    console.error('[ControlPanel] 加载世界书失败:', e)
  }
}

onMounted(() => {
  const pid = writingStore.currentProjectId || ''
  void loadProjectData(pid)
  void store.loadDraft(pid)
  void store.loadExtractedPresets(pid)
})

watch(() => writingStore.currentProjectId, (newId) => {
  if (newId) {
    void loadProjectData(newId)
    void store.loadExtractedPresets(newId)
  }
})
</script>

<style scoped>
.control-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: var(--bg-base-secondary);
  border-right: 1px solid var(--border-neutral-l1);
  overflow: hidden;
}

/* ===== 面板顶部 ===== */
.control-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-12) var(--spacer-16);
  border-bottom: 1px solid var(--border-neutral-l1);
  flex-shrink: 0;
}

.control-title {
  font-family: var(--font-family-default);
  font-size: var(--heading-2xs-font-size);
  font-weight: 600;
  color: var(--text-default);
  letter-spacing: 0.02em;
}

/* ===== 可滚动内容区 ===== */
.control-content {
  flex: 1;
  overflow-x: hidden;
  overflow-y: auto;
  padding: var(--spacer-12) var(--spacer-16);
}

/* ===== 配置分区 ===== */
.control-section {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-12);
  padding-bottom: var(--spacer-16);
  border-bottom: 1px solid var(--border-neutral-l1);
  margin-bottom: var(--spacer-16);
}

.control-section:last-of-type {
  border-bottom: none;
  margin-bottom: 0;
}

.section-title {
  font-family: var(--font-family-default);
  font-size: var(--body-sm-strong-font-size);
  font-weight: 600;
  color: var(--text-secondary);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

/* ===== 单个控制项 ===== */
.control-item {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
  padding: var(--spacer-8) var(--spacer-10);
  background: var(--bg-overlay-l1);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-6);
  transition: border-color var(--duration-fast) var(--ease-out),
              background var(--duration-fast) var(--ease-out);
}

/* 修改后的控制项高亮边框 */
.control-item.modified {
  border-color: var(--border-brand);
  background: var(--bg-brand-popup);
}

.item-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--font-family-default);
  font-size: var(--body-md-font-size);
  font-weight: 500;
  color: var(--text-default);
}

.item-value {
  font-size: var(--body-sm-font-size);
  font-weight: 400;
  color: var(--text-brand);
  font-variant-numeric: tabular-nums;
}

/* ===== 档位标签栏 ===== */
.tier-labels {
  display: flex;
  justify-content: space-between;
  margin-top: var(--spacer-4);
}

.tier-label {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  cursor: pointer;
  user-select: none;
  transition: color var(--duration-fast) var(--ease-out);
  text-align: center;
  flex: 1;
}

.tier-label:hover {
  color: var(--text-secondary);
}

.tier-label.active {
  color: var(--text-brand);
  font-weight: 500;
}

/* ===== 用户说明词 ===== */
.tier-description {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  line-height: 1.5;
  margin-top: var(--spacer-4);
  margin-bottom: 0;
}

/* ===== 角色主视角复合控件 ===== */
.perspective-group {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
}

/* ===== 情绪强度子控件 ===== */
.emotional-intensity-group {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
  margin-top: var(--spacer-4);
  padding-top: var(--spacer-6);
  border-top: 1px dashed var(--border-neutral-l1);
}

.sub-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-family: var(--font-family-default);
  font-size: var(--body-sm-font-size);
  font-weight: 500;
  color: var(--text-secondary);
}

/* ===== 单选组垂直排列 ===== */
.radio-vertical {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
}

/* ===== 角色行为意图动态输入 ===== */
.character-intentions {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-8);
}

.intention-card {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
  padding: var(--spacer-8);
  background: var(--bg-overlay-l1);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-6);
}

.intention-card-header {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
}

.intention-char-name {
  font-size: var(--body-sm-font-size);
  font-weight: 500;
  color: var(--text-secondary);
}

/* ===== 世界书复选框列表 ===== */
.checkbox-list {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-6);
}

/* ===== 空状态提示 ===== */
.empty-hint {
  font-size: var(--body-sm-font-size);
  color: var(--text-tertiary);
  padding: var(--spacer-4) 0;
}

/* ===== 高级折叠面板 ===== */
.advanced-collapse {
  margin-top: var(--spacer-4);
}

/* ===== 头部操作按钮组 ===== */
.header-actions {
  display: flex;
  align-items: center;
  gap: var(--spacer-4);
}

/* ===== 冲突提示条 ===== */
.conflict-banner {
  display: flex;
  align-items: center;
  gap: var(--spacer-6);
  padding: var(--spacer-6) var(--spacer-12);
  background: var(--status-warning-surface-l1);
  border-bottom: 1px solid var(--status-warning-default);
  flex-shrink: 0;
}

.conflict-icon {
  color: var(--status-warning-default);
  flex-shrink: 0;
}

.conflict-text {
  flex: 1;
  font-size: var(--body-sm-font-size);
  font-weight: 500;
  color: var(--status-warning-default);
}

.conflict-details {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-4);
  padding: var(--spacer-6) var(--spacer-12);
  background: var(--status-warning-surface-l1);
  border-bottom: 1px solid var(--border-neutral-l1);
  flex-shrink: 0;
}

.conflict-item {
  font-size: var(--body-sm-font-size);
  color: var(--text-default);
  line-height: 1.5;
}

/* ===== 预设选择器 ===== */
.preset-selector {
  margin-bottom: var(--spacer-12);
}

/* ===== 冲突警告样式 ===== */
.control-item.conflict-warning {
  border-color: var(--status-warning-default);
  background: var(--status-warning-surface-l1);
}

/* ===== 角色关系动态列表 ===== */
.relation-pairs {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-8);
}

.relation-pair-row {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
}

.relation-arrow {
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--body-md-font-size);
  color: var(--text-secondary);
  flex-shrink: 0;
}

/* ===== 2K 分辨率字号适配 ===== */
@media (min-width: 1920px) and (min-resolution: 1.5dppx) {
  .control-title {
    font-size: var(--heading-xs-font-size);
  }

  .section-title {
    font-size: var(--body-md-font-size);
  }

  .item-label {
    font-size: var(--body-base-font-size);
  }

  .item-value,
  .intention-char-name,
  .empty-hint,
  .conflict-text,
  .conflict-item,
  .sub-label {
    font-size: var(--body-md-font-size);
  }

  .tier-label,
  .tier-description {
    font-size: var(--body-sm-font-size);
  }

  .relation-arrow {
    font-size: var(--body-base-font-size);
  }
}
</style>
