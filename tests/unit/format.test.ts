import { describe, expect, it } from 'vitest'
import { formatCurrencyBRL, formatKcal, formatVolume, greeting, percent } from '@/utils/format'

describe('format', () => {
  it('formata calorias arredondando', () => {
    expect(formatKcal(1849.6)).toBe('1.850 kcal')
  })

  it('formata volume em ml e litros', () => {
    expect(formatVolume(750)).toBe('750 ml')
    expect(formatVolume(2500)).toBe('2,5 L')
  })

  it('formata moeda em reais a partir de centavos', () => {
    expect(formatCurrencyBRL(4990)).toMatch(/R\$\s?49,90/)
  })

  it('calcula percentual limitado e seguro', () => {
    expect(percent(50, 200)).toBe(25)
    expect(percent(300, 200)).toBe(100)
    expect(percent(-5, 200)).toBe(0)
    expect(percent(10, 0)).toBe(0)
    expect(percent(Number.NaN, 10)).toBe(0)
  })

  it('gera saudação pelo horário de Brasília', () => {
    expect(greeting(new Date('2026-01-10T11:00:00Z'))).toBe('Bom dia') // 08h BRT
    expect(greeting(new Date('2026-01-10T17:00:00Z'))).toBe('Boa tarde') // 14h BRT
    expect(greeting(new Date('2026-01-10T23:30:00Z'))).toBe('Boa noite') // 20h30 BRT
  })
})
