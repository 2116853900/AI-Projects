<template>
  <div class="character-grid">
    <div v-if="loading" class="character-loading">
      <n-spin size="medium" />
    </div>
    <div v-else-if="error" class="character-error">
      <span class="error-text">{{ error }}</span>
      <n-button size="small" @click="$emit('retry')">重试</n-button>
    </div>
    <div v-else-if="characters.length === 0" class="ui-empty-state character-empty">
      暂无角色，点击工具栏创建新角色
    </div>
    <CharacterCard
      v-for="character in characters"
      :key="character.id"
      :id="character.id"
      :name="character.name"
      :avatar-text="character.avatarText"
      :role="character.role"
      :keywords="character.keywords"
      :tags="character.tags"
      :selected="character.id === selectedId"
      @edit="$emit('edit', character.id)"
      @duplicate="$emit('duplicate', character.id)"
      @delete="$emit('delete', character.id)"
    />
  </div>
</template>

<script setup lang="ts">
import CharacterCard from './CharacterCard.vue'
import { NSpin, NButton } from 'naive-ui'

type Role = 'protagonist' | 'supporting' | 'antagonist' | 'group'
type TagKind = 'distilled' | 'worldbook'

interface Character {
  id: string
  name: string
  avatarText: string
  role: Role
  keywords: string[]
  tags: TagKind[]
}

interface Props {
  characters: Character[]
  selectedId?: string
  loading?: boolean
  error?: string
}

withDefaults(defineProps<Props>(), {
  selectedId: '',
  loading: false,
  error: '',
})

defineEmits<{
  edit: [id: string]
  duplicate: [id: string]
  delete: [id: string]
  retry: []
}>()
</script>

<style scoped>
.character-grid {
  display: grid;
  grid-template-columns: 1fr;
  gap: var(--spacer-8);
  /* 左右留白略大于上下，让卡片在面板内有呼吸感 */
  padding: var(--spacer-12) var(--spacer-16);
  flex: 1;
  align-content: start;
}

.character-empty {
  grid-column: 1 / -1;
}

.character-loading {
  grid-column: 1 / -1;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--spacer-24);
}

.character-error {
  grid-column: 1 / -1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--spacer-8);
  padding: var(--spacer-24);
  color: var(--text-danger, #d03050);
}

.character-error .error-text {
  font-size: var(--body-sm-font-size);
}
</style>
