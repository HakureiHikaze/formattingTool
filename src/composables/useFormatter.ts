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
): { result: string; error?: string } {
  const segments = parseTemplate(template)

  const typedVars: Record<string, unknown> = {}
  const formatMap: Record<string, string> = {}

  for (const v of variables) {
    typedVars[v.name] = variableToJs(v)
    formatMap[v.name] = formatVariableValue(v)
  }

  return executeFormat(segments, typedVars, formatMap)
}
