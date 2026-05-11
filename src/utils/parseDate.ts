import type { DateFormat } from '../types'

const MONTH_NAME_TO_NUM: Record<string, string> = {
  Jan: '01', Feb: '02', Mar: '03', Apr: '04', May: '05', Jun: '06',
  Jul: '07', Aug: '08', Sep: '09', Oct: '10', Nov: '11', Dec: '12',
}

export const DATE_REVERSE_PATTERNS: Record<DateFormat, { regex: string; parse: (m: string) => string }> = {
  'YYYY-MM-DD': {
    regex: '(\\d{4}-\\d{2}-\\d{2})',
    parse: (m) => m,
  },
  'DD/MM/YYYY': {
    regex: '(\\d{2}/\\d{2}/\\d{4})',
    parse: (m) => {
      const [d, mo, y] = m.split('/')
      return `${y}-${mo}-${d}`
    },
  },
  'MM/DD/YYYY': {
    regex: '(\\d{2}/\\d{2}/\\d{4})',
    parse: (m) => {
      const [mo, d, y] = m.split('/')
      return `${y}-${mo}-${d}`
    },
  },
  'DD.MM.YYYY': {
    regex: '(\\d{2}\\.\\d{2}\\.\\d{4})',
    parse: (m) => {
      const [d, mo, y] = m.split('.')
      return `${y}-${mo}-${d}`
    },
  },
  'YYYY/MM/DD': {
    regex: '(\\d{4}/\\d{2}/\\d{2})',
    parse: (m) => m.replace(/\//g, '-'),
  },
  'DD Mon YYYY': {
    regex: '(\\d{2} [A-Z][a-z]{2} \\d{4})',
    parse: (m) => {
      const [d, mon, y] = m.split(' ')
      const mo = MONTH_NAME_TO_NUM[mon] || '01'
      return `${y}-${mo}-${d}`
    },
  },
}

export function getDateCaptureRegex(fmt: DateFormat): string {
  return DATE_REVERSE_PATTERNS[fmt].regex
}

export function parseDateToISO(captured: string, fmt: DateFormat): string {
  return DATE_REVERSE_PATTERNS[fmt].parse(captured)
}
