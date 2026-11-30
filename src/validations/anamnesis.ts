import { z } from 'zod'

const optionalText = (max: number) => z.string().trim().max(max, `Máximo de ${max} caracteres`).optional().or(z.literal(''))
const time = z.string().regex(/^\d{2}:\d{2}$/, 'Horário inválido')

export const personalSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Informe seu nome').max(120),
    birthDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe sua data de nascimento')
      .refine((d) => {
        const date = new Date(`${d}T12:00:00Z`)
        const age = (Date.now() - date.getTime()) / (365.25 * 24 * 3600 * 1000)
        return age >= 13 && age <= 100
      }, 'Idade deve estar entre 13 e 100 anos'),
    sex: z.enum(['female', 'male'], 'Selecione o sexo biológico'),
    heightCm: z.coerce.number<string>().min(100, 'Altura entre 100 e 250 cm').max(250, 'Altura entre 100 e 250 cm'),
    weightKg: z.coerce.number<string>().min(25, 'Peso entre 25 e 350 kg').max(350, 'Peso entre 25 e 350 kg'),
    targetWeightKg: z.coerce.number<string>().min(25, 'Peso entre 25 e 350 kg').max(350, 'Peso entre 25 e 350 kg'),
  })

export const routineSchema = z.object({
  profession: optionalText(120),
  workRoutine: optionalText(500),
  wakeTime: time,
  sleepTime: time,
})

export const activitySchema = z.object({
  activityLevel: z.enum(['sedentary', 'light', 'moderate', 'very_active', 'extra_active'], 'Selecione seu nível de atividade'),
  trainingExperience: z.enum(['beginner', 'intermediate', 'advanced'], 'Selecione sua experiência'),
  trainingDaysPerWeek: z.coerce.number<string>().int().min(1, 'Entre 1 e 7 dias').max(7, 'Entre 1 e 7 dias'),
  trainingMinutes: z.coerce.number<string>().int().min(15, 'Entre 15 e 180 minutos').max(180, 'Entre 15 e 180 minutos'),
  trainingLocation: z.enum(['gym', 'home', 'outdoor'], 'Selecione onde vai treinar'),
  equipment: z.array(z.string()).default([]),
  priorityMuscles: z.array(z.string()).max(4, 'Escolha até 4 grupos').default([]),
  physicalLimitations: optionalText(1000),
})

export const goalsSchema = z
  .object({
    goals: z.array(z.string()).min(1, 'Selecione ao menos um objetivo').max(4, 'Selecione até 4 objetivos'),
    primaryGoal: z.string().min(1, 'Defina o objetivo principal'),
  })
  .refine((d) => d.goals.includes(d.primaryGoal), { message: 'O objetivo principal precisa estar entre os selecionados', path: ['primaryGoal'] })

export const foodSchema = z.object({
  mealsPerDay: z.coerce.number<string>().int().min(3, 'Entre 3 e 6 refeições').max(6, 'Entre 3 e 6 refeições'),
  mealTimes: z.record(z.string(), z.string()).default({}),
  favoriteFoods: z.array(z.string().max(60)).max(40).default([]),
  dislikedFoods: z.array(z.string().max(60)).max(40).default([]),
  prepPreference: z.enum(['quick', 'elaborate', 'mixed'], 'Selecione uma opção'),
  budget: z.enum(['low', 'medium', 'high'], 'Selecione uma opção'),
  eatingOutFrequency: z.enum(['never', 'rarely', 'weekly', 'often', 'daily'], 'Selecione uma opção'),
  difficulties: optionalText(1000),
})

export const restrictionsSchema = z.object({
  allergies: z.array(z.string().max(60)).max(30).default([]),
  intolerances: z.array(z.string().max(60)).max(30).default([]),
  avoid: z.array(z.string().max(60)).max(30).default([]),
  diets: z.array(z.string().max(60)).max(10).default([]),
})

export const healthSchema = z.object({
  healthConditions: z.array(z.string()).default([]),
  healthNotes: optionalText(1000),
  medications: optionalText(1000),
  professionalFollowup: optionalText(500),
  pregnant: z.boolean().default(false),
  breastfeeding: z.boolean().default(false),
  hydrationRestriction: z.boolean().default(false),
  consent: z.literal(true, 'O consentimento é necessário para personalizar seu plano'),
})

export type PersonalInput = z.input<typeof personalSchema>
export type HealthInputForm = z.infer<typeof healthSchema>
