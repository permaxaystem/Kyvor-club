import type { MacroTotals } from './MacroSummary'

export function sumMacros(rows: { kcal: number; protein_g: number; carbs_g: number; fat_g: number }[]): MacroTotals {
  return rows.reduce<MacroTotals>(
    (acc, r) => ({
      kcal: acc.kcal + Number(r.kcal),
      protein_g: acc.protein_g + Number(r.protein_g),
      carbs_g: acc.carbs_g + Number(r.carbs_g),
      fat_g: acc.fat_g + Number(r.fat_g),
    }),
    { kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0 },
  )
}

export function errorMessage(err: unknown, fallback = 'Tente novamente em instantes.'): string {
  return err instanceof Error && err.message ? err.message : fallback
}
