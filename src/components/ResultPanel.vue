<template>
  <div class="result-panel">
    <div class="result-header">
      <label class="column-label">目标文本</label>
      <button v-if="modelValue" class="btn btn-sm" @click="copy">
        {{ copied ? '已复制！' : '复制' }}
      </button>
    </div>
    <div v-if="error" class="result-error">{{ error }}</div>
    <textarea
      :value="modelValue"
      @input="$emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
      placeholder="格式化结果将显示在此处，或粘贴文本进行反格式化..."
      spellcheck="false"
    />
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'



const props = defineProps<{
  modelValue: string
  error?: string
}>()

defineEmits<{
  'update:modelValue': [value: string]
}>()

const copied = ref(false)

async function copy() {
  try {
    await navigator.clipboard.writeText(props.modelValue)
    copied.value = true
    setTimeout(() => {
      copied.value = false
    }, 2000)
  } catch {
    // Clipboard API failed
  }
}
</script>

<style scoped>
.result-panel {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 200px;
}
.result-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-shrink: 0;
}
.column-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.5px;
}
.result-error {
  color: var(--color-danger);
  background: #fff0f0;
  border: 1px solid var(--color-danger);
  border-radius: var(--radius);
  padding: 8px 12px;
  font-size: 13px;
  flex-shrink: 0;
}
textarea {
  flex: 1;
  width: 100%;
  resize: none;
  min-height: 0;
}
</style>
