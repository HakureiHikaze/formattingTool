<template>
  <div class="template-editor">
    <label class="column-label">模板</label>
    <div class="editor-wrap" ref="wrapRef">
      <div class="editor-highlight" ref="highlightRef" aria-hidden="true" v-html="highlightHtml"></div>
      <textarea
        ref="textareaRef"
        :value="modelValue"
        @input="onInput"
        @scroll="syncScroll"
        placeholder="输入包含 ${变量名} 占位符的模板文本..."
        spellcheck="false"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { parseTemplate } from '../utils/parseTemplate'

const props = defineProps<{
  modelValue: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string]
}>()

const textareaRef = ref<HTMLTextAreaElement>()
const highlightRef = ref<HTMLDivElement>()

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}

const highlightHtml = computed(() => {
  const segments = parseTemplate(props.modelValue)
  let html = ''
  for (const seg of segments) {
    switch (seg.kind) {
      case 'literal':
        html += escapeHtml(seg.text)
        break
      case 'variable':
        html += `<span class="hl-var">\${${escapeHtml(seg.name)}}</span>`
        break
      case 'eo':
        html += `<span class="hl-eo">$eo{</span><span class="hl-code">${escapeHtml(seg.code)}</span><span class="hl-eo">}</span>`
        break
      case 'ei': {
        html += `<span class="hl-ei">$ei{</span>`
        if (seg.capture) html += `<span class="hl-cap">${escapeHtml(seg.capture)}</span>`
        html += `<span class="hl-ei">}{</span>`
        html += `<span class="hl-code">${escapeHtml(seg.code)}</span>`
        html += `<span class="hl-ei">}{</span>`
        html += seg.targets.map(t => `<span class="hl-cap">${escapeHtml(t)}</span>`).join(',')
        html += `<span class="hl-ei">}</span>`
        break
      }
    }
  }
  return html
})

function syncScroll() {
  if (!textareaRef.value || !highlightRef.value) return
  highlightRef.value.scrollTop = textareaRef.value.scrollTop
  highlightRef.value.scrollLeft = textareaRef.value.scrollLeft
}

function onInput(e: Event) {
  const value = (e.target as HTMLTextAreaElement).value
  emit('update:modelValue', value)
}

</script>

<style scoped>
.template-editor {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-height: 200px;
}
.column-label {
  font-size: 12px;
  font-weight: 600;
  color: var(--color-text-muted);
  text-transform: uppercase;
  letter-spacing: 0.5px;
  flex-shrink: 0;
}
.editor-wrap {
  flex: 1;
  position: relative;
}
</style>

<!-- Non-scoped: all editor styles so highlight spans inside v-html are matched reliably -->
<style>
/* ---- Shared text rendering: highlight div + textarea MUST be pixel-identical ---- */
.editor-highlight,
.editor-wrap textarea {
  /* Box model */
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  margin: 0;
  padding: 10px 12px;
  border-radius: var(--radius);

  /* Font — disable everything that could differ between div and textarea */
  font-family: var(--font-mono);
  font-size: 13px;
  line-height: 1.6;
  font-weight: normal;
  font-style: normal;
  font-variant-ligatures: none;
  font-kerning: none;
  font-feature-settings: normal;
  font-stretch: normal;
  font-synthesis: none;
  text-rendering: geometricPrecision;

  /* Spacing */
  letter-spacing: 0;
  word-spacing: 0;
  text-indent: 0;

  /* Whitespace & wrapping */
  white-space: pre-wrap;
  word-wrap: break-word;
  overflow-wrap: break-word;
  tab-size: 2;

  /* Scroll: identical behaviour, hidden scrollbars */
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: none;
}

.editor-highlight::-webkit-scrollbar,
.editor-wrap textarea::-webkit-scrollbar {
  display: none;
}

/* ---- Highlight backdrop ---- */
.editor-highlight {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  pointer-events: none;
  border: 1px solid transparent;
  background: var(--color-surface);
  color: var(--color-text);
  resize: none;
}

/* ---- Transparent editing textarea (on top) ---- */
.editor-wrap textarea {
  position: relative;
  z-index: 1;
  display: block;
  background: transparent;
  color: transparent;
  caret-color: var(--color-text);
  resize: none;
  -webkit-appearance: none;
  appearance: none;
  border: 1px solid var(--color-border);
}

.editor-wrap textarea:focus {
  border-color: var(--color-primary);
  box-shadow: 0 0 0 3px rgba(67, 97, 238, 0.1);
}

.editor-wrap textarea::placeholder {
  color: #999;
}

/* ---- Syntax highlight colors ---- */
.editor-highlight .hl-var  { color: #e67e00; }
.editor-highlight .hl-eo   { color: #4ec9b0; }
.editor-highlight .hl-ei   { color: #569cd6; }
.editor-highlight .hl-code { color: #555; }
.editor-highlight .hl-cap  { color: #9cdcfe; }
</style>
