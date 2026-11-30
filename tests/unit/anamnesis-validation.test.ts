import { describe, expect, it } from 'vitest'
import { activitySchema, goalsSchema, healthSchema, personalSchema } from '@/validations/anamnesis'

describe('validação da anamnese', () => {
  it('aceita dados pessoais válidos e converte números', () => {
    const r = personalSchema.parse({ fullName: 'Ana', birthDate: '1990-01-01', sex: 'female', heightCm: '165', weightKg: '70,5'.replace(',', '.'), targetWeightKg: '62' })
    expect(r.heightCm).toBe(165)
    expect(r.weightKg).toBe(70.5)
  })
  it('rejeita altura e peso fora da faixa', () => {
    const r = personalSchema.safeParse({ fullName: 'Ana', birthDate: '1990-01-01', sex: 'female', heightCm: '50', weightKg: '500', targetWeightKg: '60' })
    expect(r.success).toBe(false)
  })
  it('rejeita idade abaixo de 13 anos', () => {
    const y = new Date().getFullYear() - 10
    expect(personalSchema.safeParse({ fullName: 'Ana', birthDate: `${y}-01-01`, sex: 'female', heightCm: '140', weightKg: '35', targetWeightKg: '35' }).success).toBe(false)
  })
  it('objetivo principal precisa estar entre os selecionados', () => {
    expect(goalsSchema.safeParse({ goals: ['fat_loss'], primaryGoal: 'hypertrophy' }).success).toBe(false)
    expect(goalsSchema.safeParse({ goals: ['fat_loss', 'health'], primaryGoal: 'health' }).success).toBe(true)
  })
  it('limita grupos musculares prioritários a 4', () => {
    const r = activitySchema.safeParse({ activityLevel: 'moderate', trainingExperience: 'beginner', trainingDaysPerWeek: '3', trainingMinutes: '60', trainingLocation: 'gym', priorityMuscles: ['chest', 'back', 'legs', 'abs', 'glutes'] })
    expect(r.success).toBe(false)
  })
  it('exige consentimento específico de dados de saúde', () => {
    expect(healthSchema.safeParse({ healthConditions: [], consent: false }).success).toBe(false)
    expect(healthSchema.safeParse({ healthConditions: [], consent: true }).success).toBe(true)
  })
})
