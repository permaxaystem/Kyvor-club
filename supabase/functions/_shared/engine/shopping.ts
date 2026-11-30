/** Lista de compras: agrupa ingredientes do cardápio por nome normalizado. */
export interface ShoppingSource {
  name: string
  quantity_g: number
  quantity_units?: number | null
  unit_label?: string | null
  category?: string | null
}

export interface ShoppingItem {
  name: string
  totalG: number
  units: number | null
  unitLabel: string | null
  category: string
  occurrences: number
}

export function normalizeFoodName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
}

export function buildShoppingList(items: ShoppingSource[]): ShoppingItem[] {
  const map = new Map<string, ShoppingItem>()
  for (const it of items) {
    const key = normalizeFoodName(it.name)
    const cur = map.get(key)
    if (cur) {
      cur.totalG += Number(it.quantity_g)
      cur.occurrences++
      if (it.quantity_units != null && cur.units != null && (it.unit_label ?? null) === cur.unitLabel) cur.units += Number(it.quantity_units)
      else if (it.quantity_units != null && cur.unitLabel !== (it.unit_label ?? null)) cur.units = null
    } else {
      map.set(key, {
        name: it.name.trim(),
        totalG: Number(it.quantity_g),
        units: it.quantity_units != null ? Number(it.quantity_units) : null,
        unitLabel: it.unit_label ?? null,
        category: it.category ?? 'Outros',
        occurrences: 1,
      })
    }
  }
  return [...map.values()]
    .map((i) => ({ ...i, totalG: Math.round(i.totalG), units: i.units != null ? Math.round(i.units * 10) / 10 : null }))
    .sort((a, b) => a.category.localeCompare(b.category, 'pt-BR') || a.name.localeCompare(b.name, 'pt-BR'))
}
