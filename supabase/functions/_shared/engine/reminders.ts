/** Regras de agendamento de lembretes (horário de Brasília), puras e testáveis. */

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h ?? 0) * 60 + (m ?? 0)
}

/** Horário de silêncio; suporta intervalos que atravessam a meia-noite (ex.: 22:00–07:00). */
export function inQuietHours(nowMin: number, start: string | null, end: string | null): boolean {
  if (!start || !end) return false
  const s = toMinutes(start)
  const e = toMinutes(end)
  if (s === e) return false
  return s < e ? nowMin >= s && nowMin < e : nowMin >= s || nowMin < e
}

/** Horários configurados que caem na janela (now - windowMin, now]. Retorna o "HH:MM" disparado. */
export function dueTimes(times: string[], nowMin: number, windowMin: number): string[] {
  return times.filter((t) => {
    const m = toMinutes(t)
    const diff = nowMin - m
    return diff >= 0 && diff < windowMin
  })
}

/** Lembrete de água: a cada `interval` minutos entre início e fim. Retorna o "HH:MM" do slot ou null. */
export function hydrationSlot(nowMin: number, start: string, end: string, intervalMin: number, windowMin: number): string | null {
  const s = toMinutes(start)
  const e = toMinutes(end)
  if (nowMin < s || nowMin > e || intervalMin <= 0) return null
  const since = nowMin - s
  const slot = s + Math.floor(since / intervalMin) * intervalMin
  if (nowMin - slot >= windowMin) return null
  return `${String(Math.floor(slot / 60)).padStart(2, '0')}:${String(slot % 60).padStart(2, '0')}`
}

export const REMINDER_COPY: Record<string, { title: string; body: string; url: string }> = {
  meals: { title: 'Hora da refeição', body: 'Confira o seu cardápio e registre o que comer.', url: '/nutrition' },
  hydration: { title: 'Hora de beber água', body: 'Registre um copo e mantenha a meta do dia.', url: '/hydration' },
  workout: { title: 'Hora do treino', body: 'Seu treino de hoje está pronto.', url: '/workouts' },
  cardio: { title: 'Cardio de hoje', body: 'Que tal cumprir o cardio agora?', url: '/workouts' },
  checklist: { title: 'Checklist do dia', body: 'Marque as tarefas concluídas e mantenha a sequência.', url: '/routine' },
  weigh_in: { title: 'Registro de peso', body: 'Pese-se nas mesmas condições e registre na Evolução.', url: '/evolution' },
  weekly_review: { title: 'Revisão semanal', body: 'Veja seu relatório da semana.', url: '/evolution' },
}

/** Mapeia a chave de preferência para o tipo da tabela notifications. */
export const KIND_BY_PREF: Record<string, string> = {
  meals: 'meal', hydration: 'hydration', workout: 'workout', cardio: 'cardio', checklist: 'checklist', weigh_in: 'weigh_in', weekly_review: 'weekly_review',
}
