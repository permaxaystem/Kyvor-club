/**
 * Progressão de carga (dupla progressão) e sinais de excesso de treinamento.
 * Regras conservadoras e explicáveis; a IA só redige a explicação.
 */
export interface SetLog {
  performedOn: string
  setNumber: number
  reps: number | null
  loadKg: number | null
  rpe?: number | null
  completed: boolean
}

export function parseRepRange(reps: string): { min: number; max: number } | null {
  const m = reps.match(/^(\d+)\s*(?:-|a|–)\s*(\d+)$/)
  if (m) return { min: Number(m[1]), max: Number(m[2]) }
  const n = reps.match(/^(\d+)$/)
  return n ? { min: Number(n[1]), max: Number(n[1]) } : null
}

export interface ProgressionSuggestion {
  action: 'increase' | 'maintain' | 'reduce' | 'no_data'
  nextLoadKg: number | null
  reason: string
}

/** Analisa a última sessão de um exercício e sugere a carga da próxima. */
export function suggestProgression(lastSession: SetLog[], repsTarget: string, lowerBody = false): ProgressionSuggestion {
  const range = parseRepRange(repsTarget)
  const sets = lastSession.filter((s) => s.loadKg != null && s.reps != null)
  if (!range || sets.length === 0) return { action: 'no_data', nextLoadKg: null, reason: 'Registre cargas e repetições para receber sugestões.' }
  const load = Math.max(...sets.map((s) => s.loadKg!))
  const top = sets.filter((s) => s.loadKg === load)
  const avgRpe = top.filter((s) => s.rpe != null).reduce((a, s, _, arr) => a + s.rpe! / arr.length, 0)
  const allTop = top.every((s) => s.completed && s.reps! >= range.max)
  const anyBelowMin = top.some((s) => !s.completed || s.reps! < range.min)

  if (allTop && (avgRpe === 0 || avgRpe <= 8.5)) {
    const step = Math.max(lowerBody ? 2.5 : 1, Math.round(load * 0.025 * 2) / 2)
    return { action: 'increase', nextLoadKg: load + step, reason: `Você completou ${range.max} repetições em todas as séries. Aumente ${step} kg.` }
  }
  if (anyBelowMin && avgRpe >= 9.5) {
    const next = Math.round(load * 0.9 * 2) / 2
    return { action: 'reduce', nextLoadKg: next, reason: 'Repetições abaixo do mínimo com esforço máximo. Reduza ~10% e reconstrua.' }
  }
  return { action: 'maintain', nextLoadKg: load, reason: 'Mantenha a carga até completar o topo da faixa de repetições em todas as séries.' }
}

/**
 * Sinais de excesso de treinamento a partir do histórico:
 *  - esforço percebido médio ≥ 9 nos últimos 14 dias;
 *  - queda de desempenho (volume) em 3 sessões consecutivas do mesmo exercício;
 *  - treino em 7 dias seguidos.
 */
export function overtrainingSignals(
  logs: (SetLog & { exerciseId: string })[],
  today: string,
): string[] {
  const signals: string[] = []
  const cutoff = new Date(`${today}T12:00:00Z`)
  cutoff.setUTCDate(cutoff.getUTCDate() - 14)
  const recent = logs.filter((l) => new Date(`${l.performedOn}T12:00:00Z`) >= cutoff)
  const rpes = recent.map((l) => l.rpe).filter((r): r is number => r != null)
  if (rpes.length >= 6 && rpes.reduce((a, b) => a + b, 0) / rpes.length >= 9) {
    signals.push('Esforço percebido muito alto nas últimas duas semanas. Considere uma semana de descarga.')
  }

  const byEx = new Map<string, Map<string, number>>()
  for (const l of logs) {
    if (l.loadKg == null || l.reps == null) continue
    const m = byEx.get(l.exerciseId) ?? new Map<string, number>()
    m.set(l.performedOn, (m.get(l.performedOn) ?? 0) + l.loadKg * l.reps)
    byEx.set(l.exerciseId, m)
  }
  for (const m of byEx.values()) {
    const vols = [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, v]) => v).slice(-4)
    if (vols.length === 4 && vols[1]! < vols[0]! && vols[2]! < vols[1]! && vols[3]! < vols[2]!) {
      signals.push('Queda de desempenho em sessões consecutivas. Priorize sono, alimentação e recuperação.')
      break
    }
  }

  const days = new Set(recent.map((l) => l.performedOn))
  const d = new Date(`${today}T12:00:00Z`)
  let consecutive = 0
  for (let i = 0; i < 7; i++) {
    if (days.has(d.toISOString().slice(0, 10))) consecutive++
    else break
    d.setUTCDate(d.getUTCDate() - 1)
  }
  if (consecutive >= 7) signals.push('Sete dias seguidos de treino. Inclua ao menos um dia de descanso por semana.')
  return signals
}

export type TrainingLevel = 'beginner' | 'intermediate' | 'advanced'
export type TrainingLocation = 'gym' | 'home' | 'outdoor'
export interface LibraryExercise {
  id: string
  name: string
  muscle_group: string
  secondary_muscles: string[]
  equipment: string[]
  locations: TrainingLocation[]
  difficulty: TrainingLevel
}

const LEVEL_RANK: Record<TrainingLevel, number> = { beginner: 0, intermediate: 1, advanced: 2 }

/**
 * Exercícios compatíveis com o perfil: local de treino, nível (não acima da experiência)
 * e, fora da academia, somente com equipamentos que o usuário declarou ter.
 */
export function compatibleExercises<E extends LibraryExercise>(all: E[], p: { location: TrainingLocation; level: TrainingLevel; equipment: string[] }): E[] {
  const owned = new Set(p.equipment.map((e) => e.toLowerCase()))
  return all.filter((ex) => {
    if (!ex.locations.includes(p.location)) return false
    if (LEVEL_RANK[ex.difficulty] > LEVEL_RANK[p.level]) return false
    if (p.location !== 'gym' && ex.equipment.some((e) => !owned.has(e.toLowerCase()))) return false
    return true
  })
}

/** Exercícios de membros inferiores progridem em saltos maiores de carga. */
export function isLowerBody(muscle: string): boolean {
  return muscle === 'legs' || muscle === 'glutes'
}
