export function formatNumber(value: string, dp: number, separator: boolean): string {
  const num = parseFloat(value)
  if (isNaN(num)) return value
  const fixed = num.toFixed(dp)
  if (!separator) return fixed
  const [intPart, decPart] = fixed.split('.')
  const withCommas = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return decPart !== undefined ? `${withCommas}.${decPart}` : withCommas
}
