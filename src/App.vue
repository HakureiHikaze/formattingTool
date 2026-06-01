<template>
  <div class="app-layout">
    <!-- Header bar: title + presets -->
    <header class="app-header">
      <h1 class="app-title">文本模板格式化工具</h1>
      <div class="header-presets">
        <select :value="currentPresetId ?? ''" @change="onPresetSelect" class="preset-select">
          <option value="" disabled>选择预设...</option>
          <option v-for="p in presets" :key="p.id" :value="p.id">
            {{ p.name }}{{ p.id === currentPresetId && isModified ? '（已修改）' : '' }}
          </option>
        </select>
        <button class="btn btn-sm" :disabled="!currentPresetId" @click="loadPreset(currentPresetId!)">
          加载
        </button>
        <button class="btn btn-sm" @click="savePreset">保存</button>
        <button class="btn btn-sm" @click="newPreset">新建</button>
        <button class="btn btn-sm btn-danger" :disabled="!currentPresetId" @click="deletePreset">
          删除
        </button>
      </div>
    </header>

    <!-- Two-column editor area — CSS自然等高 -->
    <div class="editor-area">
      <div class="column">
        <TemplateEditor v-model="template" />
      </div>
      <div class="column-arrows">
        <button class="btn-arrow" :disabled="!hasTemplateOrVars" @click="doFormat" title="格式化（变量 → 文本）">→</button>
        <button class="btn-arrow" :disabled="!hasTemplateAndResult" @click="doUnformat" title="反格式化（文本 → 变量）">←</button>
      </div>
      <div class="column">
        <ResultPanel v-model="result" :error="error" />
      </div>
    </div>

    <!-- Variable table -->
    <VariablePanel :variables="variables" @add-variable="addVariable" @update-variable="updateVariable"
      @delete-variable="deleteVariable" @generate-variables="generateVariables" @reorder="reorderVariables" />

    <footer class="app-footer">
      预设数据存储在服务器 data/presets.json 文件中。
    </footer>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, nextTick } from 'vue'
import type { Variable, Preset } from './types'
import { createEmptyVariable, generateId } from './types'
import { extractVariableNames } from './utils/parseTemplate'
import { format } from './composables/useFormatter'
import { unformat } from './composables/useUnformatter'
import { loadAll, save, remove } from './composables/usePresets'
import TemplateEditor from './components/TemplateEditor.vue'
import VariablePanel from './components/VariablePanel.vue'
import ResultPanel from './components/ResultPanel.vue'

// --- State ---

const template = ref('')
const variables = ref<Variable[]>([])
const result = ref('')
const error = ref('')
const currentPresetId = ref<string | null>(null)
const presets = ref<Preset[]>([])
let lastSavedSnapshot = ''

onMounted(async () => {
  presets.value = await loadAll()
})

// --- Computed ---

const hasTemplateOrVars = computed(() => template.value.length > 0 || variables.value.length > 0)
const hasTemplateAndResult = computed(() => template.value.length > 0 && result.value.length > 0)

const isModified = computed(() => {
  if (!currentPresetId.value) return false
  const snap = snapshot()
  return snap !== lastSavedSnapshot
})

// --- Helpers ---

function snapshot(): string {
  return JSON.stringify({ template: template.value, variables: variables.value })
}

function updateLastSaved() {
  lastSavedSnapshot = snapshot()
}

// --- Variable CRUD ---

async function addVariable() {
  variables.value = [...variables.value, createEmptyVariable()]
  await nextTick()
  const list = document.querySelector('.variable-list')
  if (list) list.scrollTop = list.scrollHeight
}

function updateVariable(index: number, variable: Variable) {
  if (!variable.name.startsWith('_')) {
    const dupIdx = variables.value.findIndex(
      (v, i) => v.name === variable.name && i !== index
    )
    if (dupIdx >= 0) {
      error.value = `变量名 "${variable.name}" 已存在，不能重复。`
      return
    }
  }
  const updated = [...variables.value]
  updated[index] = variable
  variables.value = updated
}

function deleteVariable(index: number) {
  variables.value = variables.value.filter((_, i) => i !== index)
}

function reorderVariables(fromIndex: number, toIndex: number) {
  const arr = [...variables.value]
  const [item] = arr.splice(fromIndex, 1)
  if (toIndex < 0) {
    // Dropped on footer → move to end
    arr.push(item)
  } else {
    arr.splice(toIndex, 0, item)
  }
  variables.value = arr
}

function generateVariables() {
  const names = extractVariableNames(template.value)
  variables.value = names.map((name) => ({
    ...createEmptyVariable(),
    name,
  }))
}

// --- Format / Unformat ---

function doFormat() {
  error.value = ''
  const r = format(template.value, variables.value)
  result.value = r.result
  if (r.error) error.value = r.error
  if (r.warnings && r.warnings.length > 0) {
    error.value = (error.value ? error.value + '\n' : '') + r.warnings.join('\n')
  }
}

function doUnformat() {
  error.value = ''
  const r = unformat(template.value, result.value, variables.value)
  if (!r.matched) {
    error.value = r.error || '无法将目标文本与模板模式匹配。'
    return
  }
  if (r.error) {
    error.value = r.error
  }
  if (r.warnings && r.warnings.length > 0) {
    error.value = (error.value ? error.value + '\n' : '') + r.warnings.join('\n')
  }
  variables.value = r.variables
}

// --- Presets ---

function onPresetSelect(e: Event) {
  const id = (e.target as HTMLSelectElement).value
  if (id) loadPreset(id)
}

function loadPreset(id: string) {
  const preset = presets.value.find((p) => p.id === id)
  if (!preset) return
  template.value = preset.template
  variables.value = preset.variables.map((v) => ({ ...v, id: v.id || generateId() }))
  result.value = ''
  error.value = ''
  currentPresetId.value = preset.id
  updateLastSaved()
}

async function savePreset() {
  const presetId = currentPresetId.value || generateId()
  const name = currentPresetId.value
    ? (presets.value.find((p) => p.id === currentPresetId.value)?.name || '未命名')
    : window.prompt('预设名称：', '未命名')
  if (!name) return

  const now = Date.now()
  const existing = currentPresetId.value ? presets.value.find((p) => p.id === currentPresetId.value) : null
  const preset: Preset = {
    id: presetId,
    name,
    template: template.value,
    variables: variables.value,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  }
  presets.value = await save(preset)
  currentPresetId.value = presetId
  updateLastSaved()
}

function newPreset() {
  template.value = ''
  variables.value = []
  result.value = ''
  error.value = ''
  currentPresetId.value = null
  lastSavedSnapshot = ''
}

async function deletePreset() {
  if (!currentPresetId.value) return
  if (!window.confirm('确定删除此预设？')) return
  presets.value = await remove(currentPresetId.value)
  currentPresetId.value = null
  template.value = ''
  variables.value = []
  result.value = ''
  error.value = ''
  lastSavedSnapshot = ''
}
</script>

<style scoped>
.app-layout {
  display: flex;
  flex-direction: column;
  gap: 16px;
  max-width: 1200px;
  margin: 0 auto;
}

/* Header */
.app-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.app-title {
  font-size: 20px;
  font-weight: 700;
  color: var(--color-text);
  white-space: nowrap;
}

.header-presets {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.preset-select {
  max-width: 200px;
}

/* Two-column editor area — CSS自然等高 */
.editor-area {
  display: grid;
  border: #999 solid 1px;
  border-radius: 6px;
  padding: 6px;
  grid-template-columns: 1fr auto 1fr;
  gap: 8px;
  align-items: stretch;
  resize: vertical;
  overflow: auto;
  min-height: 400px;
}

.column {
  min-width: 0;
  display: flex;
  flex-direction: column;
}

.column>* {
  flex: 1;
}

.column-arrows {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  padding-top: 28px;
}

.btn-arrow {
  width: 40px;
  height: 40px;
  border-radius: 50%;
  border: 2px solid var(--color-border);
  background: var(--color-surface);
  font-size: 18px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: all 0.15s;
  color: var(--color-text);
  line-height: 1;
}

.btn-arrow:hover:not(:disabled) {
  background: var(--color-primary);
  color: #fff;
  border-color: var(--color-primary);
}

.btn-arrow:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.app-footer {
  text-align: center;
  color: var(--color-text-muted);
  font-size: 12px;
  padding: 8px 0 20px;
}
</style>
