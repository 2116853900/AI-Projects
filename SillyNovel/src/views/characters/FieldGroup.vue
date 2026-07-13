<template>
  <div class="field-group" :class="{ expanded: expanded }">
    <div class="field-header" @click="toggle">
      <span class="field-label">{{ label }}</span>
      <div class="field-header-right">
        <span class="field-preview">{{ preview }}</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          class="field-chevron"
          aria-hidden="true"
        >
          <path
            d="M3 4.5l3 3 3-3"
            stroke="currentColor"
            stroke-width="1.2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </div>
    </div>
    <div class="field-content-collapsed">
      <!-- 编辑模式：文本字段 -->
      <template v-if="isEditing && type === 'text'">
        <textarea
          class="field-edit-textarea"
          :value="content"
          rows="5"
          @input="onTextInput"
        />
      </template>
      <!-- 编辑模式：对话字段 -->
      <template v-else-if="isEditing && type === 'dialogue'">
        <div
          v-for="(d, i) in dialogues"
          :key="'dialogue-' + i"
          class="dialogue-edit-row"
        >
          <input
            class="dialogue-edit-speaker"
            :value="d.speaker"
            placeholder="说话人"
            @input="onDialogueSpeakerInput(i, $event)"
          />
          <textarea
            class="dialogue-edit-text"
            :value="d.text"
            placeholder="对白内容"
            rows="2"
            @input="onDialogueTextInput(i, $event)"
          />
          <button
            class="dialogue-remove-btn"
            type="button"
            title="删除此对话"
            @click="removeDialogue(i)"
          >
            ×
          </button>
        </div>
        <button
          class="dialogue-add-btn"
          type="button"
          @click="addDialogue"
        >
          + 添加对话
        </button>
      </template>
      <!-- 只读模式 -->
      <template v-else>
        <template v-if="type === 'dialogue' && dialogues.length">
          <div
            v-for="(d, i) in dialogues"
            :key="'dialogue-' + i"
            class="dialogue-item"
          >
            <span class="dialogue-speaker">{{ d.speaker }}：</span>{{ d.text }}
          </div>
        </template>
        <template v-else>
          <div class="field-full-content">{{ content }}</div>
        </template>
      </template>
      <button
        v-if="!isEditing"
        class="field-edit-btn"
        type="button"
        title="编辑"
        @click.stop="enterEdit"
      >
        <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden="true">
          <path
            d="M11.5 1.5l3 3-11 11H.5v-3l11-11z"
            stroke="currentColor"
            stroke-width="1.2"
          />
        </svg>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'

interface Dialogue {
  speaker: string
  text: string
}

interface Props {
  label: string
  preview: string
  content?: string
  type?: 'text' | 'dialogue'
  dialogues?: Dialogue[]
  defaultExpanded?: boolean
  isEditing?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  content: '',
  type: 'text',
  dialogues: () => [],
  defaultExpanded: false,
  isEditing: false,
})

const emit = defineEmits<{
  'update:content': [content: string]
  'update:dialogues': [dialogues: Dialogue[]]
  edit: []
}>()

const expanded = ref(props.defaultExpanded)

function toggle() {
  expanded.value = !expanded.value
}

function enterEdit() {
  expanded.value = true
  emit('edit')
}

function onTextInput(e: Event) {
  const target = e.target as HTMLTextAreaElement
  emit('update:content', target.value)
}

function onDialogueSpeakerInput(index: number, e: Event) {
  const target = e.target as HTMLInputElement
  const next = props.dialogues.map((d, i) =>
    i === index ? { ...d, speaker: target.value } : d,
  )
  emit('update:dialogues', next)
}

function onDialogueTextInput(index: number, e: Event) {
  const target = e.target as HTMLTextAreaElement
  const next = props.dialogues.map((d, i) =>
    i === index ? { ...d, text: target.value } : d,
  )
  emit('update:dialogues', next)
}

function addDialogue() {
  emit('update:dialogues', [...props.dialogues, { speaker: '', text: '' }])
}

function removeDialogue(index: number) {
  emit(
    'update:dialogues',
    props.dialogues.filter((_, i) => i !== index),
  )
}
</script>

<style scoped>
.field-group {
  margin-bottom: var(--spacer-4);
  border-radius: var(--radius-6);
  border: 1px solid transparent;
  transition: border-color 0.15s, background 0.15s;
}

.field-group:hover {
  border-color: var(--border-neutral-l1);
  background: var(--bg-overlay-l1);
}

.field-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--spacer-6) var(--spacer-8);
  cursor: pointer;
  user-select: none;
  gap: var(--spacer-8);
}

.field-label {
  font-size: var(--body-sm-strong-font-size);
  font-weight: 500;
  color: var(--text-default);
  white-space: nowrap;
  flex-shrink: 0;
}

.field-header-right {
  display: flex;
  align-items: center;
  gap: var(--spacer-8);
  min-width: 0;
  flex: 1;
  justify-content: flex-end;
}

.field-preview {
  font-size: var(--body-xs-font-size);
  color: var(--text-tertiary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
  text-align: right;
}

.field-chevron {
  color: var(--icon-tertiary);
  flex-shrink: 0;
  transition: transform 0.2s;
}

.field-group.expanded .field-chevron {
  transform: rotate(180deg);
}

.field-content-collapsed {
  max-height: 0;
  overflow: hidden;
  transition: max-height 0.25s ease, padding 0.25s ease;
  padding: 0 var(--spacer-8);
}

.field-group.expanded .field-content-collapsed {
  max-height: 400px;
  padding: 0 var(--spacer-8) var(--spacer-8);
}

.field-group.expanded {
  border-color: var(--border-neutral-l2);
  background: var(--bg-overlay-l2);
}

.field-full-content {
  font-size: var(--body-sm-font-size);
  color: var(--text-secondary);
  line-height: var(--body-sm-line-height);
  white-space: pre-wrap;
  margin-bottom: var(--spacer-8);
}

.field-edit-btn {
  background: none;
  border: 1px solid var(--border-neutral-l1);
  color: var(--icon-tertiary);
  cursor: pointer;
  padding: calc(var(--spacer-4) / 2) var(--spacer-4);
  border-radius: var(--radius-4);
  display: inline-flex;
  align-items: center;
  transition: color 0.15s, background 0.15s;
}

.field-edit-btn:hover {
  background: var(--bg-overlay-l3);
  color: var(--text-default);
}

.field-edit-textarea,
.dialogue-edit-speaker,
.dialogue-edit-text {
  width: 100%;
  background: var(--bg-base-tertiary);
  border: 1px solid var(--border-neutral-l2);
  border-radius: var(--radius-4);
  padding: var(--spacer-6) var(--spacer-8);
  color: var(--text-default);
  font-size: var(--body-sm-font-size);
  line-height: var(--body-sm-line-height);
  resize: vertical;
  outline: none;
}

.field-edit-textarea:focus,
.dialogue-edit-speaker:focus,
.dialogue-edit-text:focus {
  border-color: var(--border-brand);
}

.field-edit-textarea {
  min-height: 80px;
  margin-bottom: var(--spacer-8);
}

.dialogue-edit-row {
  display: flex;
  align-items: flex-start;
  gap: var(--spacer-6);
  margin-bottom: var(--spacer-4);
}

.dialogue-edit-speaker {
  width: 90px;
  flex-shrink: 0;
  margin-bottom: 0;
}

.dialogue-edit-text {
  flex: 1;
  min-width: 0;
  margin-bottom: 0;
}

.dialogue-remove-btn {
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

.dialogue-remove-btn:hover {
  color: var(--status-error-default);
}

.dialogue-add-btn {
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
  transition: color 0.15s, border-color 0.15s;
}

.dialogue-add-btn:hover {
  color: var(--text-default);
  border-color: var(--border-neutral-l2);
}

.dialogue-item {
  background: var(--bg-base-tertiary);
  border: 1px solid var(--border-neutral-l1);
  border-radius: var(--radius-4);
  padding: var(--spacer-6) var(--spacer-8);
  margin-bottom: var(--spacer-4);
  font-size: var(--body-sm-font-size);
  color: var(--text-secondary);
}

.dialogue-speaker {
  color: var(--accent-coral);
  font-weight: 500;
  margin-right: var(--spacer-4);
}
</style>
