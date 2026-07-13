<template>
  <input
    class="ui-input"
    type="text"
    :value="modelValue"
    :placeholder="placeholder"
    @input="$emit('update:modelValue', ($event.target as HTMLInputElement).value)"
  />
</template>

<script setup lang="ts">
interface Props {
  modelValue?: string
  placeholder?: string
}

withDefaults(defineProps<Props>(), {
  modelValue: '',
  placeholder: '',
})

// v-model 绑定输入值
defineEmits<{
  'update:modelValue': [value: string]
}>()
</script>
