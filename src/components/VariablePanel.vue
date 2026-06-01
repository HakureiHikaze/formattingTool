<template>
  <div class="panel">
    <div class="panel-header">
      <span>变量</span>
      <div class="header-actions">
        <label class="copy-checkbox">
          <input type="checkbox" v-model="includeNames" />
          包含变量名
        </label>
        <label class="copy-checkbox">
          <input type="checkbox" v-model="transpose" />
          转置
        </label>
        <button class="btn btn-sm" :disabled="variables.length === 0" @click="copyToClipboard">复制到剪贴板</button>
        <button class="btn btn-sm" @click="$emit('generate-variables')">从模板生成</button>
      </div>
    </div>
    <div class="panel-body variable-list">
      <div v-if="variables.length === 0" class="empty-state">
        暂无变量，点击下方"+ 添加"或"从模板生成"来创建。
      </div>
      <div
        v-for="(v, i) in variables"
        :key="v.id"
        class="variable-row-wrapper"
        @dragover.prevent="onRowDragOver(i)"
        @dragleave="onRowDragLeave(i)"
        @drop="onRowDrop(i)"
      >
        <VariableRow
          :variable="v"
          :index="i"
          :all-names="variables.map((x) => x.name)"
          :drag-over="dragOverIndex === i"
          @update="(index, updated) => $emit('update-variable', index, updated)"
          @delete="(index) => $emit('delete-variable', index)"
          @drag-start="onDragStart"
          @drag-end="onDragEnd"
        />
      </div>
      <div
        class="variable-list-footer"
        @dragover.prevent="onFooterDragOver"
        @dragleave="onFooterDragLeave"
        @drop="onFooterDrop"
        :class="{ 'drag-over': dragOverFooter }"
      >
        <button class="btn btn-sm btn-primary" @click="$emit('add-variable')">+ 添加</button>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import type { Variable } from '../types'
import VariableRow from './VariableRow.vue'

const props = defineProps<{
  variables: Variable[]
}>()

const includeNames = ref(true)
const transpose = ref(false)

async function copyToClipboard() {
  const filtered = props.variables.filter(v => !v.name.startsWith('_'))
  let tsv: string
  if (transpose.value) {
    const names = filtered.map(v => v.name)
    const values = filtered.map(v => v.value)
    tsv = includeNames.value
      ? names.join('\t') + '\n' + values.join('\t')
      : values.join('\t')
  } else {
    tsv = includeNames.value
      ? filtered.map(v => v.name + '\t' + v.value).join('\n')
      : filtered.map(v => v.value).join('\n')
  }
  try {
    await navigator.clipboard.writeText(tsv)
  } catch {
    // fallback
    const ta = document.createElement('textarea')
    ta.value = tsv
    ta.style.position = 'fixed'
    ta.style.left = '-9999px'
    document.body.appendChild(ta)
    ta.select()
    document.execCommand('copy')
    document.body.removeChild(ta)
  }
}

const emit = defineEmits<{
  'add-variable': []
  'update-variable': [index: number, variable: Variable]
  'delete-variable': [index: number]
  'generate-variables': []
  reorder: [fromIndex: number, toIndex: number]
}>()

const dragSrcIndex = ref(-1)
const dragOverIndex = ref(-1)
const dragOverFooter = ref(false)

function onDragStart(index: number, event: DragEvent) {
  dragSrcIndex.value = index
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(index))
  }
}

function onDragEnd() {
  dragSrcIndex.value = -1
  dragOverIndex.value = -1
  dragOverFooter.value = false
}

function onRowDragOver(index: number) {
  if (dragSrcIndex.value >= 0 && dragSrcIndex.value !== index) {
    dragOverIndex.value = index
  }
}

function onRowDragLeave(index: number) {
  if (dragOverIndex.value === index) {
    dragOverIndex.value = -1
  }
}

function onRowDrop(index: number) {
  dragOverIndex.value = -1
  if (dragSrcIndex.value >= 0 && dragSrcIndex.value !== index) {
    emit('reorder', dragSrcIndex.value, index)
  }
  dragSrcIndex.value = -1
}

function onFooterDragOver() {
  dragOverFooter.value = true
}

function onFooterDragLeave() {
  dragOverFooter.value = false
}

function onFooterDrop() {
  dragOverFooter.value = false
  if (dragSrcIndex.value >= 0) {
    emit('reorder', dragSrcIndex.value, -1)
  }
  dragSrcIndex.value = -1
}
</script>

<style scoped>
.header-actions {
  display: flex;
  align-items: center;
  gap: 6px;
}
.copy-checkbox {
  display: flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  cursor: pointer;
  user-select: none;
}
.variable-list {
  padding: 0 14px;
}
.variable-row-wrapper {
  border-radius: var(--radius);
  transition: background 0.15s;
}
.empty-state {
  text-align: center;
  color: var(--color-text-muted);
  padding: 24px 0;
  font-size: 13px;
}
.variable-list-footer {
  display: flex;
  justify-content: flex-end;
  padding: 8px 0 4px;
  border-top: 1px dashed #e0e0e0;
  margin-top: 4px;
  transition: background 0.15s;
  border-radius: var(--radius);
}
.variable-list-footer.drag-over {
  background: #e8f4ff;
}
</style>
