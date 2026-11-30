import { describe, expect, it } from 'vitest'
import { parseValues, toRaw, type FieldDef } from '@/components/admin/entityForm'

const fields: FieldDef[] = [
  { name: 'name', label: 'Nome', type: 'text', required: true },
  { name: 'price_cents', label: 'Preço', type: 'money', required: true },
  { name: 'trial_days', label: 'Teste', type: 'number', min: 0, max: 60 },
  { name: 'benefits', label: 'Benefícios', type: 'tags' },
  { name: 'plan_ids', label: 'Planos', type: 'multiselect' },
  { name: 'is_active', label: 'Ativo', type: 'checkbox' },
  { name: 'valid_until', label: 'Até', type: 'datetime' },
]

describe('formulário do painel', () => {
  it('converte reais para centavos, listas e números', () => {
    const { values, errors } = parseValues(fields, { name: ' Mensal ', price_cents: '1.299,90', trial_days: '7', benefits: 'Cardápio\nTreino, Assistente', plan_ids: ['a'], is_active: true, valid_until: '' })
    expect(errors).toEqual({})
    expect(values).toEqual({ name: 'Mensal', price_cents: 129990, trial_days: 7, benefits: ['Cardápio', 'Treino', 'Assistente'], plan_ids: ['a'], is_active: true, valid_until: null })
  })
  it('valida obrigatórios, faixas e valores', () => {
    const { errors } = parseValues(fields, { name: '', price_cents: '-5', trial_days: '90', benefits: '', plan_ids: [], is_active: false, valid_until: '' })
    expect(Object.keys(errors).sort()).toEqual(['name', 'price_cents', 'trial_days'])
  })
  it('ida e volta preserva os valores do banco', () => {
    const raw = toRaw(fields, { name: 'Anual', price_cents: 47880, trial_days: 0, benefits: ['A', 'B'], plan_ids: [], is_active: false, valid_until: null })
    expect(raw.price_cents).toBe('478,80')
    expect(parseValues(fields, raw).values).toMatchObject({ price_cents: 47880, benefits: ['A', 'B'], trial_days: 0 })
  })
})
