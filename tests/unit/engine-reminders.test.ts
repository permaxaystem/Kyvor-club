import { describe, expect, it } from 'vitest'
import { dueTimes, hydrationSlot, inQuietHours, toMinutes } from '@engine/reminders.ts'

describe('lembretes', () => {
  it('horário de silêncio atravessando a meia-noite', () => {
    expect(inQuietHours(toMinutes('23:30'), '22:00', '07:00')).toBe(true)
    expect(inQuietHours(toMinutes('06:59'), '22:00', '07:00')).toBe(true)
    expect(inQuietHours(toMinutes('07:00'), '22:00', '07:00')).toBe(false)
    expect(inQuietHours(toMinutes('13:00'), '12:00', '14:00')).toBe(true)
    expect(inQuietHours(toMinutes('13:00'), null, null)).toBe(false)
  })
  it('dispara horários dentro da janela de 15 min, sem duplicar', () => {
    expect(dueTimes(['07:30', '12:30'], toMinutes('07:40'), 15)).toEqual(['07:30'])
    expect(dueTimes(['07:30'], toMinutes('07:45'), 15)).toEqual([])
    expect(dueTimes(['07:30'], toMinutes('07:29'), 15)).toEqual([])
  })
  it('slots de água no intervalo configurado', () => {
    expect(hydrationSlot(toMinutes('08:05'), '08:00', '21:00', 90, 15)).toBe('08:00')
    expect(hydrationSlot(toMinutes('09:35'), '08:00', '21:00', 90, 15)).toBe('09:30')
    expect(hydrationSlot(toMinutes('09:00'), '08:00', '21:00', 90, 15)).toBeNull()
    expect(hydrationSlot(toMinutes('22:00'), '08:00', '21:00', 90, 15)).toBeNull()
  })
})
