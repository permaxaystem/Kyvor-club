import { useEffect, useState, type ReactNode } from 'react'
import { Controller, useForm, type FieldValues, type Resolver } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react'
import { Button, Card, Checkbox, FullPageSpinner, Input, Select, Textarea } from '@/components/ui'
import { ChipSelect, OptionCards } from '@/components/forms/ChipSelect'
import { StepIndicator } from '@/components/onboarding/StepIndicator'
import { useAuth } from '@/contexts/AuthContext'
import { useToast } from '@/contexts/ToastContext'
import {
  completeOnboarding,
  giveHealthConsent,
  loadAnamnesis,
  saveFoodPreferences,
  saveHealth,
  saveOnboardingStep,
  saveRestrictions,
  type AnamnesisData,
} from '@/services/anamnesis'
import { updateProfileName } from '@/services/account'
import {
  activitySchema,
  foodSchema,
  goalsSchema,
  healthSchema,
  personalSchema,
  restrictionsSchema,
  routineSchema,
} from '@/validations/anamnesis'
import {
  activityLabels,
  COMMON_ALLERGENS,
  COMMON_INTOLERANCES,
  DIET_STYLES,
  EQUIPMENT_OPTIONS,
  experienceLabels,
  FOOD_CATEGORIES,
  goalLabels,
  locationLabels,
  mealLabels,
  muscleLabels,
} from '@/lib/labels'
import { CLINICAL_CONDITIONS } from '@engine/safety.ts'
import { formatKcal } from '@/utils/format'
import type { NutritionTargetsRow, RestrictionKind } from '@/types/domain'
import { EdgeFunctionError } from '@/services/edgeFunctions'

const STEPS = ['Dados pessoais', 'Rotina', 'Atividade física', 'Objetivos', 'Alimentação', 'Restrições', 'Saúde e segurança', 'Seu plano']

const toOptions = (rec: Record<string, string>) => Object.entries(rec).map(([value, label]) => ({ value, label }))

function StepForm<T extends FieldValues>({
  title,
  description,
  onBack,
  submitting,
  children,
  onSubmit,
  submitLabel = 'Continuar',
}: {
  title: string
  description?: string
  onBack?: () => void
  submitting: boolean
  children: ReactNode
  onSubmit: (e?: React.BaseSyntheticEvent) => Promise<void>
  submitLabel?: string
  _t?: T
}) {
  return (
    <Card className="p-5 sm:p-7">
      <h1 className="text-xl font-bold sm:text-2xl">{title}</h1>
      {description && <p className="mt-1 text-sm text-ash">{description}</p>}
      <form onSubmit={onSubmit} noValidate className="mt-6 flex flex-col gap-5">
        {children}
        <div className="mt-2 flex gap-3">
          {onBack && (
            <Button type="button" variant="outline" onClick={onBack} className="flex-1">
              Voltar
            </Button>
          )}
          <Button type="submit" loading={submitting} className="flex-1">
            {submitLabel}
          </Button>
        </div>
      </form>
    </Card>
  )
}

function useStepForm<T extends FieldValues>(schema: Parameters<typeof zodResolver>[0], defaultValues: { [K in keyof T]?: unknown }) {
  return useForm<T>({ resolver: zodResolver(schema) as unknown as Resolver<T>, defaultValues: defaultValues as never })
}

export default function OnboardingPage() {
  const { user, profile, refreshProfile } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const editing = params.get('edit') === '1'
  const [data, setData] = useState<AnamnesisData | null>(null)
  const [step, setStep] = useState(0)
  const [targets, setTargets] = useState<NutritionTargetsRow | null>(null)
  const [finishing, setFinishing] = useState(false)
  const [finishError, setFinishError] = useState<string | null>(null)

  useEffect(() => {
    if (!user) return
    loadAnamnesis(user.id)
      .then(setData)
      .catch(() => toast.error('Não foi possível carregar seus dados', 'Recarregue a página.'))
  }, [user, toast])

  if (!user || !data) return <FullPageSpinner label="Carregando anamnese…" />

  const uid = user.id
  const h = data.health ?? {}
  const f = data.food ?? {}
  const byKind = (k: RestrictionKind) => data.restrictions.filter((r) => r.kind === k).map((r) => r.item)

  const go = async (next: number) => {
    setStep(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    if (next < STEPS.length - 1) await saveOnboardingStep(uid, next).catch(() => undefined)
  }

  const guard = async (fn: () => Promise<void>, next: number) => {
    try {
      await fn()
      const fresh = await loadAnamnesis(uid)
      setData(fresh)
      await go(next)
    } catch {
      toast.error('Não foi possível salvar', 'Verifique sua conexão e tente novamente.')
    }
  }

  const finish = async () => {
    setFinishing(true)
    setFinishError(null)
    try {
      const t = await completeOnboarding()
      setTargets(t)
      await refreshProfile()
    } catch (err) {
      setFinishError(err instanceof EdgeFunctionError ? err.message : 'Não foi possível calcular seu plano. Tente novamente.')
    } finally {
      setFinishing(false)
    }
  }

  return (
    <div className="mx-auto w-full max-w-xl">
      <StepIndicator steps={STEPS} current={step} />
      {editing && profile?.onboardingCompleted && step === 0 && (
        <p className="mb-4 rounded-xl bg-info/10 px-3 py-2 text-xs text-info">
          Você está editando sua anamnese. Ao concluir, suas metas serão recalculadas.
        </p>
      )}
      {step === 0 && (
        <PersonalStep
          defaults={{
            fullName: profile?.fullName ?? '',
            birthDate: h.birth_date ?? '',
            sex: h.sex ?? undefined,
            heightCm: h.height_cm?.toString() ?? '',
            weightKg: h.current_weight_kg?.toString() ?? '',
            targetWeightKg: h.target_weight_kg?.toString() ?? '',
          }}
          onSubmit={(v) =>
            guard(async () => {
              await updateProfileName(uid, v.fullName)
              await saveHealth(uid, {
                birth_date: v.birthDate,
                sex: v.sex,
                height_cm: v.heightCm,
                current_weight_kg: v.weightKg,
                target_weight_kg: v.targetWeightKg,
              })
            }, 1)
          }
        />
      )}
      {step === 1 && (
        <RoutineStep
          defaults={{ profession: h.profession ?? '', workRoutine: h.work_routine ?? '', wakeTime: h.wake_time?.slice(0, 5) ?? '07:00', sleepTime: h.sleep_time?.slice(0, 5) ?? '23:00' }}
          onBack={() => go(0)}
          onSubmit={(v) =>
            guard(() => saveHealth(uid, { profession: v.profession || null, work_routine: v.workRoutine || null, wake_time: v.wakeTime, sleep_time: v.sleepTime }), 2)
          }
        />
      )}
      {step === 2 && (
        <ActivityStep
          defaults={{
            activityLevel: h.activity_level ?? undefined,
            trainingExperience: h.training_experience ?? undefined,
            trainingDaysPerWeek: h.training_days_per_week?.toString() ?? '3',
            trainingMinutes: h.training_minutes?.toString() ?? '60',
            trainingLocation: h.training_location ?? undefined,
            equipment: h.equipment ?? [],
            priorityMuscles: h.priority_muscles ?? [],
            physicalLimitations: h.physical_limitations ?? '',
          }}
          onBack={() => go(1)}
          onSubmit={(v) =>
            guard(
              () =>
                saveHealth(uid, {
                  activity_level: v.activityLevel,
                  training_experience: v.trainingExperience,
                  training_days_per_week: v.trainingDaysPerWeek,
                  training_minutes: v.trainingMinutes,
                  training_location: v.trainingLocation,
                  equipment: v.equipment,
                  priority_muscles: v.priorityMuscles as never,
                  physical_limitations: v.physicalLimitations || null,
                }),
              3,
            )
          }
        />
      )}
      {step === 3 && (
        <GoalsStep
          defaults={{ goals: h.goals ?? [], primaryGoal: h.primary_goal ?? '' }}
          onBack={() => go(2)}
          onSubmit={(v) => guard(() => saveHealth(uid, { goals: v.goals as never, primary_goal: v.primaryGoal as never }), 4)}
        />
      )}
      {step === 4 && (
        <FoodStep
          defaults={{
            mealsPerDay: f.meals_per_day?.toString() ?? '5',
            mealTimes: f.meal_times ?? {},
            favoriteFoods: f.favorite_foods ?? [],
            dislikedFoods: f.disliked_foods ?? [],
            prepPreference: f.prep_preference ?? undefined,
            budget: f.budget ?? undefined,
            eatingOutFrequency: f.eating_out_frequency ?? undefined,
            difficulties: f.difficulties ?? '',
          }}
          onBack={() => go(3)}
          onSubmit={(v) =>
            guard(
              () =>
                saveFoodPreferences(uid, {
                  meals_per_day: v.mealsPerDay,
                  meal_times: v.mealTimes,
                  favorite_foods: v.favoriteFoods,
                  disliked_foods: v.dislikedFoods,
                  prep_preference: v.prepPreference,
                  budget: v.budget,
                  eating_out_frequency: v.eatingOutFrequency,
                  difficulties: v.difficulties || null,
                }),
              5,
            )
          }
        />
      )}
      {step === 5 && (
        <RestrictionsStep
          defaults={{ allergies: byKind('allergy'), intolerances: byKind('intolerance'), avoid: byKind('avoid'), diets: byKind('diet') }}
          onBack={() => go(4)}
          onSubmit={(v) =>
            guard(
              () =>
                saveRestrictions(uid, [
                  ...v.allergies.map((item: string) => ({ kind: 'allergy' as const, item })),
                  ...v.intolerances.map((item: string) => ({ kind: 'intolerance' as const, item })),
                  ...v.avoid.map((item: string) => ({ kind: 'avoid' as const, item })),
                  ...v.diets.map((item: string) => ({ kind: 'diet' as const, item })),
                ]),
              6,
            )
          }
        />
      )}
      {step === 6 && (
        <HealthStep
          showPregnancy={h.sex === 'female'}
          defaults={{
            healthConditions: h.health_conditions ?? [],
            healthNotes: h.health_notes ?? '',
            medications: h.medications ?? '',
            professionalFollowup: h.professional_followup ?? '',
            pregnant: h.pregnant ?? false,
            breastfeeding: h.breastfeeding ?? false,
            hydrationRestriction: h.hydration_restriction ?? false,
            consent: (data.consentAt ? true : undefined) as true,
          }}
          onBack={() => go(5)}
          onSubmit={(v) =>
            guard(async () => {
              await giveHealthConsent(uid, true)
              await saveHealth(uid, {
                health_conditions: v.healthConditions,
                health_notes: v.healthNotes || null,
                medications: v.medications || null,
                professional_followup: v.professionalFollowup || null,
                pregnant: h.sex === 'female' ? v.pregnant : false,
                breastfeeding: h.sex === 'female' ? v.breastfeeding : false,
                hydration_restriction: v.hydrationRestriction,
              })
            }, 7).then(finish)
          }
        />
      )}
      {step === 7 && (
        <ResultStep
          targets={targets}
          finishing={finishing}
          error={finishError}
          onRetry={finish}
          onBack={() => go(6)}
          onDone={() => {
            const plan = sessionStorage.getItem('kyvor.selectedPlan')
            navigate(profile?.subscriptionStatus && ['active', 'trialing', 'grace_period'].includes(profile.subscriptionStatus) ? '/dashboard' : `/subscription${plan ? `?plan=${encodeURIComponent(plan)}` : ''}`, { replace: true })
          }}
        />
      )}
    </div>
  )
}

/* ---------------------------------- Etapas ---------------------------------- */

type StepProps<T> = { defaults: { [K in keyof T]?: unknown }; onSubmit: (v: T) => Promise<void>; onBack?: () => void }

interface PersonalValues { fullName: string; birthDate: string; sex: 'female' | 'male'; heightCm: number; weightKg: number; targetWeightKg: number }
function PersonalStep({ defaults, onSubmit }: StepProps<PersonalValues>) {
  const form = useStepForm<PersonalValues>(personalSchema, defaults)
  const e = form.formState.errors
  return (
    <StepForm title="Vamos nos conhecer" description="Esses dados são a base dos seus cálculos." submitting={form.formState.isSubmitting} onSubmit={form.handleSubmit(onSubmit)}>
      <Input label="Nome" error={e.fullName?.message} {...form.register('fullName')} />
      <Input label="Data de nascimento" type="date" error={e.birthDate?.message} {...form.register('birthDate')} />
      <Controller
        control={form.control}
        name="sex"
        render={({ field }) => (
          <OptionCards
            label="Sexo biológico (usado nas equações de gasto energético)"
            columns={2}
            value={field.value}
            onChange={field.onChange}
            error={e.sex?.message}
            options={[{ value: 'female', label: 'Feminino' }, { value: 'male', label: 'Masculino' }]}
          />
        )}
      />
      <div className="grid grid-cols-3 gap-3">
        <Input label="Altura (cm)" inputMode="decimal" error={e.heightCm?.message} {...form.register('heightCm')} />
        <Input label="Peso atual (kg)" inputMode="decimal" error={e.weightKg?.message} {...form.register('weightKg')} />
        <Input label="Peso desejado (kg)" inputMode="decimal" error={e.targetWeightKg?.message} {...form.register('targetWeightKg')} />
      </div>
    </StepForm>
  )
}

interface RoutineValues { profession?: string; workRoutine?: string; wakeTime: string; sleepTime: string }
function RoutineStep({ defaults, onSubmit, onBack }: StepProps<RoutineValues>) {
  const form = useStepForm<RoutineValues>(routineSchema, defaults)
  const e = form.formState.errors
  return (
    <StepForm title="Sua rotina" description="Ajuda a encaixar refeições, treinos e lembretes no seu dia." onBack={onBack} submitting={form.formState.isSubmitting} onSubmit={form.handleSubmit(onSubmit)}>
      <Input label="Profissão" placeholder="Opcional" error={e.profession?.message} {...form.register('profession')} />
      <Textarea label="Como é sua rotina de trabalho?" placeholder="Ex.: trabalho sentado das 9h às 18h, home office às sextas" error={e.workRoutine?.message} {...form.register('workRoutine')} />
      <div className="grid grid-cols-2 gap-3">
        <Input label="Horário de acordar" type="time" error={e.wakeTime?.message} {...form.register('wakeTime')} />
        <Input label="Horário de dormir" type="time" error={e.sleepTime?.message} {...form.register('sleepTime')} />
      </div>
    </StepForm>
  )
}

interface ActivityValues {
  activityLevel: 'sedentary' | 'light' | 'moderate' | 'very_active' | 'extra_active'
  trainingExperience: 'beginner' | 'intermediate' | 'advanced'
  trainingDaysPerWeek: number
  trainingMinutes: number
  trainingLocation: 'gym' | 'home' | 'outdoor'
  equipment: string[]
  priorityMuscles: string[]
  physicalLimitations?: string
}
function ActivityStep({ defaults, onSubmit, onBack }: StepProps<ActivityValues>) {
  const form = useStepForm<ActivityValues>(activitySchema, defaults)
  const e = form.formState.errors
  return (
    <StepForm title="Atividade física" description="Para estimar seu gasto energético e montar seu treino." onBack={onBack} submitting={form.formState.isSubmitting} onSubmit={form.handleSubmit(onSubmit)}>
      <Controller
        control={form.control}
        name="activityLevel"
        render={({ field }) => (
          <OptionCards
            label="Nível de atividade no dia a dia"
            value={field.value}
            onChange={field.onChange}
            error={e.activityLevel?.message}
            options={Object.entries(activityLabels).map(([value, v]) => ({ value: value as ActivityValues['activityLevel'], label: v.label, hint: v.hint }))}
          />
        )}
      />
      <Controller
        control={form.control}
        name="trainingExperience"
        render={({ field }) => (
          <OptionCards label="Experiência com treino" columns={3} value={field.value} onChange={field.onChange} error={e.trainingExperience?.message} options={Object.entries(experienceLabels).map(([value, label]) => ({ value: value as ActivityValues['trainingExperience'], label }))} />
        )}
      />
      <div className="grid grid-cols-2 gap-3">
        <Select label="Dias de treino por semana" error={e.trainingDaysPerWeek?.message} options={[1, 2, 3, 4, 5, 6, 7].map((n) => ({ value: String(n), label: `${n} ${n === 1 ? 'dia' : 'dias'}` }))} {...form.register('trainingDaysPerWeek')} />
        <Select label="Tempo por treino" error={e.trainingMinutes?.message} options={[20, 30, 45, 60, 75, 90, 120].map((n) => ({ value: String(n), label: `${n} min` }))} {...form.register('trainingMinutes')} />
      </div>
      <Controller
        control={form.control}
        name="trainingLocation"
        render={({ field }) => (
          <OptionCards label="Onde você vai treinar?" columns={3} value={field.value} onChange={field.onChange} error={e.trainingLocation?.message} options={Object.entries(locationLabels).map(([value, label]) => ({ value: value as ActivityValues['trainingLocation'], label }))} />
        )}
      />
      <Controller
        control={form.control}
        name="equipment"
        render={({ field }) => <ChipSelect label="Equipamentos disponíveis" value={field.value ?? []} onChange={field.onChange} options={EQUIPMENT_OPTIONS.map((v) => ({ value: v, label: v }))} allowCustom />}
      />
      <Controller
        control={form.control}
        name="priorityMuscles"
        render={({ field }) => (
          <ChipSelect
            label="Grupos musculares prioritários (até 4)"
            max={4}
            value={field.value ?? []}
            onChange={field.onChange}
            error={e.priorityMuscles?.message}
            options={Object.entries(muscleLabels).filter(([k]) => !['cardio', 'mobility'].includes(k)).map(([value, label]) => ({ value, label }))}
          />
        )}
      />
      <Textarea label="Limitações físicas ou lesões" placeholder="Ex.: dor no joelho direito ao agachar" error={e.physicalLimitations?.message} {...form.register('physicalLimitations')} />
    </StepForm>
  )
}

interface GoalsValues { goals: string[]; primaryGoal: string }
function GoalsStep({ defaults, onSubmit, onBack }: StepProps<GoalsValues>) {
  const form = useStepForm<GoalsValues>(goalsSchema, defaults)
  const e = form.formState.errors
  const goals = form.watch('goals') ?? []
  return (
    <StepForm title="Seus objetivos" description="Escolha até 4 e marque o principal." onBack={onBack} submitting={form.formState.isSubmitting} onSubmit={form.handleSubmit(onSubmit)}>
      <Controller
        control={form.control}
        name="goals"
        render={({ field }) => <ChipSelect max={4} value={field.value ?? []} onChange={field.onChange} error={e.goals?.message} options={toOptions(goalLabels)} />}
      />
      {goals.length > 0 && (
        <Controller
          control={form.control}
          name="primaryGoal"
          render={({ field }) => (
            <OptionCards label="Objetivo principal" value={field.value} onChange={field.onChange} error={e.primaryGoal?.message} options={goals.map((g) => ({ value: g, label: goalLabels[g as keyof typeof goalLabels] ?? g }))} />
          )}
        />
      )}
    </StepForm>
  )
}

interface FoodValues {
  mealsPerDay: number
  mealTimes: Record<string, string>
  favoriteFoods: string[]
  dislikedFoods: string[]
  prepPreference: 'quick' | 'elaborate' | 'mixed'
  budget: 'low' | 'medium' | 'high'
  eatingOutFrequency: 'never' | 'rarely' | 'weekly' | 'often' | 'daily'
  difficulties?: string
}
function FoodStep({ defaults, onSubmit, onBack }: StepProps<FoodValues>) {
  const form = useStepForm<FoodValues>(foodSchema, defaults)
  const e = form.formState.errors
  const [tab, setTab] = useState(FOOD_CATEGORIES[0]!.key)
  const cat = FOOD_CATEGORIES.find((c) => c.key === tab)!
  const meals = Number(form.watch('mealsPerDay') ?? 5)
  const mealKeys = (['breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner', 'supper'] as const).filter((m, i) =>
    meals >= 6 ? true : meals === 5 ? m !== 'supper' : meals === 4 ? !['morning_snack', 'supper'].includes(m) : [0, 2, 4].includes(i),
  )
  return (
    <StepForm title="Alimentação" description="Seu cardápio será montado a partir das suas preferências." onBack={onBack} submitting={form.formState.isSubmitting} onSubmit={form.handleSubmit(onSubmit)}>
      <Select label="Quantas refeições você prefere por dia?" error={e.mealsPerDay?.message} options={[3, 4, 5, 6].map((n) => ({ value: String(n), label: `${n} refeições` }))} {...form.register('mealsPerDay')} />
      <div className="grid grid-cols-2 gap-3">
        {mealKeys.map((m) => (
          <Input key={m} label={`${mealLabels[m]}`} type="time" {...form.register(`mealTimes.${m}` as const)} />
        ))}
      </div>

      <div>
        <p className="mb-2 text-sm font-medium">Toque para marcar o que você gosta e o que não gosta</p>
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
          {FOOD_CATEGORIES.map((c) => (
            <button key={c.key} type="button" onClick={() => setTab(c.key)} className={`shrink-0 rounded-full border px-3 py-1.5 text-xs ${tab === c.key ? 'border-lime bg-lime-soft text-lime' : 'border-line text-ash'}`}>
              {c.emoji} {c.label}
            </button>
          ))}
        </div>
        <Controller
          control={form.control}
          name="favoriteFoods"
          render={({ field: fav }) => (
            <Controller
              control={form.control}
              name="dislikedFoods"
              render={({ field: dis }) => (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {cat.items.map((item) => {
                    const liked = (fav.value ?? []).includes(item)
                    const disliked = (dis.value ?? []).includes(item)
                    const cycle = () => {
                      // neutro → gosto → não gosto → neutro
                      if (!liked && !disliked) fav.onChange([...(fav.value ?? []), item])
                      else if (liked) {
                        fav.onChange((fav.value ?? []).filter((x) => x !== item))
                        dis.onChange([...(dis.value ?? []), item])
                      } else dis.onChange((dis.value ?? []).filter((x) => x !== item))
                    }
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={cycle}
                        aria-label={`${item}: ${liked ? 'gosto' : disliked ? 'não gosto' : 'neutro'}`}
                        className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-sm transition-all ${liked ? 'border-lime bg-lime-soft text-lime' : disliked ? 'border-danger/60 bg-danger/10 text-danger' : 'border-line text-white/85'}`}
                      >
                        {item}
                        <span aria-hidden>{liked ? '👍' : disliked ? '👎' : ''}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            />
          )}
        />
        <p className="mt-2 text-xs text-ash">1 toque = gosto · 2 toques = não gosto · 3 toques = neutro</p>
      </div>

      <Controller control={form.control} name="prepPreference" render={({ field }) => (
        <OptionCards label="Preparo das refeições" columns={3} value={field.value} onChange={field.onChange} error={e.prepPreference?.message} options={[{ value: 'quick', label: 'Rápidas' }, { value: 'mixed', label: 'Misturado' }, { value: 'elaborate', label: 'Elaboradas' }]} />
      )} />
      <Controller control={form.control} name="budget" render={({ field }) => (
        <OptionCards label="Orçamento para alimentação" columns={3} value={field.value} onChange={field.onChange} error={e.budget?.message} options={[{ value: 'low', label: 'Econômico' }, { value: 'medium', label: 'Moderado' }, { value: 'high', label: 'Flexível' }]} />
      )} />
      <Select label="Com que frequência você come fora de casa?" placeholder="Selecione" error={e.eatingOutFrequency?.message} options={[{ value: 'never', label: 'Nunca' }, { value: 'rarely', label: 'Raramente' }, { value: 'weekly', label: 'Algumas vezes por semana' }, { value: 'often', label: 'Quase todos os dias' }, { value: 'daily', label: 'Todos os dias' }]} {...form.register('eatingOutFrequency')} />
      <Textarea label="Quais são suas maiores dificuldades com a alimentação?" placeholder="Ex.: belisco à noite, pulo o café da manhã" error={e.difficulties?.message} {...form.register('difficulties')} />
    </StepForm>
  )
}

interface RestrictionValues { allergies: string[]; intolerances: string[]; avoid: string[]; diets: string[] }
function RestrictionsStep({ defaults, onSubmit, onBack }: StepProps<RestrictionValues>) {
  const form = useStepForm<RestrictionValues>(restrictionsSchema, defaults)
  const opt = (list: string[]) => list.map((v) => ({ value: v, label: v }))
  return (
    <StepForm title="Restrições alimentares" description="Nunca incluiremos esses itens no seu cardápio." onBack={onBack} submitting={form.formState.isSubmitting} onSubmit={form.handleSubmit(onSubmit)}>
      <Controller control={form.control} name="allergies" render={({ field }) => <ChipSelect label="Alergias" value={field.value ?? []} onChange={field.onChange} options={opt(COMMON_ALLERGENS)} allowCustom />} />
      <Controller control={form.control} name="intolerances" render={({ field }) => <ChipSelect label="Intolerâncias" value={field.value ?? []} onChange={field.onChange} options={opt(COMMON_INTOLERANCES)} allowCustom />} />
      <Controller control={form.control} name="diets" render={({ field }) => <ChipSelect label="Estilo alimentar" value={field.value ?? []} onChange={field.onChange} options={opt(DIET_STYLES)} allowCustom />} />
      <Controller control={form.control} name="avoid" render={({ field }) => <ChipSelect label="Alimentos que você não consome" value={field.value ?? []} onChange={field.onChange} options={[]} allowCustom customPlaceholder="Digite e pressione Enter" />} />
    </StepForm>
  )
}

interface HealthValues {
  healthConditions: string[]
  healthNotes?: string
  medications?: string
  professionalFollowup?: string
  pregnant: boolean
  breastfeeding: boolean
  hydrationRestriction: boolean
  consent: true
}
function HealthStep({ defaults, onSubmit, onBack, showPregnancy }: StepProps<HealthValues> & { showPregnancy: boolean }) {
  const form = useStepForm<HealthValues>(healthSchema, defaults)
  const e = form.formState.errors
  return (
    <StepForm title="Saúde e segurança" description="Informações para sua segurança. Você pode deixar em branco o que não quiser informar." onBack={onBack} submitting={form.formState.isSubmitting} onSubmit={form.handleSubmit(onSubmit)} submitLabel="Calcular meu plano">
      <Controller control={form.control} name="healthConditions" render={({ field }) => (
        <ChipSelect label="Condições de saúde relevantes" value={field.value ?? []} onChange={field.onChange} options={toOptions(CLINICAL_CONDITIONS)} />
      )} />
      <Textarea label="Detalhes sobre sua saúde (opcional)" error={e.healthNotes?.message} {...form.register('healthNotes')} />
      <Textarea label="Medicamentos em uso (opcional)" hint="Informe apenas se desejar. Não fazemos recomendações sobre medicamentos." error={e.medications?.message} {...form.register('medications')} />
      <Input label="Acompanhamento profissional (opcional)" placeholder="Ex.: nutricionista, endocrinologista" error={e.professionalFollowup?.message} {...form.register('professionalFollowup')} />
      {showPregnancy && (
        <div className="flex flex-col gap-3">
          <Checkbox label="Estou gestante" {...form.register('pregnant')} />
          <Checkbox label="Estou amamentando" {...form.register('breastfeeding')} />
        </div>
      )}
      <Checkbox label="Tenho orientação médica de restrição de líquidos" {...form.register('hydrationRestriction')} />
      <div className="rounded-2xl border border-lime/30 bg-lime-soft/40 p-4">
        <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-lime">
          <ShieldCheck size={18} /> Consentimento para dados de saúde (LGPD)
        </div>
        <p className="mb-3 text-xs text-white/80">
          Seus dados de saúde são dados pessoais sensíveis. Eles serão usados exclusivamente para calcular suas metas e personalizar
          seus planos, inclusive com processamento por inteligência artificial (Anthropic) sem uso para treinamento de modelos.
          Você pode revogar o consentimento, exportar ou excluir seus dados a qualquer momento no seu perfil.
        </p>
        <Checkbox label="Autorizo o tratamento dos meus dados de saúde para essas finalidades." error={e.consent?.message} {...form.register('consent')} />
      </div>
    </StepForm>
  )
}

function ResultStep({ targets, finishing, error, onRetry, onBack, onDone }: { targets: NutritionTargetsRow | null; finishing: boolean; error: string | null; onRetry: () => void; onBack: () => void; onDone: () => void }) {
  if (finishing || (!targets && !error)) return <Card className="grid place-items-center p-10"><FullPageSpinner label="Calculando suas metas…" /></Card>
  if (error || !targets)
    return (
      <Card className="p-6 text-center">
        <AlertTriangle className="mx-auto text-warning" />
        <p className="mt-3 text-sm">{error}</p>
        <div className="mt-6 flex gap-3">
          <Button variant="outline" className="flex-1" onClick={onBack}>Voltar</Button>
          <Button className="flex-1" onClick={onRetry}>Tentar novamente</Button>
        </div>
      </Card>
    )
  return (
    <Card className="p-6">
      <div className="flex items-center gap-2 text-lime"><CheckCircle2 /> <h1 className="text-xl font-bold text-white">Anamnese concluída</h1></div>
      <p className="mt-1 text-sm text-ash">Estas são suas metas iniciais, calculadas pelo sistema.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Stat label="Meta diária" value={formatKcal(targets.target_kcal)} />
        <Stat label="Gasto estimado" value={formatKcal(targets.tdee_kcal)} />
        <Stat label="Proteínas" value={`${targets.protein_g} g`} />
        <Stat label="Carboidratos" value={`${targets.carbs_g} g`} />
        <Stat label="Gorduras" value={`${targets.fat_g} g`} />
        <Stat label="Água" value={targets.water_ml ? `${(targets.water_ml / 1000).toFixed(1).replace('.', ',')} L` : 'Com seu médico'} />
      </div>
      {targets.warnings.length > 0 && (
        <div className="mt-5 rounded-2xl border border-warning/40 bg-warning/10 p-4 text-sm">
          <p className="mb-2 flex items-center gap-2 font-semibold text-warning"><AlertTriangle size={16} /> Atenção</p>
          <ul className="list-disc space-y-1 pl-5 text-white/85">
            {targets.warnings.map((w) => <li key={w}>{w}</li>)}
          </ul>
        </div>
      )}
      <p className="mt-4 text-xs text-ash">Método: {targets.method}. Estimativas populacionais têm margem de erro e serão ajustadas conforme sua evolução.</p>
      <Button className="mt-6 w-full" size="lg" onClick={onDone}>Continuar</Button>
    </Card>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 p-3">
      <p className="text-xs text-ash">{label}</p>
      <p className="text-lg font-bold">{value}</p>
    </div>
  )
}
