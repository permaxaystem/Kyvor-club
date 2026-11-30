/**
 * Substituição com equivalência nutricional: calcula a quantidade do novo
 * alimento que reproduz o nutriente principal do original.
 *  - fontes de proteína (proteína ≥ 40% das kcal): equivale proteína;
 *  - demais: equivale calorias.
 */
export interface FoodPer100 {
  kcal: number
  protein_g: number
  carbs_g: number
  fat_g: number
  reference_amount_g?: number
}

export function dominantNutrient(f: FoodPer100): 'protein' | 'kcal' {
  return f.kcal > 0 && (f.protein_g * 4) / f.kcal >= 0.4 ? 'protein' : 'kcal'
}

export function equivalentGrams(original: FoodPer100, originalGrams: number, substitute: FoodPer100): number | null {
  const ref = (f: FoodPer100) => f.reference_amount_g ?? 100
  const key = dominantNutrient(original)
  const target = key === 'protein' ? (original.protein_g / ref(original)) * originalGrams : (original.kcal / ref(original)) * originalGrams
  const perG = key === 'protein' ? substitute.protein_g / ref(substitute) : substitute.kcal / ref(substitute)
  if (perG <= 0) return null
  const grams = target / perG
  if (!Number.isFinite(grams) || grams > 2000) return null
  return Math.round(grams / 5) * 5 || 5
}
