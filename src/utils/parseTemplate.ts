import type { TemplateSegment } from '../types'

function findMatchingBrace(s: string, openBraceIdx: number): number {
  let depth = 1
  let i = openBraceIdx + 1
  let inString: string | null = null

  while (i < s.length && depth > 0) {
    const ch = s[i]

    if (inString) {
      if (ch === '\\') { i += 2; continue }
      if (ch === inString) { inString = null }
      i++
      continue
    }

    // Template literal
    if (ch === '`') { i++; continue } // simplified: skip template content tracking

    if (ch === "'" || ch === '"') { inString = ch; i++; continue }

    // Single-line comment
    if (ch === '/' && s[i + 1] === '/') {
      while (i < s.length && s[i] !== '\n') i++
      continue
    }

    // Multi-line comment
    if (ch === '/' && s[i + 1] === '*') {
      i += 2
      while (i < s.length - 1 && !(s[i] === '*' && s[i + 1] === '/')) i++
      i += 2
      continue
    }

    if (ch === '{') { depth++; i++; continue }
    if (ch === '}') { depth--; if (depth === 0) return i; i++; continue }

    i++
  }

  return -1
}

export function parseTemplate(template: string): TemplateSegment[] {
  const segments: TemplateSegment[] = []
  let i = 0
  let literalStart = 0

  function pushLiteral(end: number) {
    if (literalStart < end) {
      segments.push({ kind: 'literal', text: template.slice(literalStart, end) })
    }
  }

  while (i < template.length) {
    if (template[i] === '$') {
      if (template[i + 1] === '{') {
        // ${var}
        const end = findMatchingBrace(template, i + 1)
        if (end === -1) { i++; continue }
        const name = template.slice(i + 2, end)
        pushLiteral(i)
        segments.push({ kind: 'variable', name })
        i = end + 1
        literalStart = i
      } else if (template[i + 1] === 'e' && template[i + 2] === 'o' && template[i + 3] === '{') {
        // $eo{code}
        const end = findMatchingBrace(template, i + 3)
        if (end === -1) { i++; continue }
        const code = template.slice(i + 4, end)
        pushLiteral(i)
        segments.push({ kind: 'eo', code })
        i = end + 1
        literalStart = i
      } else if (template[i + 1] === 'e' && template[i + 2] === 'i' && template[i + 3] === '{') {
        // $ei{capture}{code}{target}
        const capEnd = template.indexOf('}', i + 4) // capture: simple name, no nesting
        if (capEnd === -1) { i++; continue }
        const capture = template.slice(i + 4, capEnd)

        if (template[capEnd + 1] !== '{') { i++; continue }
        const codeEnd = findMatchingBrace(template, capEnd + 1)
        if (codeEnd === -1) { i++; continue }
        const code = template.slice(capEnd + 2, codeEnd)

        if (template[codeEnd + 1] !== '{') { i++; continue }
        const targetEnd = template.indexOf('}', codeEnd + 2) // targets: comma-separated names
        if (targetEnd === -1) { i++; continue }
        const targets = template.slice(codeEnd + 2, targetEnd)
          .split(',').map((s) => s.trim()).filter(Boolean)

        pushLiteral(i)
        segments.push({ kind: 'ei', capture, code, targets })
        i = targetEnd + 1
        literalStart = i
      } else {
        i++
      }
    } else {
      i++
    }
  }

  pushLiteral(template.length)

  return segments
}

export function extractVariableNames(template: string): string[] {
  const segments = parseTemplate(template)
  const names = new Set<string>()

  for (const seg of segments) {
    if (seg.kind === 'variable') {
      names.add(seg.name)
    } else if (seg.kind === 'ei') {
      for (const t of seg.targets) {
        names.add(t)
      }
    }
  }

  return [...names]
}
