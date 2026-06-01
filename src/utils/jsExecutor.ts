import type { Variable, TemplateSegment } from '../types'

// --- Variable type conversion ---

export function variableToJs(v: Variable): unknown {
  switch (v.type) {
    case 'string':
      return v.value
    case 'number': {
      const n = parseFloat(v.value)
      return isNaN(n) ? v.value : n
    }
    case 'boolean':
      return v.value === 'true'
    case 'date': {
      const d = new Date(v.value)
      return isNaN(d.getTime()) ? v.value : d
    }
    default:
      return v.value
  }
}

// --- Statement vs Expression detection ---

export function isExpression(code: string): boolean {
  try {
    new Function('return (' + code + ')')
    return true
  } catch {
    return false
  }
}

// --- Format Executor ---

export interface FormatResult {
  result: string
  error?: string
}

export function executeFormat(
  segments: TemplateSegment[],
  typedVars: Record<string, unknown>,
  formatMap: Record<string, string>
): FormatResult {
  let script = ''

  for (const seg of segments) {
    switch (seg.kind) {
      case 'literal':
        script += `$__output += ${JSON.stringify(seg.text)};\n`
        break
      case 'variable': {
        const formatted = formatMap[seg.name]
        if (formatted !== undefined) {
          script += `$__output += ${JSON.stringify(formatted)};\n`
        } else {
          script += `$__output += ${JSON.stringify('${' + seg.name + '}')};\n`
        }
        break
      }
      case 'eo':
        if (isExpression(seg.code)) {
          script += `$__output += $__str(${seg.code});\n`
        } else {
          script += seg.code + ';\n'
        }
        break
      case 'ei':
        // skip entirely in format
        break
    }
  }

  const paramNames = Object.keys(typedVars)
  const paramValues = Object.values(typedVars)

  let fn: Function
  try {
    fn = new Function(...paramNames, `
      "use strict";
      let $__output = '';
      const $__str = (v) => v == null ? '' : String(v);
      ${script}
      return $__output;
    `)
  } catch (e) {
    return { result: '', error: `Syntax error: ${String(e)}` }
  }

  try {
    const result = fn(...paramValues) as string
    return { result }
  } catch (e) {
    return { result: '', error: `Runtime error: ${String(e)}` }
  }
}

// --- Ei code wrapping ---

// If the code is a bare declaration (let/const/var without an expression suffix),
// append the declared variable name so eval produces a value.
function wrapEiCode(code: string): string {
  if (code.includes(';')) return code
  const m = code.match(/^\s*(?:let|const|var)\s+([a-zA-Z_$][\w$]*)\s*=/)
  if (m) return `${code}; ${m[1]}`
  return code
}

// --- Unformat Ei Block Executor ---

export interface UnformatExecResult {
  variables: Variable[]
  error?: string
  warnings?: string[]
}

export function executeEiBlocks(
  segments: TemplateSegment[],
  capturedValues: Record<string, string>,
  variables: Variable[]
): UnformatExecResult {
  const eiSegments = segments.filter((s) => s.kind === 'ei')
  if (eiSegments.length === 0) {
    return { variables: [...variables] }
  }

  let script = ''

  // Declare captured values as JS variables
  for (const [name, value] of Object.entries(capturedValues)) {
    script += `let ${name} = ${JSON.stringify(value)};\n`
  }

  // $__ei_assign helper: distribute value or array to targets
  script += `
const $__warnings = [];
const $__ei_assign = (targets, value) => {
  const arr = Array.isArray(value) ? value : [value];
  if (arr.length < targets.length) {
    $__warnings.push(
      '$ei: ' + targets.length + ' \\u4e2a\\u76ee\\u6807\\u53d8\\u91cf\\uff0c\\u4f46\\u53ea\\u6709 ' + arr.length + ' \\u4e2a\\u503c\\uff0c' +
      targets.slice(arr.length).join(', ') + ' \\u5c06\\u4fdd\\u6301\\u4e3a\\u7a7a'
    );
  } else if (arr.length > targets.length) {
    $__warnings.push(
      '$ei: ' + arr.length + ' \\u4e2a\\u503c\\uff0c\\u4f46\\u53ea\\u6709 ' + targets.length + ' \\u4e2a\\u76ee\\u6807\\u53d8\\u91cf\\uff0c' +
      '\\u591a\\u4f59\\u7684\\u503c\\u5df2\\u4e22\\u5f03'
    );
  }
  for (let i = 0; i < targets.length && i < arr.length; i++) {
    $scope[targets[i]] = arr[i];
  }
};
`

  // Detect duplicate $ei targets before execution
  const seenTargets = new Set<string>()
  let duplicateWarnings: string[] = []
  for (const seg of eiSegments) {
    if (seg.kind !== 'ei') continue
    for (const t of seg.targets) {
      if (seenTargets.has(t)) {
        duplicateWarnings.push(
          `$ei: 目标变量 "${t}" 被多个 $ei 块赋值，前面的值将被覆盖。`
        )
      }
      seenTargets.add(t)
    }
  }

  // Execute each $ei block
  for (const seg of eiSegments) {
    if (seg.kind !== 'ei') continue
    const wrapped = wrapEiCode(seg.code)
    script += `$__ei_assign(${JSON.stringify(seg.targets)}, eval(${JSON.stringify(wrapped)}));\n`
  }

  // Build scope from existing variable values (typed)
  const scope: Record<string, unknown> = {}
  for (const v of variables) {
    scope[v.name] = variableToJs(v)
  }

  let fn: Function
  try {
    fn = new Function('$scope', `
      "use strict";
      ${script}
      return { scope: $scope, warnings: $__warnings };
    `)
  } catch (e) {
    return { variables: [...variables], error: `$ei syntax error: ${String(e)}` }
  }

  let result: { scope: Record<string, unknown>; warnings: string[] }
  try {
    result = fn(scope) as { scope: Record<string, unknown>; warnings: string[] }
  } catch (e) {
    return { variables: [...variables], error: `$ei runtime error: ${String(e)}` }
  }

  const updatedScope = result.scope

  // Collect all $ei target variable names
  const targetNames = new Set(
    eiSegments
      .filter((s): s is { kind: 'ei'; capture: string; code: string; targets: string[] } => s.kind === 'ei')
      .flatMap((s) => s.targets)
  )

  // Write scope values back to variables
  const updated = variables.map((v) => {
    if (targetNames.has(v.name) && v.name in updatedScope) {
      return { ...v, value: updatedScope[v.name] == null ? '' : String(updatedScope[v.name]) }
    }
    return { ...v }
  })

  // Add new variables for $ei targets not in the original variable list
  for (const name of targetNames) {
    if (!updated.find((v) => v.name === name) && name in updatedScope) {
      updated.push({
        id: typeof crypto !== 'undefined' && crypto.randomUUID
          ? crypto.randomUUID()
          : Date.now().toString(36) + Math.random().toString(36).slice(2),
        name,
        value: updatedScope[name] == null ? '' : String(updatedScope[name]),
        type: 'string',
        displaySettings: { type: 'string' },
      })
    }
  }

  const allWarnings = [...(result.warnings || []), ...duplicateWarnings]
  return { variables: updated, warnings: allWarnings.length > 0 ? allWarnings : undefined }
}
