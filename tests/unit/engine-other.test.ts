import { describe, expect, it } from 'vitest'
import { buildShoppingList } from '@engine/shopping.ts'
import { dominantNutrient, equivalentGrams } from '@engine/substitution.ts'
import { consistencyIndex, currentStreak } from '@engine/habits.ts'
import { overtrainingSignals, parseRepRange, suggestProgression } from '@engine/training.ts'

describe('lista de compras', () => {
  it('agrupa ingredientes iguais ignorando acentos e caixa', () => {
    const list = buildShoppingList([
      { name: 'Feijão carioca', quantity_g: 100, category: 'Leguminosas' },
      { name: 'feijao carioca ', quantity_g: 80, category: 'Leguminosas' },
      { name: 'Ovo', quantity_g: 100, quantity_units: 2, unit_label: 'unidade', category: 'Proteínas' },
      { name: 'ovo', quantity_g: 50, quantity_units: 1, unit_label: 'unidade', category: 'Proteínas' },
    ])
    expect(list).toHaveLength(2)
    expect(list.find((i) => i.name === 'Feijão carioca')?.totalG).toBe(180)
    expect(list.find((i) => i.name === 'Ovo')).toMatchObject({ totalG: 150, units: 3 })
  })
})

describe('substituição equivalente', () => {
  const frango = { kcal: 159, protein_g: 32, carbs_g: 0, fat_g: 2.5 }
  const tilapia = { kcal: 128, protein_g: 26, carbs_g: 0, fat_g: 2.7 }
  const arroz = { kcal: 128, protein_g: 2.5, carbs_g: 28, fat_g: 0.2 }
  const batata = { kcal: 52, protein_g: 1.2, carbs_g: 11.9, fat_g: 0 }

  it('equivale proteína para fontes proteicas', () => {
    expect(dominantNutrient(frango)).toBe('protein')
    expect(equivalentGrams(frango, 100, tilapia)).toBe(125)
  })
  it('equivale calorias para carboidratos', () => {
    expect(dominantNutrient(arroz)).toBe('kcal')
    expect(equivalentGrams(arroz, 100, batata)).toBe(245)
  })
  it('recusa substituto sem o nutriente', () => {
    expect(equivalentGrams(frango, 100, { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 })).toBeNull()
  })
})

describe('hábitos', () => {
  const days = [
    { date: '2026-11-30', ratio: 0.2 },
    { date: '2026-11-29', ratio: 1 },
    { date: '2026-11-28', ratio: 0.7 },
    { date: '2026-11-27', ratio: 0.3 },
  ]
  it('conta a sequência a partir de ontem se hoje ainda não bateu a meta', () => {
    expect(currentStreak(days, '2026-11-30')).toBe(2)
  })
  it('calcula consistência dos últimos 7 dias', () => {
    expect(consistencyIndex(days, '2026-11-30')).toBe(Math.round(((0.2 + 1 + 0.7 + 0.3) / 7) * 100))
  })
})

describe('treino', () => {
  it('interpreta faixas de repetição', () => {
    expect(parseRepRange('8-12')).toEqual({ min: 8, max: 12 })
    expect(parseRepRange('10')).toEqual({ min: 10, max: 10 })
    expect(parseRepRange('até a falha')).toBeNull()
  })
  it('sugere aumento quando completa o topo da faixa', () => {
    const s = suggestProgression(
      [1, 2, 3].map((n) => ({ performedOn: '2026-11-28', setNumber: n, reps: 12, loadKg: 40, rpe: 8, completed: true })),
      '8-12',
    )
    expect(s).toMatchObject({ action: 'increase', nextLoadKg: 41 })
  })
  it('mantém quando ainda não completou', () => {
    const s = suggestProgression([{ performedOn: 'x', setNumber: 1, reps: 9, loadKg: 40, rpe: 8, completed: true }], '8-12')
    expect(s.action).toBe('maintain')
  })
  it('detecta 7 dias seguidos de treino', () => {
    const logs = Array.from({ length: 7 }, (_, i) => ({
      exerciseId: 'e', performedOn: `2026-11-${String(30 - i).padStart(2, '0')}`, setNumber: 1, reps: 10, loadKg: 20, completed: true,
    }))
    expect(overtrainingSignals(logs, '2026-11-30').some((s) => s.includes('Sete dias'))).toBe(true)
  })
})
