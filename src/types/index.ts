// === Variable Types ===

export type VariableType = 'string' | 'number' | 'boolean' | 'date'

// === Display Settings ===

export interface NumberDisplaySettings {
  decimalPlaces: number
  thousandsSeparator: boolean
}

export interface DateDisplaySettings {
  format: DateFormat
}

export type DateFormat =
  | 'YYYY-MM-DD'
  | 'DD/MM/YYYY'
  | 'MM/DD/YYYY'
  | 'DD.MM.YYYY'
  | 'YYYY/MM/DD'
  | 'DD Mon YYYY'

export type DisplaySettings =
  | { type: 'string' }
  | { type: 'number'; settings: NumberDisplaySettings }
  | { type: 'boolean' }
  | { type: 'date'; settings: DateDisplaySettings }

// === Variable ===

export interface Variable {
  id: string
  name: string
  value: string
  type: VariableType
  displaySettings: DisplaySettings
}

// === Preset ===

export interface Preset {
  id: string
  name: string
  template: string
  variables: Variable[]
  createdAt: number
  updatedAt: number
}

// === Template Segments (for $eo / $ei parsing) ===

export type TemplateSegment =
  | { kind: 'literal'; text: string }
  | { kind: 'variable'; name: string }
  | { kind: 'eo'; code: string }
  | { kind: 'ei'; capture: string; code: string; targets: string[] }

// === Mismatch Information (for unformat error reporting) ===

export interface MismatchInfo {
  position: number
  excerpt: string
  expected: string
  found: string
}

// === ID generation ===

export function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID()
  }
  return Date.now().toString(36) + Math.random().toString(36).slice(2)
}

// === Default factories ===

export function createDefaultDisplaySettings(type: VariableType): DisplaySettings {
  switch (type) {
    case 'string':
      return { type: 'string' }
    case 'number':
      return { type: 'number', settings: { decimalPlaces: 2, thousandsSeparator: false } }
    case 'boolean':
      return { type: 'boolean' }
    case 'date':
      return { type: 'date', settings: { format: 'YYYY-MM-DD' } }
  }
}

export function createEmptyVariable(): Variable {
  const type: VariableType = 'string'
  return {
    id: generateId(),
    name: '',
    value: '',
    type,
    displaySettings: createDefaultDisplaySettings(type),
  }
}

export function createEmptyPreset(): Preset {
  const now = Date.now()
  return {
    id: generateId(),
    name: '',
    template: '',
    variables: [],
    createdAt: now,
    updatedAt: now,
  }
}
