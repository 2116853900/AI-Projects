<template>
  <select
    class="ui-select"
    :value="modelValue"
    @change="$emit('update:modelValue', ($event.target as HTMLSelectElement).value)"
  >
    <slot />
  </select>
</template>

<script setup lang="ts">
interface Props {
  modelValue?: string
}

withDefaults(defineProps<Props>(), {
  modelValue: '',
})

// v-model 绑定选中值
defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>
