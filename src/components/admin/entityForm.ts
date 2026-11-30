/** Conversão entre valores do banco e campos de formulário do painel. */
export type FieldType = 'text' | 'number' | 'money' | 'textarea' | 'select' | 'multiselect' | 'checkbox' | 'datetime' | 'tags'
export interface FieldDef {
  name: string
  label: string
  type: FieldType
  required?: boolean
  options?: { value: string; label: string }[]
  hint?: string
  min?: number
  max?: number
  step?: number
  placeholder?: string
}

export type Raw = Record<string, string | boolean | string[]>

export function toRaw(fields: FieldDef[], initial: Record<string, unknown>): Raw {
  const r: Raw = {}
  for (const f of fields) {
    const v = initial[f.name]
    if (f.type === 'checkbox') r[f.name] = Boolean(v)
    else if (f.type === 'multiselect') r[f.name] = Array.isArray(v) ? (v as string[]) : []
    else if (f.type === 'tags') r[f.name] = Array.isArray(v) ? (v as string[]).join('\n') : ''
    else if (f.type === 'money') r[f.name] = v != null && v !== '' ? (Number(v) / 100).toFixed(2).replace('.', ',') : ''
    else if (f.type === 'datetime') r[f.name] = v ? new Date(String(v)).toISOString().slice(0, 16) : ''
    else r[f.name] = v != null ? String(v) : ''
  }
  return r
}

export function parseValues(fields: FieldDef[], raw: Raw): { values: Record<string, unknown>; errors: Record<string, string> } {
  const values: Record<string, unknown> = {}
  const errors: Record<string, string> = {}
  for (const f of fields) {
    const v = raw[f.name]
    const empty = v === '' || v == null || (Array.isArray(v) && v.length === 0)
    if (f.required && empty && f.type !== 'checkbox') {
      errors[f.name] = 'Obrigatório'
      continue
    }
    switch (f.type) {
      case 'checkbox':
        values[f.name] = Boolean(v)
        break
      case 'multiselect':
        values[f.name] = v as string[]
        break
      case 'tags':
        values[f.name] = String(v).split(/\n|,/).map((s) => s.trim()).filter(Boolean)
        break
      case 'number': {
        if (empty) values[f.name] = null
        else {
          const n = Number(String(v).replace(',', '.'))
          if (!Number.isFinite(n) || (f.min != null && n < f.min) || (f.max != null && n > f.max)) errors[f.name] = `Valor entre ${f.min ?? '−∞'} e ${f.max ?? '∞'}`
          else values[f.name] = n
        }
        break
      }
      case 'money': {
        if (empty) values[f.name] = null
        else {
          const n = Number(String(v).replace(/\./g, '').replace(',', '.'))
          if (!Number.isFinite(n) || n <= 0) errors[f.name] = 'Valor inválido'
          else values[f.name] = Math.round(n * 100)
        }
        break
      }
      case 'datetime':
        values[f.name] = empty ? null : new Date(String(v)).toISOString()
        break
      default:
        values[f.name] = empty ? null : String(v).trim()
    }
  }
  return { values, errors }
}

