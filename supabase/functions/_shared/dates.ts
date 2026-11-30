/** Datas no fuso de Brasília (padrão do produto). */
export function todayBR(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(d)
}

/** Segunda-feira da semana de uma data (YYYY-MM-DD). */
export function mondayOf(date: string): string {
  const d = new Date(`${date}T12:00:00Z`)
  const dow = (d.getUTCDay() + 6) % 7 // 0 = segunda
  d.setUTCDate(d.getUTCDate() - dow)
  return d.toISOString().slice(0, 10)
}

export function startOfDayBR(date = todayBR()): string {
  return new Date(`${date}T00:00:00-03:00`).toISOString()
}

export function startOfMonthBR(date = todayBR()): string {
  return new Date(`${date.slice(0, 7)}-01T00:00:00-03:00`).toISOString()
}
