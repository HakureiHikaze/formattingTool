import type { DateFormat } from '../types'

function pad(n: number): string {
  return n.toString().padStart(2, '0')
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function formatDate(d: Date, fmt: DateFormat): string {
  const tokens: Record<string, string> = {
    'YYYY': d.getFullYear().toString(),
    'YY': d.getFullYear().toString().slice(-2),
    'MM': pad(d.getMonth() + 1),
    'DD': pad(d.getDate()),
    'Mon': MONTH_NAMES[d.getMonth()],
  }
  let result: string = fmt
  for (const [token, value] of Object.entries(tokens)) {
    result = result.replace(token, value)
  }
  return result
}
