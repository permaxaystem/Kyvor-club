import { z } from 'zod'
import { emailSchema } from './auth'

/** Durações oferecidas no convite cortesia ('0' = sem prazo). */
export const COURTESY_DURATIONS = [
  { value: '1', label: '1 mês' },
  { value: '3', label: '3 meses' },
  { value: '6', label: '6 meses' },
  { value: '12', label: '12 meses' },
  { value: '0', label: 'Sem prazo (até revogar)' },
] as const

export const courtesyInviteSchema = z.object({
  fullName: z.string().trim().max(120, 'Nome muito longo').optional(),
  email: emailSchema,
  planId: z.string().min(1, 'Escolha o plano'),
  duration: z.enum(['1', '3', '6', '12', '0'], 'Escolha a duração'),
})
export type CourtesyInviteForm = z.infer<typeof courtesyInviteSchema>

export const durationToMonths = (d: CourtesyInviteForm['duration']) => (d === '0' ? null : Number(d))
