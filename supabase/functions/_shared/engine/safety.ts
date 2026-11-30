import type { Goal, HealthInput } from './types.ts'

/**
 * Triagem de segurança. Identifica situações que exigem acompanhamento
 * profissional ANTES de recomendações personalizadas restritivas.
 *  - ok: pode receber plano personalizado com déficit/superávit.
 *  - caution: plano permitido, com avisos e déficit reduzido.
 *  - restricted: sem déficit calórico (manutenção) e recomendação de avaliação profissional.
 */
export type SafetyLevel = 'ok' | 'caution' | 'restricted'

export interface SafetyResult {
  level: SafetyLevel
  requiresProfessionalReview: boolean
  reasons: string[]
  allowCaloricDeficit: boolean
}

export const LOSS_GOALS: readonly Goal[] = ['weight_loss', 'fat_loss', 'visceral_fat_reduction', 'definition']

/** Condições que exigem avaliação clínica individualizada antes de dietas restritivas. */
export const CLINICAL_CONDITIONS: Record<string, string> = {
  diabetes_insulin: 'Diabetes com uso de insulina ou hipoglicemiantes',
  diabetes: 'Diabetes',
  kidney_disease: 'Doença renal',
  liver_disease: 'Doença hepática',
  heart_disease: 'Doença cardiovascular',
  hypertension: 'Hipertensão arterial',
  eating_disorder: 'Histórico de transtorno alimentar',
  thyroid: 'Alteração de tireoide',
  gastrointestinal: 'Doença gastrointestinal (ex.: doença inflamatória intestinal)',
  bariatric_surgery: 'Cirurgia bariátrica',
  cancer: 'Câncer em tratamento',
  other: 'Outra condição de saúde relevante',
}

/** Condições que, além da revisão, bloqueiam déficit calórico automático. */
const RESTRICTING = new Set(['diabetes_insulin', 'kidney_disease', 'liver_disease', 'heart_disease', 'eating_disorder', 'bariatric_surgery', 'cancer'])

export function ageFrom(birthDate: string, today = new Date()): number {
  const b = new Date(`${birthDate}T12:00:00Z`)
  let age = today.getUTCFullYear() - b.getUTCFullYear()
  const m = today.getUTCMonth() - b.getUTCMonth()
  if (m < 0 || (m === 0 && today.getUTCDate() < b.getUTCDate())) age--
  return age
}

export function bmi(weightKg: number, heightCm: number): number {
  const h = heightCm / 100
  return weightKg / (h * h)
}

export function screenSafety(input: HealthInput, today = new Date()): SafetyResult {
  const reasons: string[] = []
  let restricted = false
  let caution = false

  const age = ageFrom(input.birthDate, today)
  if (age < 18) {
    restricted = true
    reasons.push('Menor de 18 anos: planos alimentares restritivos não são gerados; procure acompanhamento profissional.')
  }
  if (age >= 65) {
    caution = true
    reasons.push('Idade a partir de 65 anos: recomendamos acompanhamento médico e nutricional.')
  }
  if (input.pregnant) {
    restricted = true
    reasons.push('Gestação: necessidades nutricionais exigem acompanhamento pré-natal individualizado.')
  }
  if (input.breastfeeding) {
    restricted = true
    reasons.push('Amamentação: déficit calórico pode afetar a lactação; procure acompanhamento profissional.')
  }

  const b = bmi(input.weightKg, input.heightCm)
  if (b < 18.5) {
    if (LOSS_GOALS.includes(input.primaryGoal)) {
      restricted = true
      reasons.push('IMC abaixo de 18,5 com objetivo de emagrecimento: não geramos déficit calórico.')
    } else {
      caution = true
      reasons.push('IMC abaixo de 18,5: recomendamos avaliação profissional.')
    }
  }
  if (b >= 40) {
    caution = true
    reasons.push('IMC a partir de 40: recomendamos acompanhamento médico e nutricional.')
  }
  if (input.targetWeightKg && bmi(input.targetWeightKg, input.heightCm) < 18.5) {
    caution = true
    reasons.push('O peso desejado corresponde a um IMC abaixo de 18,5. Revise a meta com um profissional.')
  }

  for (const c of input.healthConditions ?? []) {
    const label = CLINICAL_CONDITIONS[c] ?? c
    if (RESTRICTING.has(c)) {
      restricted = true
      reasons.push(`${label}: requer avaliação clínica antes de qualquer restrição alimentar.`)
    } else {
      caution = true
      reasons.push(`${label}: recomendamos validar o plano com seu médico ou nutricionista.`)
    }
  }
  if (input.medications && input.medications.trim().length > 0) {
    caution = true
    reasons.push('Uso de medicamentos: confirme com seu médico se há interações com alimentação ou exercícios.')
  }

  const level: SafetyLevel = restricted ? 'restricted' : caution ? 'caution' : 'ok'
  return {
    level,
    requiresProfessionalReview: restricted || (caution && (input.healthConditions?.length ?? 0) > 0),
    reasons,
    allowCaloricDeficit: !restricted,
  }
}
