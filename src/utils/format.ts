const LOCALE = 'pt-BR'

export function formatNumber(value: number, maxFractionDigits = 0): string {
  return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: maxFractionDigits }).format(value)
}

export function formatKcal(value: number): string {
  return `${formatNumber(Math.round(value))} kcal`
}

export function formatGrams(value: number): string {
  return `${formatNumber(value, 1)} g`
}

/** Volume em ml; a partir de 1 litro exibe em litros. */
export function formatVolume(ml: number): string {
  if (ml >= 1000) return `${formatNumber(ml / 1000, 2)} L`
  return `${formatNumber(ml)} ml`
}

export function formatCurrencyBRL(cents: number): string {
  return new Intl.NumberFormat(LOCALE, { style: 'currency', currency: 'BRL' }).format(cents / 100)
}

export function formatDate(date: Date | string, options: Intl.DateTimeFormatOptions = { dateStyle: 'short' }): string {
  const d = typeof date === 'string' ? new Date(date) : date
  return new Intl.DateTimeFormat(LOCALE, { timeZone: 'America/Sao_Paulo', ...options }).format(d)
}

/** Percentual limitado a 0..100, seguro contra divisão por zero. */
export function percent(value: number, total: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(total) || total <= 0) return 0
  return Math.min(100, Math.max(0, (value / total) * 100))
}

export function greeting(date = new Date()): string {
  const hour = Number(
    new Intl.DateTimeFormat(LOCALE, { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' }).format(date),
  )
  if (hour >= 5 && hour < 12) return 'Bom dia'
  if (hour >= 12 && hour < 18) return 'Boa tarde'
  return 'Boa noite'
}
