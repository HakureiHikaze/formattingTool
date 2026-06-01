import type { TemplateSegment, MismatchInfo } from '../types'

function findNextLiteral(
  segments: TemplateSegment[],
  startIndex: number
): { kind: 'literal'; text: string } | null {
  for (let i = startIndex + 1; i < segments.length; i++) {
    if (segments[i].kind === 'literal') {
      return segments[i] as { kind: 'literal'; text: string }
    }
  }
  return null
}

function buildExcerpt(text: string, position: number, radius = 10): string {
  const start = Math.max(0, position - radius)
  const end = Math.min(text.length, position + radius)
  let snippet = text.slice(start, end)
    .replace(/\n/g, '\\n')
    .replace(/\r/g, '\\r')
    .replace(/\t/g, '\\t')
  let result = ''
  if (start > 0) result += '...'
  result += snippet
  if (end < text.length) result += '...'
  return result
}

export function findMismatch(
  segments: TemplateSegment[],
  resultText: string,
  capturePatterns: Record<string, string>
): MismatchInfo | null {
  let textPos = 0

  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]

    // --- eo: skip, no text consumed ---
    if (seg.kind === 'eo') continue

    // --- literal: must match exactly ---
    if (seg.kind === 'literal') {
      if (resultText.startsWith(seg.text, textPos)) {
        textPos += seg.text.length
        continue
      }

      // Character-by-character comparison to find exact divergence
      const maxCmp = Math.min(seg.text.length, resultText.length - textPos)
      for (let j = 0; j < maxCmp; j++) {
        if (resultText[textPos + j] !== seg.text[j]) {
          return {
            position: textPos + j,
            excerpt: buildExcerpt(resultText, textPos + j),
            expected: `"${seg.text.slice(j, j + 15)}"`,
            found: `"${buildExcerpt(resultText.slice(textPos + j, textPos + j + 15), 0, 15)}"`,
          }
        }
      }

      // Text ended before literal was fully matched
      return {
        position: textPos,
        excerpt: buildExcerpt(resultText, textPos),
        expected: `"${seg.text.slice(0, 20)}"`,
        found: '文本已结束',
      }
    }

    // --- variable: match capture pattern, anchor to next literal ---
    if (seg.kind === 'variable') {
      const pattern = capturePatterns[seg.name] || '(.*?)'
      const nextLiteral = findNextLiteral(segments, i)

      let captured: string
      if (nextLiteral) {
        const anchorPos = resultText.indexOf(nextLiteral.text, textPos)
        if (anchorPos === -1) {
          return {
            position: textPos,
            excerpt: buildExcerpt(resultText, textPos),
            expected: `后续文字 "${nextLiteral.text.slice(0, 20)}"`,
            found: '未找到',
          }
        }
        captured = resultText.slice(textPos, anchorPos)
        textPos = anchorPos
      } else {
        captured = resultText.slice(textPos)
        textPos = resultText.length
      }

      try {
        const re = new RegExp('^' + pattern + '$', 's')
        if (!re.test(captured)) {
          return {
            position: textPos - captured.length > 0 ? textPos - captured.length : 0,
            excerpt: buildExcerpt(resultText, Math.max(0, textPos - captured.length)),
            expected: `变量 ${seg.name} 匹配模式 ${pattern}`,
            found: captured.length > 0 ? `"${buildExcerpt(captured, 0)}"` : '空文本',
          }
        }
      } catch {
        // Bad regex — skip pattern check
      }
      continue
    }

    // --- ei with capture: pattern is (.*?), anchor to next literal ---
    if (seg.kind === 'ei' && seg.capture) {
      const nextLiteral = findNextLiteral(segments, i)

      if (nextLiteral) {
        const anchorPos = resultText.indexOf(nextLiteral.text, textPos)
        if (anchorPos === -1) {
          const remainder = resultText.slice(textPos)
          return {
            position: textPos,
            excerpt: buildExcerpt(resultText, textPos),
            expected: `$ei{${seg.capture}} 后的文字 "${nextLiteral.text.slice(0, 20)}"`,
            found: remainder.length > 0 ? `"${buildExcerpt(remainder, 0)}"` : '文本已结束',
          }
        }
        textPos = anchorPos
      } else {
        textPos = resultText.length
      }
      continue
    }
  }

  // --- All segments consumed — check for extra text ---
  if (textPos < resultText.length) {
    return {
      position: textPos,
      excerpt: buildExcerpt(resultText, textPos),
      expected: '模板已结束',
      found: `多余文本 "${buildExcerpt(resultText.slice(textPos), 0)}"`,
    }
  }

  return null
}
