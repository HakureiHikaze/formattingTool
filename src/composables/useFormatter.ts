import type { Variable, NumberDisplaySettings, DateDisplaySettings } from '../types'
import { parseTemplate } from '../utils/parseTemplate'
import { executeFormat, variableToJs } from '../utils/jsExecutor'
import { formatNumber } from '../utils/formatNumber'
import { formatDate } from '../utils/formatDate'

function formatVariableValue(v: Variable): string {
  switch (v.displaySettings.type) {
    case 'string':
      return v.value
    case 'number': {
      const s = v.displaySettings.settings as NumberDisplaySettings
      return formatNumber(v.value, s.decimalPlaces, s.thousandsSeparator)
    }
    case 'boolean':
      return v.value
    case 'date': {
      const s = v.displaySettings.settings as DateDisplaySettings
      const d = new Date(v.value)
      if (isNaN(d.getTime())) return v.value
      return formatDate(d, s.format)
    }
    default:
      return v.value
  }
}

export function format(
  template: string,
  variables: Variable[]
): { result: string; error?: string; warnings?: string[] } {
  const warnings: string[] = []

  // Guard: duplicate variable names cause undefined behavior
  const seen = new Set<string>()
  for (const v of variables) {
    if (v.name.startsWith('_')) continue // _-prefixed names are discard placeholders, allowed multiple times
    if (seen.has(v.name)) {
      return { result: '', error: `变量名 "${v.name}" 重复——每个变量名必须唯一。` }
    }
    seen.add(v.name)
  }

  // Warn if _-prefixed names are used as discard placeholders
  const hasDiscard = variables.some((v) => v.name.startsWith('_'))
  if (hasDiscard) {
    warnings.push('模板中包含下划线 _ 开头的丢弃占位符——对应位置将使用空值或占位值输出。')
  }

  const segments = parseTemplate(template)

  const typedVars: Record<string, unknown> = {}
  const formatMap: Record<string, string> = {}

  for (const v of variables) {
    typedVars[v.name] = variableToJs(v)
    formatMap[v.name] = formatVariableValue(v)
  }

  const execResult = executeFormat(segments, typedVars, formatMap)
  return {
    result: execResult.result,
    error: execResult.error,
    warnings: warnings.length > 0 ? warnings : undefined,
  }
}
