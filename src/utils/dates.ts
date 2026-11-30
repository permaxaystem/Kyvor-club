/** Datas no fuso America/Sao_Paulo, formato YYYY-MM-DD. */
export function todayISO(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/** 1 = segunda ... 7 = domingo */
export function dayOfWeek(date: string): number {
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay()
  return dow === 0 ? 7 : dow
}

export function mondayOf(date: string): string {
  return addDays(date, -(dayOfWeek(date) - 1))
}

export function lastNDays(n: number, end = todayISO()): string[] {
  return Array.from({ length: n }, (_, i) => addDays(end, i - n + 1))
}

export function shortDate(date: string): string {
  const [, m, d] = date.split('-')
  return `${d}/${m}`
}
