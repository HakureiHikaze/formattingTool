import type { Variable, DateFormat, DateDisplaySettings } from '../types'
import { parseTemplate } from '../utils/parseTemplate'
import { escapeRegExp } from '../utils/escapeRegExp'
import { parseDateToISO } from '../utils/parseDate'
import { executeEiBlocks } from '../utils/jsExecutor'
import { findMismatch } from '../utils/findMismatch'

export function getCapturePattern(v: Variable): string {
  switch (v.displaySettings.type) {
    case 'string':
      return '(.*?)'
    case 'number':
      return '(-?[\\d,]*\\.?\\d*)'
    case 'boolean':
      return '(true|false)'
    case 'date': {
      const fmt = (v.displaySettings as { type: 'date'; settings: DateDisplaySettings }).settings.format
      return getDateRegex(fmt)
    }
    default:
      return '(.*?)'
  }
}

function getDateRegex(fmt: DateFormat): string {
  switch (fmt) {
    case 'YYYY-MM-DD':
      return '(\\d{4}-\\d{2}-\\d{2})'
    case 'DD/MM/YYYY':
      return '(\\d{2}/\\d{2}/\\d{4})'
    case 'MM/DD/YYYY':
      return '(\\d{2}/\\d{2}/\\d{4})'
    case 'DD.MM.YYYY':
      return '(\\d{2}\\.\\d{2}\\.\\d{4})'
    case 'YYYY/MM/DD':
      return '(\\d{4}/\\d{2}/\\d{2})'
    case 'DD Mon YYYY':
      return '(\\d{2} [A-Z][a-z]{2} \\d{4})'
  }
}

function parseCapturedValue(v: Variable, captured: string): string {
  switch (v.displaySettings.type) {
    case 'string':
      return captured
    case 'number':
      return captured.replace(/,/g, '')
    case 'boolean':
      return captured
    case 'date': {
      const fmt = (v.displaySettings as { type: 'date'; settings: DateDisplaySettings }).settings.format
      return parseDateToISO(captured, fmt)
    }
    default:
      return captured
  }
}

export function unformat(
  template: string,
  resultText: string,
  variables: Variable[]
): { variables: Variable[]; matched: boolean; error?: string; warnings?: string[] } {
  // Normalize line endings: Windows \r\n → Unix \n
  const normalizedTemplate = template.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const normalizedText = resultText.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const segments = parseTemplate(normalizedTemplate)

  // Phase 1: Build regex
  const captureNames: string[] = []
  let regexStr = '^'

  for (const seg of segments) {
    switch (seg.kind) {
      case 'literal':
        regexStr += escapeRegExp(seg.text)
        break
      case 'variable': {
        if (!seg.name.startsWith('_') && captureNames.includes(seg.name)) {
          return { variables: [...variables], matched: false, error: `捕获变量名 "${seg.name}" 重复——同一个名字不能在模板的多个捕获位置出现。` }
        }
        const v = variables.find((x) => x.name === seg.name)
        regexStr += v ? getCapturePattern(v) : '(.*?)'
        captureNames.push(seg.name)
        break
      }
      case 'eo':
        // Remove entirely from regex
        break
      case 'ei':
        if (seg.capture) {
          if (!seg.capture.startsWith('_') && captureNames.includes(seg.capture)) {
            return { variables: [...variables], matched: false, error: `捕获变量名 "${seg.capture}" 重复——同一个名字不能在模板的多个捕获位置出现。` }
          }
          regexStr += '(.*?)'
          captureNames.push(seg.capture)
        }
        break
    }
  }

  regexStr += '$'

  let re: RegExp
  try {
    re = new RegExp(regexStr, 's')
  } catch {
    return { variables: [...variables], matched: false, error: 'Invalid regex pattern' }
  }

  const match = re.exec(normalizedText)
  if (!match) {
    const capturePatterns: Record<string, string> = {}
    for (const v of variables) {
      capturePatterns[v.name] = getCapturePattern(v)
    }
    const info = findMismatch(segments, normalizedText, capturePatterns)
    const error = info
      ? `无法匹配：第 ${info.position + 1} 个字符附近 ${info.excerpt} —— 期望 ${info.expected}，实际 ${info.found}`
      : '无法将目标文本与模板模式匹配。'
    return { variables: [...variables], matched: false, error }
  }

  // Collect captured values
  const capturedValues: Record<string, string> = {}
  for (let i = 0; i < captureNames.length; i++) {
    capturedValues[captureNames[i]] = match[i + 1] || ''
  }

  // Phase 2: Write ${var} captures to variables
  let updated = variables.map((v) => {
    if (capturedValues[v.name] !== undefined) {
      return { ...v, value: parseCapturedValue(v, capturedValues[v.name]) }
    }
    return { ...v }
  })

  // Phase 2 (continued): Execute $ei blocks
  const eiResult = executeEiBlocks(segments, capturedValues, updated)
  if (eiResult.error) {
    return { variables: updated, matched: true, error: eiResult.error, warnings: eiResult.warnings }
  }

  return { variables: eiResult.variables, matched: true, warnings: eiResult.warnings }
}
