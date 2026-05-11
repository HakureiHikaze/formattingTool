<template>
  <div
    class="variable-row"
    :class="{ 'has-error': nameError, 'drag-over': dragOver }"
  >
    <span
      class="row-handle"
      draggable="true"
      title="拖拽排序"
      @dragstart="$emit('drag-start', index, $event)"
      @dragend="$emit('drag-end', index, $event)"
    >⋮⋮</span>
    <div class="row-field row-name">
      <input
        :value="variable.name"
        @input="onNameChange"
        placeholder="变量名"
        :title="nameError || ''"
        class="input-field"
        :class="{ 'input-error': nameError }"
      />
      <span v-if="nameError" class="field-error">{{ nameError }}</span>
    </div>
    <div class="row-field row-value">
      <input
        :value="variable.value"
        @input="onValueChange"
        placeholder="值"
        class="input-field"
      />
    </div>
    <div class="row-field row-type">
      <select :value="variable.type" @change="onTypeChange">
        <option value="string">字符串</option>
        <option value="number">数字</option>
        <option value="boolean">布尔</option>
        <option value="date">日期</option>
      </select>
    </div>
    <div class="row-field row-settings">
      <button
        v-if="hasSettings"
        class="btn btn-sm"
        @click="showSettings = !showSettings"
      >
        设置
      </button>
      <div v-if="showSettings && hasSettings" class="settings-popover">
        <template v-if="variable.displaySettings.type === 'number'">
          <label>
            小数位数：
            <input
              type="number"
              min="0"
              max="10"
              :value="(variable.displaySettings.settings as NumberDisplaySettings).decimalPlaces"
              @input="onNumSettingChange('decimalPlaces', ($event.target as HTMLInputElement).valueAsNumber)"
              class="settings-input"
            />
          </label>
          <label class="settings-checkbox">
            <input
              type="checkbox"
              :checked="(variable.displaySettings.settings as NumberDisplaySettings).thousandsSeparator"
              @change="onNumSettingChange('thousandsSeparator', ($event.target as HTMLInputElement).checked)"
            />
            千位分隔符
          </label>
        </template>
        <template v-if="variable.displaySettings.type === 'date'">
          <label>
            格式：
            <select
              :value="(variable.displaySettings.settings as DateDisplaySettings).format"
              @change="onDateFormatChange(($event.target as HTMLSelectElement).value as DateFormat)"
            >
              <option v-for="f in dateFormats" :key="f" :value="f">{{ f }}</option>
            </select>
          </label>
        </template>
      </div>
    </div>
    <button class="btn btn-danger btn-sm row-delete" @click="$emit('delete', index)">×</button>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import type { Variable, DateFormat, NumberDisplaySettings, DateDisplaySettings } from '../types'
import { createDefaultDisplaySettings } from '../types'

const props = defineProps<{
  variable: Variable
  index: number
  allNames: string[]
  dragOver?: boolean
}>()

const emit = defineEmits<{
  update: [index: number, variable: Variable]
  delete: [index: number]
  'drag-start': [index: number, event: DragEvent]
  'drag-end': [index: number, event: DragEvent]
}>()

const showSettings = ref(false)
const dateFormats: DateFormat[] = [
  'YYYY-MM-DD',
  'DD/MM/YYYY',
  'MM/DD/YYYY',
  'DD.MM.YYYY',
  'YYYY/MM/DD',
  'DD Mon YYYY',
]

const hasSettings = computed(() => props.variable.type === 'number' || props.variable.type === 'date')

const nameError = computed(() => {
  const n = props.variable.name.trim()
  if (!n) return '名称为必填项'
  if (props.allNames.filter((name, i) => name === n && i !== props.index).length > 0) {
    return '名称重复'
  }
  return ''
})

function emitUpdate(partial: Partial<Variable>) {
  const updated = { ...props.variable, ...partial }
  emit('update', props.index, updated)
}

function onNameChange(e: Event) {
  emitUpdate({ name: (e.target as HTMLInputElement).value })
}

function onValueChange(e: Event) {
  emitUpdate({ value: (e.target as HTMLInputElement).value })
}

function onTypeChange(e: Event) {
  const type = (e.target as HTMLSelectElement).value as Variable['type']
  emitUpdate({ type, displaySettings: createDefaultDisplaySettings(type) })
  showSettings.value = false
}

function onNumSettingChange(key: keyof NumberDisplaySettings, value: number | boolean) {
  const current = { ...props.variable.displaySettings } as { type: 'number'; settings: NumberDisplaySettings }
  ;(current.settings[key] as typeof value) = value
  emitUpdate({ displaySettings: current })
}

function onDateFormatChange(fmt: DateFormat) {
  emitUpdate({
    displaySettings: { type: 'date', settings: { format: fmt } } as { type: 'date'; settings: DateDisplaySettings },
  })
}
</script>

<style scoped>
.variable-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 8px 0;
  border-bottom: 1px solid #f0f0f0;
  position: relative;
  transition: background 0.15s;
}
.variable-row:last-child {
  border-bottom: none;
}
.variable-row.drag-over {
  background: #e8f4ff;
  border-color: #4a90d9;
}
.row-handle {
  width: 24px;
  text-align: center;
  color: var(--color-text-muted);
  font-size: 14px;
  padding-top: 5px;
  flex-shrink: 0;
  cursor: grab;
  user-select: none;
  letter-spacing: -3px;
}
.row-handle:active {
  cursor: grabbing;
}
.row-field {
  position: relative;
}
.row-name { flex: 1; min-width: 80px; }
.row-value { flex: 2; min-width: 100px; }
.row-type { width: 90px; flex-shrink: 0; }
.row-settings { width: 72px; flex-shrink: 0; }
.row-delete { flex-shrink: 0; margin-top: 1px; }

.row-type select {
  width: 100%;
}

.input-field {
  width: 100%;
}
.input-error {
  border-color: var(--color-danger);
}
.field-error {
  display: block;
  color: var(--color-danger);
  font-size: 10px;
  margin-top: 1px;
}

.has-error .row-handle {
  color: var(--color-danger);
}

.settings-popover {
  position: absolute;
  top: 100%;
  left: 0;
  z-index: 10;
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 180px;
}
.settings-popover label {
  font-size: 12px;
  display: flex;
  align-items: center;
  gap: 6px;
}
.settings-input {
  width: 60px;
}
.settings-checkbox {
  cursor: pointer;
}
</style>
