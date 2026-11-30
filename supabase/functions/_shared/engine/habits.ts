/** Indicadores de rotina: sequência de dias e índice de consistência. */

/** Dias consecutivos (até hoje ou ontem) com ao menos `minRatio` das tarefas concluídas. */
export function currentStreak(daily: { date: string; ratio: number }[], today: string, minRatio = 0.6): number {
  const byDate = new Map(daily.map((d) => [d.date, d.ratio]))
  let streak = 0
  const d = new Date(`${today}T12:00:00Z`)
  // Hoje ainda em andamento: se não atingiu, começa a contar de ontem.
  if ((byDate.get(today) ?? 0) < minRatio) d.setUTCDate(d.getUTCDate() - 1)
  for (;;) {
    const key = d.toISOString().slice(0, 10)
    if ((byDate.get(key) ?? 0) >= minRatio) {
      streak++
      d.setUTCDate(d.getUTCDate() - 1)
    } else break
  }
  return streak
}

/** Média de conclusão nos últimos N dias (0–100). Dias sem registro contam como 0. */
export function consistencyIndex(daily: { date: string; ratio: number }[], today: string, days = 7): number {
  const byDate = new Map(daily.map((d) => [d.date, d.ratio]))
  let sum = 0
  const d = new Date(`${today}T12:00:00Z`)
  for (let i = 0; i < days; i++) {
    sum += Math.min(1, byDate.get(d.toISOString().slice(0, 10)) ?? 0)
    d.setUTCDate(d.getUTCDate() - 1)
  }
  return Math.round((sum / days) * 100)
}
